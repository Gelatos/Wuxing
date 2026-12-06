// Generates Sheet-v2/WAPI-Definitions.js, WJS-TechDef.js and WCS-Sheet.html from the data files.
//
// Runs the generator (Generator/DataFormatter.js and the WuxGS-*.js builders) inside Node `vm`
// contexts, giving it the data files as its data source (see SheetDatabaseObject).
//
// Each stage gets a fresh context, because the generator uses the previously generated
// definitions (WuxDef, WuxTechs, ...) and `var X = X || (...)` would otherwise keep the old copy:
//   1. Definitions: seeded with the committed WAPI-Definitions.js + WJS-TechDef.js
//   2. Tech:        uses the new definitions from stage 1
//   3. Sheet:       uses the new definitions and the new tech from stage 2
import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GENERATOR_FILES } from "./manifest.mjs";

export const GENERATED = {
    definitions: "Sheet-v2/WAPI-Definitions.js",
    tech: "Sheet-v2/WJS-TechDef.js",
    sheet: "Sheet-v2/WCS-Sheet.html",
};

export { GENERATOR_FILES };

function columnNumber(letters) {
    let n = 0;
    for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n;
}

// Minimal stand-ins for the SpreadsheetApp objects the generator touches outside readDatabase:
// header lookups (getNamedColumn) and the Version write-back in updateChangedTechniqueVersion.
export class FakeRange {
    constructor(sheet, row, col, rows = 1, cols = 1) {
        Object.assign(this, { sheet, row, col, rows, cols });
    }
    getRow() { return this.row; }
    getColumn() { return this.col; }
    getValues() {
        const out = [];
        for (let r = 0; r < this.rows; r++) {
            const line = [];
            for (let c = 0; c < this.cols; c++) line.push(this.sheet.cell(this.row + r, this.col + c));
            out.push(line);
        }
        return out;
    }
    getValue() { return this.sheet.cell(this.row, this.col); }
    setValue(v) { this.sheet.setCell(this.row, this.col, v); }
    setValues(values) { values.forEach((line, r) => line.forEach((v, c) => this.sheet.setCell(this.row + r, this.col + c, v))); }
    setFormula() {}
    setNote(note) { this.sheet.notes?.set(`${this.row}:${this.col}`, String(note ?? "")); }
    clearContent() {}
}

export class FakeSheet {
    constructor(name, grid, onWrite) {
        this.name = name;
        this.grid = grid;
        this.onWrite = onWrite;
    }
    getSheetName() { return this.name; }
    getLastRow() { return this.grid.length; }
    getLastColumn() { return this.grid[0]?.length ?? 0; }
    cell(row, col) { return this.grid[row - 1]?.[col - 1] ?? ""; }
    setCell(row, col, value) {
        const line = this.grid[row - 1];
        if (!line) throw new Error(`${this.name}: write to row ${row}, which isn't in the data`);
        const old = line[col - 1];
        line[col - 1] = value;
        this.onWrite?.(this.name, row, col, old, value);
    }
    getRange(a, b, c, d) {
        if (typeof a === "number") return new FakeRange(this, a, b, c ?? 1, d ?? 1);
        const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i.exec(a);
        if (!m) throw new Error(`${this.name}: unsupported range "${a}"`);
        const row = Number(m[2]), col = columnNumber(m[1]);
        if (!m[3]) return new FakeRange(this, row, col);
        return new FakeRange(this, row, col, Number(m[4]) - row + 1, columnNumber(m[3]) - col + 1);
    }
}

// Holds the data grids for the whole build, so a Version bump made in the tech stage is
// what every later read sees.
export class SheetSource {
    constructor(data) {
        this.data = data;
        this.grids = new Map();
        this.versionChanges = [];
    }
    grid(name) {
        if (!this.grids.has(name)) this.grids.set(name, this.data.grid(name));
        return this.grids.get(name);
    }
    sheet(name) {
        return new FakeSheet(name, this.grid(name), (sheet, row, col, old, value) => {
            this.versionChanges.push({ sheet, row, col, name: this.grid(sheet)[row - 1][0], old, value });
        });
    }
    // readDatabase(sheetName, startRow): rows from startRow down whose first column isn't empty.
    read(name, startRow) {
        return this.grid(name).slice(startRow - 1).filter((row) => row[0] !== "");
    }
    // getChangedVersionRows: row numbers whose Version cell says CHANGE, as [[row], ...].
    changedVersionRows(name, startRow) {
        const grid = this.grid(name);
        const col = grid[0].indexOf("Version");
        if (col < 0) return [];
        const rows = [];
        for (let r = startRow - 1; r < grid.length; r++) if (grid[r][col] === "CHANGE") rows.push([r + 1]);
        return rows;
    }
}

// Runs inside each context, after the generator files are loaded. Rows are copied into the
// context's own arrays so the generator never sees objects from outside its realm.
const DRIVER = `
var __source = {
    read: (sheetName, startRow) => Array.from(__host.read(sheetName, startRow), (row) => Array.from(row)),
    changedVersionRows: (sheetName, startRow) => Array.from(__host.changedVersionRows(sheetName, startRow), (row) => Array.from(row)),
    getSheetByName: (name) => __host.sheet(name),
};
var __assessment = new DatabaseAssessment(__source);
`;

function createContext(root, source, seeds) {
    const logs = [];
    const host = {
        read: (n, s) => source.read(n, s),
        changedVersionRows: (n, s) => source.changedVersionRows(n, s),
        sheet: (n) => source.sheet(n),
    };
    const log = (...args) => logs.push(args.map(String).join(" "));
    const context = vm.createContext({ __host: host, console: { log, warn: log, error: log, info: log } });
    const run = (code, filename) => vm.runInContext(code, context, { filename });

    // Every file shares one global scope, as the sheet's scripts do. The seed definitions go
    // after the libraries and before the generator, so the generator finds WuxDef etc.
    const [libs, generator] = [GENERATOR_FILES.slice(0, 2), GENERATOR_FILES.slice(2)];
    for (const f of libs) run(readFileSync(path.join(root, f), "utf8"), f);
    for (const [name, code] of Object.entries(seeds)) run(code, name);
    for (const f of generator) run(readFileSync(path.join(root, f), "utf8"), f);
    run(DRIVER, "build/generate.mjs (driver)");
    return { run, logs };
}

function runStage(label, root, source, seeds, body) {
    const ctx = createContext(root, source, seeds);
    let output;
    try {
        output = ctx.run(body, `build/generate.mjs (${label})`);
    } catch (err) {
        if (ctx.logs.length) console.error(ctx.logs.join("\n"));
        err.message = `${label} stage failed: ${err.message}`;
        throw err;
    }
    for (const line of ctx.logs) console.log(`    [${label}] ${line}`);
    if (typeof output !== "string") throw new Error(`${label} stage didn't produce any text`);
    return output;
}

// Returns { definitions, tech, sheet } (file contents) and the Version cells it bumped.
export function generate(root, data) {
    const source = new SheetSource(data);
    const committed = (f) => readFileSync(path.join(root, f), "utf8");

    const definitions = runStage("definitions", root, source,
        { [GENERATED.definitions]: committed(GENERATED.definitions), [GENERATED.tech]: committed(GENERATED.tech) },
        `__assessment.setSheetDb(true, false, false); __assessment.printDefinitionDatabase()`);

    const tech = runStage("tech", root, source,
        { [`${GENERATED.definitions} (new)`]: definitions, [GENERATED.tech]: committed(GENERATED.tech) },
        `__assessment.setSheetDb(false, true, false); __assessment.printTechniqueDatabase()`);

    const sheet = runStage("sheet", root, source,
        { [`${GENERATED.definitions} (new)`]: definitions, [`${GENERATED.tech} (new)`]: tech },
        `__assessment.setSheetDb(false, false, true); __assessment.printCharacterSheetBase()`);

    return { files: { definitions, tech, sheet }, versionChanges: source.versionChanges };
}
