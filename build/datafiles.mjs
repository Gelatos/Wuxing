// The game data as plain files in data/, one JSON file per former spreadsheet tab.
// This replaces the workbook as the build's source of truth.
//
// File shape (data/Gear.json):
//   {
//     "tab": "Gear",
//     "columns": ["Name", "Group", ..., "Skill", "Skill#2", ...],   // field names, in column order
//     "headers": { "Skill#2": "Skill" },                            // only where the original header differs
//     "rows": [
//       { "Name": "Light Helmet", "Group": "Apparel", "Bulk": 4, ... },   // empty cells are left out
//       ...
//     ]
//   }
// Field names are the column headers, made unique: a repeated header gets "#2", "#3"...; a blank
// header becomes "#<column letter>" (e.g. "#K"). Row order is kept, and so are rows whose first
// column is blank (the build skips those, as it always did). Values keep their types: 3.1 and "3.1"
// stay different, because the generated files print them differently.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { DATA_SHEETS } from "./workbook.mjs";

export const DATA_DIR = "data";

function columnLetter(index) {
    let s = "";
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
}

function uniqueKeys(headers) {
    const seen = new Map();
    return headers.map((h, i) => {
        if (h === "" || h === null || h === undefined) return `#${columnLetter(i)}`;
        const text = String(h);
        const count = (seen.get(text) ?? 0) + 1;
        seen.set(text, count);
        return count === 1 ? text : `${text}#${count}`;
    });
}

function toJsonValue(v) {
    if (v instanceof Date) throw new Error(`Date values aren't supported in data files (${v.toISOString()})`);
    return v;
}

// Workbook tab -> data file object.
export function tabToData(workbook, tab) {
    const grid = workbook.grid(tab);
    const headers = grid[0] ?? [];
    const columns = uniqueKeys(headers);
    const headerOverrides = {};
    columns.forEach((key, i) => { if (key !== headers[i]) headerOverrides[key] = headers[i] ?? ""; });
    const rows = [];
    for (const line of grid.slice(1)) {
        if (!line.some((v) => v !== "")) continue; // fully empty row
        const row = {};
        columns.forEach((key, i) => { if (line[i] !== "" && line[i] !== undefined) row[key] = toJsonValue(line[i]); });
        rows.push(row);
    }
    const out = { tab, columns };
    if (Object.keys(headerOverrides).length) out.headers = headerOverrides;
    out.rows = rows;
    return out;
}

// Pretty enough to read and diff: one field per line inside each row.
export function formatData(data) {
    const lines = ["{"];
    lines.push(`  "tab": ${JSON.stringify(data.tab)},`);
    lines.push(`  "columns": ${JSON.stringify(data.columns)},`);
    if (data.headers) lines.push(`  "headers": ${JSON.stringify(data.headers)},`);
    lines.push(`  "rows": [`);
    data.rows.forEach((row, i) => {
        const fields = Object.entries(row).map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
        lines.push(`    {\n${fields.join(",\n")}\n    }${i < data.rows.length - 1 ? "," : ""}`);
    });
    lines.push("  ]", "}");
    return lines.join("\n") + "\n";
}

export function dataFilePath(root, tab) {
    return path.join(root, DATA_DIR, `${tab}.json`);
}

export function hasDataFiles(root) {
    const dir = path.join(root, DATA_DIR);
    return existsSync(dir) && DATA_SHEETS.every((t) => existsSync(dataFilePath(root, t)));
}

// Writes data/<tab>.json for every tab the build reads.
export function exportWorkbook(root, workbook) {
    mkdirSync(path.join(root, DATA_DIR), { recursive: true });
    const written = [];
    for (const tab of DATA_SHEETS) {
        const data = tabToData(workbook, tab);
        writeFileSync(dataFilePath(root, tab), formatData(data));
        written.push({ tab, rows: data.rows.length, columns: data.columns.length });
    }
    return written;
}

// Same interface as Workbook (read / header / lastColumn / grid / source), so the generator
// doesn't know or care which one it's reading.
export class DataFiles {
    constructor(root) {
        this.root = root;
        this.source = `${DATA_DIR}/ (data files)`;
        this.cache = new Map();
        this.dirty = new Set();
    }

    data(tab) {
        if (!this.cache.has(tab)) {
            const file = dataFilePath(this.root, tab);
            if (!existsSync(file)) throw new Error(`Missing data file ${path.relative(this.root, file)}`);
            this.cache.set(tab, JSON.parse(readFileSync(file, "utf8")));
        }
        return this.cache.get(tab);
    }

    headerText(tab) {
        const d = this.data(tab);
        return d.columns.map((key) => (d.headers && key in d.headers ? d.headers[key] : key));
    }

    lastColumn(tab) { return this.data(tab).columns.length; }
    header(tab) { return this.headerText(tab); }

    rowArray(tab, row) {
        return this.data(tab).columns.map((key) => (key in row ? row[key] : ""));
    }

    // grid[0] is the header; grid[n] is rows[n - 1]. Built fresh each call; use setCell to change data.
    grid(tab) {
        return [this.headerText(tab), ...this.data(tab).rows.map((r) => this.rowArray(tab, r))];
    }

    read(tab, startRow = 2) {
        return this.grid(tab).slice(startRow - 1).filter((r) => r[0] !== "");
    }

    // row is 1-based like a sheet row (row 1 = header), col is 1-based.
    setCell(tab, row, col, value) {
        const d = this.data(tab);
        const target = d.rows[row - 2];
        if (!target) throw new Error(`${tab}: no data row at sheet row ${row}`);
        const key = d.columns[col - 1];
        if (value === "" || value === undefined) delete target[key];
        else target[key] = value;
        this.dirty.add(tab);
    }

    save() {
        const saved = [...this.dirty];
        for (const tab of saved) writeFileSync(dataFilePath(this.root, tab), formatData(this.data(tab)));
        this.dirty.clear();
        return saved;
    }
}

export function listDataFiles(root) {
    const dir = path.join(root, DATA_DIR);
    return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
}
