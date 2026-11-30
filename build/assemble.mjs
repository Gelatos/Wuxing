import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { outputs, OUTPUT_DIR } from "./manifest.mjs";

async function concat(root, parts) {
    const buffers = await Promise.all(parts.map((p) => readFile(path.join(root, p))));
    return Buffer.concat(buffers);
}

function firstDifference(a, b) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
    return a.length === b.length ? -1 : n;
}

// Builds every output in the manifest.
// check: compare against the files on disk instead of writing; returns the names that differ.
export async function assemble(root, { check = false } = {}) {
    const changed = [];
    for (const [name, parts] of Object.entries(outputs)) {
        const target = path.join(root, OUTPUT_DIR, name);
        const built = await concat(root, parts);
        let existing = null;
        try { existing = await readFile(target); } catch { /* new file */ }

        const same = existing !== null && built.equals(existing);
        if (!same) changed.push(name);

        if (check) {
            if (same) console.log(`  ok       ${name}`);
            else if (existing === null) console.log(`  missing  ${name}`);
            else console.log(`  differs  ${name} (first difference at byte ${firstDifference(built, existing)}; built ${built.length}, on disk ${existing.length})`);
        } else {
            if (!same) await writeFile(target, built);
            console.log(`  ${same ? "unchanged" : "wrote    "} ${name} (${built.length.toLocaleString()} bytes)`);
        }
    }
    return changed;
}
