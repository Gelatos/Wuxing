// Compares the data tabs of two workbooks cell by cell, the way the build reads them.
// Use it to check a Numbers conversion: compare the .xlsx against the .numbers made from it.
import path from "node:path";
import { Workbook, DATA_SHEETS } from "./workbook.mjs";

function show(v) {
    if (v instanceof Date) return `Date(${v.toISOString()})`;
    return JSON.stringify(v);
}

function same(a, b) {
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    return a === b;
}

export async function compareWorkbooks(fileA, fileB, { limit = 20 } = {}) {
    const [a, b] = [await Workbook.open(fileA), await Workbook.open(fileB)];
    console.log(`A: ${a.source}\nB: ${b.source}\n`);
    let total = 0;
    for (const name of DATA_SHEETS) {
        const ra = [a.header(name), ...a.read(name)];
        const rb = [b.header(name), ...b.read(name)];
        const diffs = [];
        if (ra.length !== rb.length) diffs.push(`row count ${ra.length - 1} vs ${rb.length - 1}`);
        const width = Math.max(ra[0].length, rb[0].length);
        for (let r = 0; r < Math.min(ra.length, rb.length); r++) {
            for (let c = 0; c < width; c++) {
                const va = ra[r][c] ?? "", vb = rb[r][c] ?? "";
                if (!same(va, vb)) {
                    const key = r === 0 ? "header" : `"${ra[r][0]}"`;
                    const col = `${String(ra[0][c] || "?")} (col ${c + 1})`;
                    diffs.push(`${key} ${col}: ${show(va)} -> ${show(vb)}`);
                }
            }
        }
        total += diffs.length;
        console.log(`${diffs.length === 0 ? "  ok     " : "  DIFFERS"} ${name} (${ra.length - 1} rows)`);
        for (const d of diffs.slice(0, limit)) console.log(`      ${d}`);
        if (diffs.length > limit) console.log(`      ... and ${diffs.length - limit} more`);
    }
    console.log(total === 0 ? "\nIdentical." : `\n${total} difference(s).`);
    return total;
}

