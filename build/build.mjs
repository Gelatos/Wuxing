#!/usr/bin/env node
// Wuxing local build.
//   npm run build                     generate WAPI-Definitions.js, WJS-TechDef.js, WCS-Sheet.html from the data,
//                                     then assemble Wux2Sheet.html, Wux2API.js, Wux2Styles.css, WuxGScript.js
//   npm run build:check               report what a build would change, without writing anything (exit 1 if anything would)
//   npm run generate -- --out DIR     write only the three generated files, into DIR (preview; Sheet-v2 untouched)
//   npm run assemble                  only concatenate the outputs from their parts
//   npm run export-data [-- --force]  write data/*.json from the workbook (one-time move off the spreadsheet)
//   npm run workbook                  list the data tabs the build reads, with row counts
//   npm run compare-workbooks -- A B  diff two workbooks' data tabs (e.g. the .xlsx vs the .numbers)
//
// Data source: the files in data/ when they exist; otherwise the workbook
// (GoogleSheets/Features-Wux2.numbers or .xlsx, whichever is newer; WUX_WORKBOOK=path to choose).
// WUX_SOURCE=workbook forces the workbook even when data/ exists.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assemble } from "./assemble.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith("-") && !args[i - 1]?.startsWith("--out"));
const command = positional[0] ?? "build";
const check = args.includes("--check");

async function openSource() {
    const { hasDataFiles, DataFiles } = await import("./datafiles.mjs");
    const forceWorkbook = (process.env.WUX_SOURCE ?? "").toLowerCase() === "workbook";
    if (!forceWorkbook && hasDataFiles(root)) return new DataFiles(root);
    const { openWorkbook } = await import("./workbook.mjs");
    return openWorkbook(root);
}

async function runGenerate() {
    const { generate, GENERATED } = await import("./generate.mjs");
    const started = Date.now();
    const source = await openSource();
    console.log(`Generating from ${source.source}:`);
    const result = generate(root, source);
    console.log(`  done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    return { ...result, source, GENERATED };
}

// Version cells marked CHANGE were bumped in memory only; the workbook still says CHANGE.
// If they're left that way the next build bumps them again, so say exactly what to type in.
function reportVersionChanges(changes, wrote, source) {
    if (changes.length === 0) return;
    console.log(`\n${wrote ? "Bumped" : "Would bump"} ${changes.length} technique version(s) marked CHANGE.`);
    const writesBack = typeof source?.setCell === "function";
    if (wrote && writesBack) {
        for (const c of changes) source.setCell(c.sheet, c.row, c.col, c.value);
        const saved = source.save();
        console.log(`Saved the new versions into ${saved.map((t) => `data/${t}.json`).join(", ")}:`);
    } else if (wrote) {
        console.log("Type these into the workbook's Version cells now, or the next build will bump them again:");
    }
    for (const c of changes) console.log(`  ${c.sheet.padEnd(12)} row ${String(c.row).padStart(5)}  ${String(c.name).padEnd(28)} ${c.value}`);
}

const squash = (s) => s.replace(/\s+/g, "");

switch (command) {
    case "build": {
        const { files, versionChanges, source, GENERATED } = await runGenerate();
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
        if (check) {
            console.log("Assembled outputs (from the parts on disk, before generating):");
        } else {
            console.log("Assembling outputs:");
        }
        changed += (await assemble(root, { check })).length;
        reportVersionChanges(versionChanges, !check, source);
        if (check && (changed > 0 || versionChanges.length > 0)) process.exit(1);
        break;
    }
    case "generate": {
        const out = path.resolve(root, option("--out") ?? "build/out");
        const { files, versionChanges, GENERATED } = await runGenerate();
        await mkdir(out, { recursive: true });
        for (const [key, rel] of Object.entries(GENERATED)) {
            await writeFile(path.join(out, path.basename(rel)), files[key]);
            console.log(`  wrote ${path.relative(root, path.join(out, path.basename(rel)))}`);
        }
        reportVersionChanges(versionChanges, false);
        break;
    }
    case "export-data": {
        const { hasDataFiles, exportWorkbook, DATA_DIR } = await import("./datafiles.mjs");
        if (hasDataFiles(root) && !args.includes("--force")) {
            console.error(`${DATA_DIR}/ already exists and is now the source of truth. Re-exporting would overwrite edits made there.\nUse \`npm run export-data -- --force\` if you really mean to replace it from the workbook.`);
            process.exit(2);
        }
        const { openWorkbook } = await import("./workbook.mjs");
        const wb = await openWorkbook(root);
        console.log(`Exporting ${wb.source} to ${DATA_DIR}/:`);
        for (const { tab, rows, columns } of exportWorkbook(root, wb)) {
            console.log(`  ${(tab + ".json").padEnd(24)} ${String(rows).padStart(5)} rows, ${columns} columns`);
        }
        break;
    }
    case "assemble": {
        console.log(check ? "Checking outputs:" : "Assembling outputs:");
        const changed = await assemble(root, { check });
        if (check && changed.length > 0) process.exit(1);
        break;
    }
    case "workbook": {
        const { openWorkbook, DATA_SHEETS } = await import("./workbook.mjs");
        const wb = await openWorkbook(root);
        console.log(`Workbook: ${wb.source}`);
        for (const name of DATA_SHEETS) {
            console.log(`  ${name.padEnd(18)} ${String(wb.read(name).length).padStart(5)} rows, ${wb.lastColumn(name)} columns`);
        }
        break;
    }
    case "compare-workbooks": {
        const [a, b] = positional.slice(1);
        if (!a || !b) { console.error("Usage: npm run compare-workbooks -- <workbookA> <workbookB>"); process.exit(2); }
        const { compareWorkbooks } = await import("./compare-workbooks.mjs");
        const diffs = await compareWorkbooks(path.resolve(a), path.resolve(b));
        if (diffs > 0) process.exit(1);
        break;
    }
    default:
        console.error(`Unknown command "${command}". Use: build [--check] | generate [--out DIR] | assemble [--check] | export-data [--force] | workbook | compare-workbooks A B`);
        process.exit(2);
}
