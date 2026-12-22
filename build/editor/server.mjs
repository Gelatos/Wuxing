#!/usr/bin/env node
// Wuxing data editor: a small local web server for editing data/*.json.
//   npm run editor            then open http://localhost:5178
//   PORT=6000 npm run editor  to use another port
//
// Only listens on 127.0.0.1. No dependencies beyond Node.
//
// API
//   GET  /api/tabs                 tab list: { tabs: [{ tab, rows, columns }] }
//   GET  /api/tab/:tab             { tab, columns, headers, rows, hash }
//   PUT  /api/tab/:tab             body { rows, hash } -> { hash } ; 409 if the file changed on disk since `hash`
//   POST /api/build                runs `npm run build`, returns { ok, output }
//   GET  /api/roll20               the combined Roll20 files: { files: [{ name, bytes, modified, git }] }
//                                  git: { state: "changed" | "same" | "new" | "unknown", commit: { hash, date, subject } }
//   GET  /api/roll20/:name         one of them, as plain text (for the /roll20 copy page)
//   POST /api/assess               body { tab, rows, offset, index } -> { changes, note, version }
//                                  (live assessment; see build/assess.mjs)
//   POST /api/assess-all           body { tab, rows, indexes } -> { results }
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_SHEETS, dataFilePath, formatData } from "../datafiles.mjs";
import { Assessor, ASSESSED_TABS } from "../assess.mjs";
import { OUTPUT_DIR } from "../manifest.mjs";

// The files pasted into Roll20, in the order the copy page shows them.
const ROLL20_FILES = ["Wux2Sheet.html", "Wux2Styles.css", "Wux2API.js"];

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT ?? 5178);

const STATIC = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/app.js": ["app.js", "text/javascript; charset=utf-8"],
    "/style.css": ["style.css", "text/css; charset=utf-8"],
    "/roll20": ["roll20.html", "text/html; charset=utf-8"],
    "/roll20.js": ["roll20.js", "text/javascript; charset=utf-8"],
};

const hashOf = (text) => createHash("sha1").update(text).digest("hex");

function readTab(tab) {
    const file = dataFilePath(root, tab);
    const text = readFileSync(file, "utf8");
    return { data: JSON.parse(text), hash: hashOf(text) };
}

function send(res, status, body, type = "application/json; charset=utf-8") {
    const payload = typeof body === "string" ? body : JSON.stringify(body);
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(payload);
}

async function readBody(req) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

// Checks rows sent by the page before they're written: known fields only, plain values only.
function cleanRows(rows, columns) {
    if (!Array.isArray(rows)) throw new Error("rows must be an array");
    const known = new Set(columns);
    return rows.map((row, i) => {
        if (row === null || typeof row !== "object" || Array.isArray(row)) throw new Error(`row ${i + 1} isn't an object`);
        const out = {};
        for (const key of columns) {
            if (!(key in row)) continue;
            const v = row[key];
            if (v === "" || v === null || v === undefined) continue;
            if (!["string", "number", "boolean"].includes(typeof v)) throw new Error(`row ${i + 1}, ${key}: unsupported value`);
            if (typeof v === "number" && !Number.isFinite(v)) throw new Error(`row ${i + 1}, ${key}: not a finite number`);
            out[key] = v;
        }
        for (const key of Object.keys(row)) if (!known.has(key)) throw new Error(`row ${i + 1}: unknown field "${key}"`);
        return out;
    });
}

const assessor = new Assessor(root);
// Whether a file differs from the last commit (staged or not), and that commit.
function git(args) {
    return new Promise((resolve) => execFile("git", args, { cwd: root }, (err, stdout) => resolve(err ? null : stdout)));
}
async function gitState(rel) {
    const [status, log] = await Promise.all([
        git(["status", "--porcelain", "--", rel]),
        git(["log", "-1", "--format=%h%x00%cI%x00%s", "--", rel]),
    ]);
    if (status === null) return { state: "unknown", commit: null };
    const [hash, date, subject] = (log ?? "").trim().split("\0");
    const commit = hash ? { hash, date, subject } : null;
    if (status.trim() === "") return { state: commit ? "same" : "new", commit };
    return { state: status.startsWith("??") ? "new" : "changed", commit };
}

let building = false;
function runBuild() {
    return new Promise((resolve) => {
        execFile(process.execPath, [path.join(root, "build/build.mjs"), "build"], { cwd: root, maxBuffer: 20e6 },
            (err, stdout, stderr) => resolve({ ok: !err, output: (stdout + (stderr ? `\n${stderr}` : "")).trim() }));
    });
}

const server = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url, `http://${req.headers.host}`);
        const p = url.pathname;

        if (req.method === "GET" && STATIC[p]) {
            const [file, type] = STATIC[p];
            return send(res, 200, readFileSync(path.join(PUBLIC, file), "utf8"), type);
        }

        if (req.method === "GET" && p === "/api/tabs") {
            const tabs = DATA_SHEETS.filter((t) => existsSync(dataFilePath(root, t))).map((tab) => {
                const { data } = readTab(tab);
                return { tab, rows: data.rows.length, columns: data.columns.length };
            });
            return send(res, 200, { tabs });
        }

        const m = /^\/api\/tab\/([A-Za-z]+)$/.exec(p);
        if (m) {
            const tab = m[1];
            if (!DATA_SHEETS.includes(tab) || !existsSync(dataFilePath(root, tab))) return send(res, 404, { error: `No tab "${tab}"` });
            if (req.method === "GET") {
                const { data, hash } = readTab(tab);
                return send(res, 200, { ...data, hash });
            }
            if (req.method === "PUT") {
                const body = await readBody(req);
                const current = readTab(tab);
                if (body.hash !== current.hash) {
                    return send(res, 409, { error: `data/${tab}.json changed on disk since you opened it (another editor, git, or a build). Reload the tab to get the latest copy; your unsaved edits would be lost.` });
                }
                const rows = cleanRows(body.rows, current.data.columns);
                const next = { ...current.data, rows };
                const text = formatData(next);
                writeFileSync(dataFilePath(root, tab), text);
                return send(res, 200, { hash: hashOf(text), rows: rows.length });
            }
        }

        if (req.method === "POST" && p === "/api/assess") {
            const body = await readBody(req);
            if (!ASSESSED_TABS[body.tab]) return send(res, 400, { error: `${body.tab} has no assessment` });
            const { data } = readTab(body.tab);
            const headers = data.columns.map((k) => (data.headers && k in data.headers ? data.headers[k] : k));
            const rows = cleanRows(body.rows, data.columns);
            return send(res, 200, assessor.assess({ tab: body.tab, headers, columns: data.columns, rows, offset: body.offset, index: body.index }));
        }

        if (req.method === "POST" && p === "/api/assess-all") {
            const body = await readBody(req);
            if (!ASSESSED_TABS[body.tab]) return send(res, 400, { error: `${body.tab} has no assessment` });
            const { data } = readTab(body.tab);
            const headers = data.columns.map((k) => (data.headers && k in data.headers ? data.headers[k] : k));
            const rows = cleanRows(body.rows, data.columns);
            return send(res, 200, { results: assessor.assessAll({ tab: body.tab, headers, columns: data.columns, rows, indexes: body.indexes }) });
        }

        if (req.method === "POST" && p === "/api/build") {
            if (building) return send(res, 409, { error: "A build is already running." });
            building = true;
            try {
                return send(res, 200, await runBuild());
            } finally {
                building = false;
            }
        }

        if (req.method === "GET" && p === "/api/roll20") {
            const files = await Promise.all(ROLL20_FILES.map(async (name) => {
                const file = path.join(root, OUTPUT_DIR, name);
                if (!existsSync(file)) return { name, bytes: null, modified: null, git: null };
                const st = statSync(file);
                return { name, bytes: st.size, modified: st.mtime.toISOString(), git: await gitState(`${OUTPUT_DIR}/${name}`) };
            }));
            return send(res, 200, { dir: OUTPUT_DIR, files });
        }

        const roll20 = p.match(/^\/api\/roll20\/([^/]+)$/);
        if (req.method === "GET" && roll20) {
            const name = decodeURIComponent(roll20[1]);
            if (!ROLL20_FILES.includes(name)) return send(res, 404, { error: `Unknown file ${name}` });
            const file = path.join(root, OUTPUT_DIR, name);
            if (!existsSync(file)) return send(res, 404, { error: `${name} hasn't been built yet. Press Rebuild sheet.` });
            return send(res, 200, readFileSync(file, "utf8"), "text/plain; charset=utf-8");
        }

        send(res, 404, { error: "Not found" });
    } catch (err) {
        send(res, 400, { error: err.message });
    }
});

server.listen(PORT, "127.0.0.1", () => {
    console.log(`Wuxing data editor: http://localhost:${PORT}`);
    console.log(`Editing ${path.relative(process.cwd(), path.join(root, "data")) || "data"}/. Press Ctrl+C to stop.`);
});
