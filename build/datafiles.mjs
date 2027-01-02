// The game data as plain files in data/, one JSON file per tab (the tabs of the retired
// Features-Wux2 spreadsheet). This is the build's source of truth; edit it with `npm run editor`.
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
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
export const DATA_DIR = "data";

// Every tab the generator reads (see Generator/DataFormatter.js readDatabase calls).
export const DATA_SHEETS = [
    "Techniques", "Skills", "Languages", "Lores", "Jobs", "Gear", "Goods", "Consumables",
    "Symptoms", "Illnesses", "Status", "Perks", "DefinitionTypes", "GroupDefinitions", "Definitions", "SystemDefinitions",
    "Names", "RacesByRegion",
];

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

// Reads (and, for Version write-back, edits) the data files.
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
