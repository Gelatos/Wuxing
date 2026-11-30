// Reads the Wuxing workbook (.numbers or .xlsx) into the same shape the Apps Script build got
// from SheetDatabaseObject.readDatabase: an array of rows, each an array of cell values
// (strings, numbers, booleans, Dates; empty cells are ""), padded to the sheet's last column,
// keeping only rows whose column A is not empty.
//
// .numbers files are read directly by SheetJS. If that fails, or a required tab comes back
// missing or empty, Numbers itself is asked (via osascript) to export a temporary .xlsx, which
// is read instead. Set WUX_NUMBERS_MODE=export to always use the Numbers export, or
// WUX_NUMBERS_MODE=direct to never use it.

import { existsSync, statSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

// Every tab the generator reads (see DataFormatter.js / readDatabase calls).
export const DATA_SHEETS = [
    "Techniques", "Skills", "Languages", "Lores", "Jobs", "Gear", "Goods", "Consumables",
    "Status", "Perks", "DefinitionTypes", "GroupDefinitions", "Definitions", "SystemDefinitions",
    "Names", "RacesByRegion",
];

const CANDIDATES = ["GoogleSheets/Features-Wux2.numbers", "GoogleSheets/Features-Wux2.xlsx"];

// Picks the workbook: WUX_WORKBOOK if set, otherwise the .numbers file, otherwise the .xlsx.
// If both exist, the newer one wins and a note is printed so a stale copy is never used silently.
export function resolveWorkbookPath(root) {
    if (process.env.WUX_WORKBOOK) return path.resolve(root, process.env.WUX_WORKBOOK);
    const found = CANDIDATES.map((p) => path.join(root, p)).filter(existsSync);
    if (found.length === 0) throw new Error(`No workbook found. Looked for: ${CANDIDATES.join(", ")}`);
    if (found.length === 1) return found[0];
    found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    console.warn(`Note: both ${CANDIDATES.map((p) => path.basename(p)).join(" and ")} exist; using the newer, ${path.basename(found[0])}. Set WUX_WORKBOOK to choose.`);
    return found[0];
}

async function loadSheetJS() {
    try {
        const XLSX = await import("xlsx");
        return XLSX.default ?? XLSX;
    } catch {
        throw new Error("SheetJS isn't installed. Run `npm install` in the repo root.");
    }
}

// Numbers names exported sheets "<Sheet> - <Table>" when a sheet has more than one table, and
// some exports keep "- Table 1" even with one. Map those back to the plain sheet name.
function normaliseSheetNames(wb) {
    const map = new Map();
    for (const name of wb.SheetNames) {
        const plain = name.replace(/\s+-\s+Table\s+\d+$/i, "");
        if (!map.has(plain)) map.set(plain, wb.Sheets[name]);
        else if (plain !== name) console.warn(`Warning: sheet "${plain}" has more than one table; only the first is used ("${name}" ignored).`);
    }
    return map;
}

function exportNumbersToXlsx(numbersPath) {
    if (process.platform !== "darwin") throw new Error("Exporting from Numbers needs macOS.");
    const dir = mkdtempSync(path.join(tmpdir(), "wux-numbers-"));
    const out = path.join(dir, "export.xlsx");
    const script = `
on run argv
    set src to POSIX file (item 1 of argv)
    set dst to POSIX file (item 2 of argv)
    tell application "Numbers"
        set wasOpen to false
        repeat with d in documents
            try
                if (file of d as text) is (src as text) then set wasOpen to true
            end try
        end repeat
        set doc to open src
        export doc to dst as Microsoft Excel
        if not wasOpen then close doc saving no
    end tell
end run`;
    execFileSync("osascript", ["-e", script, numbersPath, out], { stdio: ["ignore", "ignore", "pipe"] });
    return { file: out, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function missingSheets(sheets) {
    return DATA_SHEETS.filter((name) => {
        const ws = sheets.get(name);
        return !ws || !ws["!ref"];
    });
}

// Converts one SheetJS cell to what Google's getValues() returns.
function cellValue(XLSX, cell) {
    if (!cell || cell.v === undefined || cell.v === null) return "";
    switch (cell.t) {
        case "e": return cell.w ?? XLSX.SSF?.format?.("General", cell.v) ?? "#ERROR!"; // e.g. "#REF!"
        case "d": return cell.v instanceof Date ? cell.v : new Date(cell.v);
        case "z": return "";
        default: return cell.v; // "s" string, "n" number, "b" boolean
    }
}

export class Workbook {
    constructor(XLSX, sheets, source) {
        this.XLSX = XLSX;
        this.sheets = sheets;
        this.source = source; // description for logs, e.g. "Features-Wux2.numbers (direct)"
    }

    static async open(file) {
        const XLSX = await loadSheetJS();
        const isNumbers = path.extname(file).toLowerCase() === ".numbers";
        const mode = (process.env.WUX_NUMBERS_MODE ?? "auto").toLowerCase();
        const opts = { cellDates: true, cellFormula: false, cellStyles: false, dense: false };

        if (!isNumbers || mode !== "export") {
            try {
                const wb = XLSX.read(readFileSync(file), opts);
                const sheets = normaliseSheetNames(wb);
                const missing = missingSheets(sheets);
                if (missing.length === 0) return new Workbook(XLSX, sheets, `${path.basename(file)}${isNumbers ? " (direct)" : ""}`);
                if (!isNumbers || mode === "direct") throw new Error(`Workbook is missing or has empty tabs: ${missing.join(", ")}`);
                console.warn(`Reading the .numbers file directly lost tabs (${missing.join(", ")}); exporting through Numbers instead.`);
            } catch (err) {
                if (!isNumbers || mode === "direct") throw err;
                console.warn(`Reading the .numbers file directly failed (${err.message}); exporting through Numbers instead.`);
            }
        }

        const exported = exportNumbersToXlsx(file);
        try {
            const wb = XLSX.read(readFileSync(exported.file), opts);
            const sheets = normaliseSheetNames(wb);
            const missing = missingSheets(sheets);
            if (missing.length > 0) throw new Error(`Numbers export is missing or has empty tabs: ${missing.join(", ")}`);
            return new Workbook(XLSX, sheets, `${path.basename(file)} (exported by Numbers)`);
        } finally {
            exported.cleanup();
        }
    }

    sheet(name) {
        const ws = this.sheets.get(name);
        if (!ws) throw new Error(`Workbook has no tab named "${name}". Tabs: ${[...this.sheets.keys()].join(", ")}`);
        return ws;
    }

    // Column count, matching Google's getLastColumn(): the last column holding any value.
    // Numbers tables can carry empty trailing columns, so the declared range isn't trusted.
    lastColumn(name) {
        const ws = this.sheet(name);
        if (!ws["!ref"]) return 0;
        const range = this.XLSX.utils.decode_range(ws["!ref"]);
        let last = -1;
        for (const addr of Object.keys(ws)) {
            if (addr[0] === "!") continue;
            const c = ws[addr];
            if (c.v === undefined || c.v === null || c.v === "") continue;
            const col = this.XLSX.utils.decode_cell(addr).c;
            if (col > last) last = col;
        }
        return Math.min(last, range.e.c) + 1;
    }

    // Equivalent of readDatabase(sheetName, startRow): rows from startRow (1-based) down,
    // columns A..lastColumn, only rows where column A isn't empty.
    read(name, startRow = 2) {
        const ws = this.sheet(name);
        if (!ws["!ref"]) return [];
        const { encode_cell, decode_range } = this.XLSX.utils;
        const lastRow = decode_range(ws["!ref"]).e.r;
        const width = this.lastColumn(name);
        const rows = [];
        for (let r = startRow - 1; r <= lastRow; r++) {
            const first = cellValue(this.XLSX, ws[encode_cell({ r, c: 0 })]);
            if (first === "") continue;
            const row = new Array(width);
            for (let c = 0; c < width; c++) row[c] = cellValue(this.XLSX, ws[encode_cell({ r, c })]);
            rows.push(row);
        }
        return rows;
    }

    // Every row from row 1 down (grid[r - 1] is sheet row r), padded to lastColumn, nothing
    // filtered out. The generator uses it where Apps Script addressed cells by row number.
    grid(name) {
        const ws = this.sheet(name);
        if (!ws["!ref"]) return [];
        const { encode_cell, decode_range } = this.XLSX.utils;
        const lastRow = decode_range(ws["!ref"]).e.r;
        const width = this.lastColumn(name);
        const rows = [];
        for (let r = 0; r <= lastRow; r++) {
            const row = new Array(width);
            for (let c = 0; c < width; c++) row[c] = cellValue(this.XLSX, ws[encode_cell({ r, c })]);
            rows.push(row);
        }
        return rows;
    }

    // Row 1 values, padded to lastColumn (what getNamedColumn() searches).
    header(name, headerRow = 1) {
        const ws = this.sheet(name);
        const { encode_cell } = this.XLSX.utils;
        const width = this.lastColumn(name);
        const row = new Array(width);
        for (let c = 0; c < width; c++) row[c] = cellValue(this.XLSX, ws[encode_cell({ r: headerRow - 1, c })]);
        return row;
    }
}

export async function openWorkbook(root) {
    return Workbook.open(resolveWorkbookPath(root));
}
