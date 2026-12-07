#!/usr/bin/env node
// Imgur Linker: fills a character folder's 0-Data.txt with the image URLs from an Imgur album.
//   npm run imgur             then open http://localhost:5179
//   PORT=6000 npm run imgur   to use another port
//
// Only listens on 127.0.0.1. No dependencies beyond Node.
//
// Albums are read from Imgur's public embed page (imgur.com/a/<id>/embed), which carries the image list
// in album order. No Imgur account or API key is needed (Imgur closed new API key registration).
//
// API
//   GET  /api/config                  { artRoot }
//   GET  /api/folders                 { folders: [{ path, label, hasData, filled, total }] }
//   GET  /api/folder?path=            { path, folderName, name, defaultEmote, rows: [{ name, file, url }] }
//   GET  /api/image?path=             a PNG from the art folder
//   GET  /api/album?url=              { albumId, images: [{ id, url, title, description, name }] }
//   POST /api/move-finished           body { apply } -> { applied, moved: [{ from, to }], skipped: [{ from, to, why }] }
//                                     moves folders whose emotes all have URLs into ~Uploaded; apply false only lists them
//   POST /api/save                    body { path, name, defaultEmote, emotes, moveToUploaded } -> { path, text }
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, renameSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const ART = path.resolve(process.env.WUXING_ART ?? path.join(root, "Wuxing Art"));
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT ?? 5179);
const DATA_FILE = "0-Data.txt";
const UPLOADED = "~Uploaded";

const STATIC = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/app.js": ["app.js", "text/javascript; charset=utf-8"],
    "/style.css": ["style.css", "text/css; charset=utf-8"],
};

function send(res, status, body, type = "application/json; charset=utf-8") {
    const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(payload);
}

async function readBody(req) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

// ---------- art folder ----------
// Resolves a path relative to the art folder, refusing anything outside it.
function artPath(rel) {
    const full = path.resolve(ART, rel ?? "");
    if (full !== ART && !full.startsWith(ART + path.sep)) throw Object.assign(new Error("path is outside the art folder"), { status: 400 });
    return full;
}

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// The emote name a file gives, or null: "Gullveig (Dragon)-Happy.png" -> "Happy". The Token image is not an emote.
function emoteOf(folderName, file) {
    const prefix = folderName + "-";
    if (!file.startsWith(prefix) || !/\.png$/i.test(file)) return null;
    const name = file.slice(prefix.length).replace(/\.png$/i, "");
    return name && name.toLowerCase() !== "token" ? name : null;
}

function readData(dir) {
    const file = path.join(dir, DATA_FILE);
    if (!existsSync(file)) return null;
    try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
}

// A character folder holds a 0-Data.txt or "<folder>-<emote>.png" files.
function isCharacterFolder(dir) {
    const name = path.basename(dir);
    const files = readdirSync(dir);
    return files.includes(DATA_FILE) || files.some((f) => emoteOf(name, f));
}

function listFolders() {
    const out = [];
    const walk = (dir, depth) => {
        if (depth > 4) return;
        for (const entry of readdirSync(dir).sort((a, b) => a.localeCompare(b))) {
            if (entry.startsWith(".")) continue;
            const full = path.join(dir, entry);
            if (!isDir(full)) continue;
            if (isCharacterFolder(full)) {
                const info = folderInfo(full);
                const total = info.rows.length;
                const filled = info.rows.filter((r) => r.url).length;
                out.push({ path: path.relative(ART, full), label: entry, hasData: existsSync(path.join(full, DATA_FILE)), filled, total });
            } else {
                walk(full, depth + 1);
            }
        }
    };
    if (isDir(ART)) walk(ART, 0);
    return out;
}

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function folderInfo(dir) {
    const folderName = path.basename(dir);
    const data = readData(dir) ?? {};
    const existing = Array.isArray(data.emotes) ? data.emotes : [];
    const urlOf = new Map(existing.map((e) => [e.name, e.url ?? ""]));

    const rows = [];
    const seen = new Set();
    for (const f of readdirSync(dir)) {
        const name = emoteOf(folderName, f);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        rows.push({ name, file: path.relative(ART, path.join(dir, f)), url: urlOf.get(name) ?? "" });
    }
    // Emotes already in 0-Data.txt that have no image file are kept, marked by file: null.
    for (const e of existing) {
        if (!e?.name || seen.has(e.name)) continue;
        seen.add(e.name);
        rows.push({ name: e.name, file: null, url: e.url ?? "" });
    }
    rows.sort((a, b) => byCodePoint(a.name, b.name));

    const paren = folderName.match(/\(([^)]+)\)\s*$/);
    return {
        path: path.relative(ART, dir),
        folderName,
        name: typeof data.name === "string" && data.name ? data.name : paren ? paren[1] : folderName,
        defaultEmote: data.defaultEmote ?? "",
        hasData: Object.keys(data).length > 0,
        rows,
    };
}

// ---------- imgur ----------
// Accepts https://imgur.com/a/ID, https://imgur.com/a/some-title-ID, /gallery/..., or a bare ID.
function albumIdOf(input) {
    const s = String(input ?? "").trim();
    if (/^[A-Za-z0-9]{5,10}$/.test(s)) return s;
    let u;
    try { u = new URL(s.includes("://") ? s : "https://" + s); } catch { return null; }
    if (!/(^|\.)imgur\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/(?:a|album|gallery)\/([^/?#]+)/i);
    if (!m) return null;
    const last = m[1].split("-").pop();
    return /^[A-Za-z0-9]{5,10}$/.test(last) ? last : null;
}

// Reads the JSON value that starts at text[start] ("{" or "["), honouring strings.
function jsonValueAt(text, start) {
    let depth = 0, inString = false;
    for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (inString) {
            if (c === "\\") i++;
            else if (c === '"') inString = false;
        } else if (c === '"') inString = true;
        else if (c === "{" || c === "[") depth++;
        else if (c === "}" || c === "]") { if (--depth === 0) return JSON.parse(text.slice(start, i + 1)); }
    }
    throw new Error("unterminated JSON");
}

const fail = (status, message) => Object.assign(new Error(message), { status });

async function fetchAlbum(input) {
    const albumId = albumIdOf(input);
    if (!albumId) throw fail(400, "That doesn't look like an Imgur album link.");
    const r = await fetch(`https://imgur.com/a/${albumId}/embed?pub=true`, { headers: { "User-Agent": "Mozilla/5.0 (Wuxing Imgur Linker)" } });
    if (r.status === 404) throw fail(404, `Imgur has no album ${albumId} (or it's private).`);
    if (!r.ok) throw fail(502, `Imgur answered ${r.status} ${r.statusText}.`);
    const html = await r.text();

    const at = html.search(/var\s+images\s*=\s*\{/);
    if (at < 0) throw fail(502, "Couldn't find the image list on Imgur's album page; Imgur may have changed it. Paste the image links instead.");
    let data;
    try { data = jsonValueAt(html, html.indexOf("{", at)); }
    catch { throw fail(502, "Couldn't read the image list on Imgur's album page. Paste the image links instead."); }

    const images = (data.images ?? []).map((img) => ({
        id: img.hash,
        url: `https://i.imgur.com/${img.hash}${img.ext || ".png"}`,
        title: img.title ?? "",
        description: img.description ?? "",
        name: img.name ?? "",
    }));
    // The embed page may list fewer images than the album holds; say so rather than pair silently.
    const total = Number(data.count ?? images.length);
    return { albumId, images, total };
}

// ---------- save ----------
function cleanString(v, what) {
    if (typeof v !== "string") throw Object.assign(new Error(`${what} must be text`), { status: 400 });
    return v.trim();
}

// ---------- moving to ~Uploaded ----------
const inUploaded = (dir) => path.relative(ART, dir).split(path.sep).includes(UPLOADED);
// A folder moves into the ~Uploaded folder beside it: Spirits/X -> Spirits/~Uploaded/X.
const uploadedTarget = (dir) => path.join(path.dirname(dir), UPLOADED, path.basename(dir));

function moveToUploaded(dir) {
    mkdirSync(path.join(path.dirname(dir), UPLOADED), { recursive: true });
    renameSync(dir, uploadedTarget(dir));
}

// Folders outside ~Uploaded whose 0-Data.txt has a URL for every emote.
// With apply false it only lists what it would do.
function moveFinished(apply) {
    const moved = [], skipped = [];
    for (const f of listFolders()) {
        const dir = artPath(f.path);
        if (inUploaded(dir) || !f.hasData || !f.total || f.filled !== f.total) continue;
        const to = uploadedTarget(dir);
        if (existsSync(to)) { skipped.push({ from: f.path, to: path.relative(ART, to), why: "already exists in ~Uploaded" }); continue; }
        if (apply) {
            try { moveToUploaded(dir); }
            catch (err) { skipped.push({ from: f.path, to: path.relative(ART, to), why: err.message }); continue; }
        }
        moved.push({ from: f.path, to: path.relative(ART, to) });
    }
    return { applied: !!apply, moved, skipped };
}

function save(body) {
    const dir = artPath(body.path);
    if (!isDir(dir) || dir === ART) throw Object.assign(new Error("No such character folder"), { status: 400 });
    const name = cleanString(body.name, "name");
    const defaultEmote = cleanString(body.defaultEmote ?? "", "defaultEmote");
    if (!Array.isArray(body.emotes)) throw Object.assign(new Error("emotes must be a list"), { status: 400 });
    const emotes = body.emotes.map((e, i) => ({ name: cleanString(e?.name, `emote ${i + 1} name`), url: cleanString(e?.url ?? "", `emote ${i + 1} url`) }));

    // Same layout the existing files use: compact JSON with a carriage return
    // at the start, before each emote, and at the end.
    const head = JSON.stringify({ name, defaultEmote }).slice(0, -1);
    const text = `\r${head},"emotes":[${emotes.map((e) => "\r" + JSON.stringify(e)).join(",")}]}\r`;
    writeFileSync(path.join(dir, DATA_FILE), text);

    let finalDir = dir;
    if (body.moveToUploaded && !inUploaded(dir)) {
        const target = uploadedTarget(dir);
        if (existsSync(target)) throw Object.assign(new Error(`Saved, but didn't move: ${path.relative(ART, target)} already exists`), { status: 409 });
        moveToUploaded(dir);
        finalDir = target;
    }
    return { path: path.relative(ART, finalDir), text: text.replace(/\r/g, "") };
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
        if (req.method === "GET" && STATIC[url.pathname]) {
            const [file, type] = STATIC[url.pathname];
            return send(res, 200, readFileSync(path.join(PUBLIC, file)), type);
        }
        if (url.pathname === "/api/config" && req.method === "GET") {
            return send(res, 200, { artRoot: ART });
        }
        if (url.pathname === "/api/folders" && req.method === "GET") {
            return send(res, 200, { folders: listFolders() });
        }
        if (url.pathname === "/api/folder" && req.method === "GET") {
            const dir = artPath(url.searchParams.get("path"));
            if (!isDir(dir) || dir === ART) return send(res, 404, { error: "No such folder" });
            return send(res, 200, folderInfo(dir));
        }
        if (url.pathname === "/api/image" && req.method === "GET") {
            const file = artPath(url.searchParams.get("path"));
            if (!/\.png$/i.test(file) || !existsSync(file)) return send(res, 404, { error: "No such image" });
            return send(res, 200, readFileSync(file), "image/png");
        }
        if (url.pathname === "/api/album" && req.method === "GET") {
            return send(res, 200, await fetchAlbum(url.searchParams.get("url")));
        }
        if (url.pathname === "/api/move-finished" && req.method === "POST") {
            return send(res, 200, moveFinished((await readBody(req)).apply === true));
        }
        if (url.pathname === "/api/save" && req.method === "POST") {
            return send(res, 200, save(await readBody(req)));
        }
        send(res, 404, { error: "Not found" });
    } catch (err) {
        send(res, err.status ?? 500, { error: err.message });
    }
});

if (!isDir(ART)) {
    console.error(`Can't find the art folder: ${ART}`);
    process.exit(1);
}

server.listen(PORT, "127.0.0.1", () => {
    console.log(`Imgur Linker running at http://localhost:${PORT}`);
    console.log(`Art folder: ${ART}`);
});
