// Live technique assessment for the editor: runs the generator's assessment code
// (AssessTechniqueAtRow / AssessGearAtRow from DataFormatter.js and WuxGS-TechniqueAssessment.js),
// unchanged, against a stand-in sheet made from the rows being edited.
//
// What the old spreadsheet wrote on every edit, this returns as changes instead:
//   Assessment + Pts columns (Pts can run down several rows of an entry), Generated Groups,
//   the breakdown note, and Version = "CHANGE".
// "CHANGE" is turned straight into the next version number here, counted from the version in the
// last build (Sheet-v2/WJS-TechDef.js). So editing an entry several times between builds bumps it
// once, never twice, and the build never has a CHANGE left to resolve.
import vm from "node:vm";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { GENERATOR_FILES, GENERATED, FakeSheet } from "./generate.mjs";

export const ASSESSED_TABS = { Techniques: "AssessTechniqueAtRow", Gear: "AssessGearAtRow", Consumables: "AssessConsumableAtRow" };

// Rows to send either side of the edited row: GetTechniqueForAssessment looks at most 15 rows
// back and forward to find the rest of an entry.
export const WINDOW = 16;

// Same rule as TechniqueData.incrementVersion: add one to the last part.
export function nextVersion(version) {
    const parts = String(version).split(".");
    const last = parseInt(parts[parts.length - 1]);
    parts[parts.length - 1] = isNaN(last) ? 0 : last + 1;
    return parts.join(".");
}

export class Assessor {
    constructor(root) {
        this.root = root;
        this.ctx = null;
        this.stamp = "";
    }

    // One context, reloaded whenever the generated files change (i.e. after a build), so
    // version bumps are always counted from the latest built versions.
    context() {
        const files = [GENERATED.definitions, GENERATED.tech].map((f) => path.join(this.root, f));
        const stamp = files.map((f) => statSync(f).mtimeMs).join("|");
        if (this.ctx && stamp === this.stamp) return this.ctx;
        const quiet = () => {};
        const ctx = vm.createContext({ console: { log: quiet, warn: quiet, error: quiet, info: quiet } });
        const run = (file) => vm.runInContext(readFileSync(path.join(this.root, file), "utf8"), ctx, { filename: file });
        GENERATOR_FILES.slice(0, 2).forEach(run);
        run(GENERATED.definitions);
        run(GENERATED.tech);
        GENERATOR_FILES.slice(2).forEach(run);
        this.ctx = ctx;
        this.stamp = stamp;
        return ctx;
    }

    builtVersion(tab, name) {
        const ctx = this.context();
        ctx.__name = name;
        const code = tab === "Techniques"
            ? `(function () { let t = WuxTechs.Get(__name); return t ? t.version : undefined; })()`
            : `(function () { let i = WuxItems.Get(__name); return i && i.hasTechnique && i.technique ? i.technique.version : undefined; })()`;
        try { return vm.runInContext(code, ctx); } catch { return undefined; }
    }

    // tab: "Techniques" | "Gear" | "Consumables"
    // headers: header text per column (what getNamedColumn looks for); columns: field keys
    // rows: plain row objects, a window of the tab; offset: index of rows[0] in the whole tab
    // index: index (in the whole tab) of the edited row
    // Returns { changes: [{ index, key, value }], note, version: { name, from, to } | null }
    assess({ tab, headers, columns, rows, offset, index }) {
        const fn = ASSESSED_TABS[tab];
        if (!fn) throw new Error(`No assessment for ${tab}`);
        const ctx = this.context();
        const grid = [headers.slice(), ...rows.map((r) => columns.map((k) => (k in r ? r[k] : "")))];
        const writes = new Map(); // "row:col" -> value
        const sheet = new FakeSheet(tab, grid, (_s, row, col, _old, value) => writes.set(`${row}:${col}`, { row, col, value }));
        sheet.notes = new Map();
        ctx.__sheet = sheet;
        const sheetRow = index - offset + 2;
        vm.runInContext(`${fn}(__sheet, ${sheetRow});`, ctx, { filename: "assess" });

        const versionCol = headers.indexOf("Version") + 1;
        const assessCol = headers.indexOf("Assessment") + 1;
        const changes = [];
        let version = null;
        let note = "";
        // The assessment writes "Calculating..." first and never replaces it for an item without a
        // technique. Such an item has nothing to rate, so its rating and points are blank.
        const ptsCol = headers.indexOf("Pts") + 1;
        for (const w of [...writes.values()]) {
            if (w.col !== assessCol || w.value !== "Calculating...") continue;
            w.value = "";
            if (ptsCol) writes.set(`${w.row}:${ptsCol}`, { row: w.row, col: ptsCol, value: "" });
        }
        for (const { row, col, value } of writes.values()) {
            const key = columns[col - 1];
            const at = offset + row - 2;
            if (key === undefined || row < 2 || row - 2 >= rows.length) continue;
            if (col === versionCol && value === "CHANGE") {
                const name = grid[row - 1][0];
                const from = this.builtVersion(tab, name);
                const to = from === undefined ? "3.0" : nextVersion(from);
                version = { name, from: from ?? null, to, index: at };
                changes.push({ index: at, key, value: to });
                continue;
            }
            const before = rows[row - 2][key];
            if ((before ?? "") !== value) changes.push({ index: at, key, value });
        }
        for (const [where, text] of sheet.notes) {
            if (where.endsWith(`:${assessCol}`)) note = text;
        }
        return { changes, note, version };
    }

    // Assesses many entries of a tab at once. rows: the whole tab; indexes: each entry's first row.
    // Nothing was edited, so a version only moves when the entry's Generated Groups came out
    // different (those go into the sheet; the rating and points don't).
    // Returns [{ index, changes, version, error? }], leaving out entries that came out the same.
    assessAll({ tab, headers, columns, rows, indexes }) {
        const out = [];
        for (const index of indexes) {
            const offset = Math.max(0, index - WINDOW);
            try {
                let { changes, version } = this.assess({ tab, headers, columns, rows: rows.slice(offset, index + WINDOW + 1), offset, index });
                if (!changes.some((c) => c.key === "Generated Groups")) {
                    changes = changes.filter((c) => c.key !== "Version");
                    version = null;
                }
                if (changes.length) out.push({ index, changes, version });
            } catch (err) {
                out.push({ index, changes: [], version: null, error: err.message });
            }
        }
        return out;
    }
}
