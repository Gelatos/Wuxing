#!/usr/bin/env node
// Wuxing build. The game data lives in data/*.json (edit it with `npm run editor`).
//   npm run build                    generate WAPI-Definitions.js, WJS-TechDef.js, WCS-Sheet.html from data/,
//                                    then assemble Wux2Sheet.html, Wux2API.js, Wux2Styles.css
//   npm run build:check              report what a build would change, without writing anything (exit 1 if anything would)
//   npm run generate -- --out DIR    write only the three generated files, into DIR (preview; Sheet-v2 untouched)
//   npm run assemble                 only concatenate the outputs from their parts
//   npm run editor                   the data editor (see build/editor/server.mjs)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assemble } from "./assemble.mjs";
import { DataFiles, hasDataFiles, DATA_DIR } from "./datafiles.mjs";
import { generate, GENERATED } from "./generate.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith("-") && args[i - 1] !== "--out");
const command = positional[0] ?? "build";
const check = args.includes("--check");

function runGenerate() {
    if (!hasDataFiles(root)) throw new Error(`The ${DATA_DIR}/ folder is missing or incomplete.`);
    const started = Date.now();
    const data = new DataFiles(root);
    console.log(`Generating from ${data.source}:`);
    const result = generate(root, data);
    console.log(`  done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    return { ...result, data };
}

// Version cells marked CHANGE (typed by hand into a data file) are bumped by the build and the
// new numbers saved back into the data files. The editor bumps versions itself, so this is rare.
function reportVersionChanges(changes, wrote, data) {
    if (changes.length === 0) return;
    console.log(`\n${wrote ? "Bumped" : "Would bump"} ${changes.length} version(s) marked CHANGE.`);
    if (wrote) {
        for (const c of changes) data.setCell(c.sheet, c.row, c.col, c.value);
        const saved = data.save();
        console.log(`Saved the new versions into ${saved.map((t) => `${DATA_DIR}/${t}.json`).join(", ")}:`);
    }
    for (const c of changes) console.log(`  ${c.sheet.padEnd(12)} ${String(c.name).padEnd(28)} ${c.value}`);
}

const squash = (s) => s.replace(/\s+/g, "");

switch (command) {
    case "build": {
        const { files, versionChanges, data } = runGenerate();
        let changed = 0;
        for (const [key, rel] of Object.entries(GENERATED)) {
            const target = path.join(root, rel);
            const existing = await readFile(target, "utf8").catch(() => null);
            const name = path.basename(rel);
            if (existing === files[key]) { console.log(`  unchanged ${name}`); continue; }
            changed++;
            if (check) {
                const note = existing !== null && squash(existing) === squash(files[key]) ? " (whitespace only)" : "";
                console.log(`  differs   ${name}${note}`);
            } else {
                await writeFile(target, files[key]);
                console.log(`  wrote     ${name} (${files[key].length.toLocaleString()} bytes)`);
            }
        }
        console.log(check ? "Assembled outputs (from the parts on disk, before generating):" : "Assembling outputs:");
        changed += (await assemble(root, { check })).length;
        reportVersionChanges(versionChanges, !check, data);
        if (check && (changed > 0 || versionChanges.length > 0)) process.exit(1);
        break;
    }
    case "generate": {
        const out = path.resolve(root, option("--out") ?? "build/out");
        const { files, versionChanges } = runGenerate();
        await mkdir(out, { recursive: true });
        for (const [key, rel] of Object.entries(GENERATED)) {
            await writeFile(path.join(out, path.basename(rel)), files[key]);
            console.log(`  wrote ${path.relative(root, path.join(out, path.basename(rel)))}`);
        }
        reportVersionChanges(versionChanges, false);
        break;
    }
    case "assemble": {
        console.log(check ? "Checking outputs:" : "Assembling outputs:");
        const changed = await assemble(root, { check });
        if (check && changed.length > 0) process.exit(1);
        break;
    }
    default:
        console.error(`Unknown command "${command}". Use: build [--check] | generate [--out DIR] | assemble [--check]`);
        process.exit(2);
}
