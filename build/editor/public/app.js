// Wuxing data editor (browser side). Plain JavaScript, no build step.
"use strict";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Tabs whose entries the spreadsheet assessed on every edit, and the columns that assessment fills in.
const ASSESSED = ["Techniques", "Gear", "Consumables"];
const COMPUTED = ["Assessment", "Pts", "Generated Groups", "Version"];
const WINDOW = 16;

// Tabs where one entry spans several rows. The entry's first row holds the entry and its first
// effect; each row right after it with the same name and no action adds one more effect (that's
// how the generator reads them). An optional "title" row (just the name, repeated) can sit above.
// The editor shows such an entry as one row with an Effects section; the data stays row-shaped.
const GROUPED = {
    Techniques: {
        actionKey: "Action#2",
        effectKeys: ["Defense", "E_Target", "E_Type", "E_SubType", "D_Val", "D_Type", "Formula", "D_Effect", "D_Traits"],
        perEffect: ["Pts"], // computed per effect row
        leadKey: "Tier", // shown first in the table, in place of the number of effects
    },
};
// Gear and Consumables carry a technique in the same columns; their action column is plain "Action".
GROUPED.Gear = { ...GROUPED.Techniques, actionKey: "Action", leadKey: null };
GROUPED.Consumables = GROUPED.Gear;
const filled = (v) => v !== undefined && v !== "";

// Assessed tabs always show the rating and points right after the name, so they're left out of
// the column picker.
const PINNED = ["Assessment", "Pts"];
const PIN_LABELS = { "Action#2": "Action Type", "Action": "Action Type", "EN Cst": "Qi" };

// Tabs whose table headers open a filter menu. EFFECTS stands for the "Effects" count column,
// which isn't a data column.
const FILTERABLE = ["Techniques", "Perks", "Gear", "Consumables"];
const EFFECTS = "@effects";
// Broad kinds of technique, offered at the top of the Techniques tab's TechSet filter. The style ones
// come from the sheet's own style lists: GroupDefinitions rows in TechAutoFilter, by Sub Group.
const STYLE_CATEGORIES = {
    "Melee Weapon Styles": "Melee", "Ranged Weapon Styles": "Ranged", "Athletics Styles": "Athletics",
    "Negotiation Styles": "Negotiation", "Combat Styles": "Social combat", "Versatile Styles": "Social versatile",
    "Wood Magic Styles": "Wood", "Fire Magic Styles": "Fire",
    "Earth Magic Styles": "Earth", "Metal Magic Styles": "Metal", "Water Magic Styles": "Water",
    "Universal Magic Styles": "Universal", "General Styles": "General", "Special Magic Styles": "Special",
};
const CATEGORIES = ["Basic techniques", "Perks", "Job techniques", ...Object.values(STYLE_CATEGORIES), "Gear techniques"];
const TECHSET_CATEGORIES = { Basic: CATEGORIES[0], "Job Change": CATEGORIES[0], "Spirit Change": CATEGORIES[0], Perk: "Perks", Gear: "Gear techniques" };

// The toolbar's Effects filter: what each effect does, like "Favor" or "Status: Chilled".
const EFFECT_TYPES = "@effectTypes";
// Effect types whose D_Effect is a keyword (Force, Chilled, Fog...) rather than a sentence or number.
const KEYWORD_EFFECTS = ["Damage", "Status", "Terrain", "Boost", "Break"];
// Columns holding "A; B; C" lists. Their filters offer A, B and C separately, never the combination.
// Other columns (Flavor, Description, Formula...) use ";" as ordinary punctuation.
const LISTS = ["TechSet", "Group", "Affinity", "Generated Groups", "Keywords", "Techniques", "Traits", "Components"];

// Colour band for a rating, from cool (too weak) through green (average) to red (too strong).
function ratingClass(text) {
    const t = String(text ?? "").trim();
    if (/^invalid/i.test(t)) return "r-invalid";
    if (/^too strong/i.test(t)) return "r-toostrong";
    if (/^strong/i.test(t)) return "r-strong";
    if (/^average/i.test(t)) return "r-average";
    if (/^weak/i.test(t)) return "r-weak";
    if (/^too weak/i.test(t)) return "r-tooweak";
    if (t === "???") return "r-unknown";
    return "";
}

// The entry row's Pts reads "<point range>\n<total>; <first effect's points>".
function pointsSummary(pts) {
    if (!filled(pts)) return null;
    const [first, second] = String(pts).split("\n");
    if (second === undefined) return { total: first.split(";")[0].trim(), range: "" };
    return { total: second.split(";")[0].trim(), range: first.trim() };
}

// How the form shows an assessed value. On the entry's own row, Pts is cut down to the first
// effect's points, like the other effects; the range and total are in the table's Points column.
function computedText(key, v) {
    const text = String(v ?? "");
    if (key !== "Pts" || !text.includes("\n")) return text;
    return text.split("\n")[1].split(";").slice(1).join(";").trim();
}

const state = {
    tabs: [],             // [{ tab, rows, columns }] from the server
    loaded: new Map(),    // tab -> TabState (kept while switching tabs, so unsaved edits survive)
    current: null,        // TabState
    selectedId: null,
    search: "",
    categories: { styles: new Map(), jobs: new Set() }, // see loadCategories
    nextId: 1,
};

// ---------- Tab state ----------

class TabState {
    constructor(payload) {
        this.tab = payload.tab;
        this.columns = payload.columns;
        this.headers = payload.headers ?? {};
        this.hash = payload.hash;
        this.rows = payload.rows.map((r) => ({ _id: state.nextId++, ...r }));
        this.group = GROUPED[this.tab] ?? null;
        this.resetBaseline();
        this.colTypes = inferTypes(this.columns, payload.rows);
        this.assessed = ASSESSED.includes(this.tab);
        // Grouped tabs also pin the action type and Qi cost next to the points (if the tab uses them).
        this.extraPinned = this.group ? [this.group.actionKey, "EN Cst"].filter((k) => payload.rows.some((r) => k in r)) : [];
        this.visible = loadVisibleColumns(this.tab, this.columns, payload.rows)
            .filter((c) => !(this.assessed && PINNED.includes(c)) && !this.alwaysShown(c));
        this.suggestions = buildSuggestions(this.columns, payload.rows, this.assessed);
        this.filters = new Map(); // column -> { text, min, max, values: Set }
        this.merges = []; // merges with a changed file, for undo steps from before them
        this.history = { undo: [], redo: [], now: snapshot(this), key: null, at: 0 };
    }
    // Columns the table always shows, so the column picker leaves them out.
    alwaysShown(key) { return this.extraPinned.includes(key) || (!!this.group && key === this.group.leadKey); }
    resetBaseline() {
        this.regroup();
        this.setBaseline(this.rows);
    }
    // The rows as they are in the file: what counts as changed is measured against these.
    setBaseline(rows) {
        this.original = new Map(rows.map((r) => [r._id, rowJson(r, this.columns)]));
        this.originalOrder = rows.map((r) => r._id);
        this.originalEntryIds = new Map(viewOf(this, rows).entries.map((e) => [e.head._id, entryIds(e)]));
    }
    // Splits the rows into entries: { title, head, effects, rows }. Without grouping, one row = one entry.
    regroup() {
        const rows = this.rows, g = this.group, first = this.columns[0];
        this.entries = [];
        this.entryOf = new Map();
        for (let i = 0; i < rows.length;) {
            const entry = { title: null, head: rows[i], effects: [] };
            if (g) {
                const name = entry.head[first];
                if (filled(name) && rows[i + 1]?.[first] === name && onlyName(entry.head, first)) entry.title = rows[i++];
                entry.head = rows[i++];
                while (i < rows.length && filled(name) && rows[i][first] === name && !filled(rows[i][g.actionKey])) entry.effects.push(rows[i++]);
            } else i++;
            entry.rows = [entry.title, entry.head, ...entry.effects].filter(Boolean);
            for (const r of entry.rows) this.entryOf.set(r._id, entry);
            this.entries.push(entry);
        }
    }
    label(row) {
        const first = row[this.columns[0]];
        const base = first !== undefined && first !== "" ? String(first) : `(row ${this.rows.indexOf(row) + 1}, no ${this.columns[0]})`;
        const entry = this.group && this.entryOf.get(row._id);
        if (entry && row === entry.title) return `${base} (title row)`;
        if (entry && entry.effects.includes(row)) return `${base} — effect ${entry.effects.indexOf(row) + 2}`;
        return base;
    }
    entryStatus(entry) {
        if (!this.original.has(entry.head._id)) return "added";
        if (this.originalEntryIds.get(entry.head._id) !== entryIds(entry)) return "changed";
        return entry.rows.some((r) => this.rowStatus(r) !== "") ? "changed" : "";
    }
    rowStatus(row) {
        if (!this.original.has(row._id)) return "added";
        return this.original.get(row._id) === rowJson(row, this.columns) ? "" : "changed";
    }
    isDirty() {
        if (this.rows.length !== this.originalOrder.length) return true;
        if (this.rows.some((r, i) => r._id !== this.originalOrder[i])) return true;
        return this.rows.some((r) => this.rowStatus(r) !== "");
    }
    // The stored key, where it says more than the header: repeated headers are told apart by "#2".
    keyHint(key) { return key.includes("#") && key !== this.headerText(key) ? key : ""; }
    headerText(key) { return key in this.headers ? (this.headers[key] || "(untitled)") : key; }
    plainRows() {
        return this.rows.map((r) => {
            const out = {};
            for (const key of this.columns) if (r[key] !== undefined && r[key] !== "") out[key] = r[key];
            return out;
        });
    }
}

function entryIds(entry) { return entry.rows.map((r) => r._id).join(","); }
function onlyName(row, first) { return Object.keys(row).every((k) => k === "_id" || k === first || !filled(row[k])); }
function hasEffect(ts, row) { return ts.group.effectKeys.some((k) => filled(row[k])); }

function rowJson(row, columns) {
    const out = {};
    for (const key of columns) if (row[key] !== undefined && row[key] !== "") out[key] = row[key];
    return JSON.stringify(out);
}

function inferTypes(columns, rows) {
    const types = {};
    for (const key of columns) {
        const seen = { string: 0, number: 0, boolean: 0 };
        for (const r of rows) if (key in r) seen[typeof r[key]]++;
        types[key] = seen.boolean && !seen.string && !seen.number ? "boolean"
            : seen.number && !seen.string ? "number"
            : seen.number ? "mixed" : "string";
    }
    return types;
}

// Columns with a small, fixed set of values (Group, Action, E_Type, D_Effect, Skill...) get a
// suggestion list built from the values already in the tab. You can still type anything; a value
// that isn't in the list is flagged so typos stand out.
function buildSuggestions(columns, rows, assessed) {
    const out = {};
    columns.forEach((key, i) => {
        if (i === 0 || (assessed && COMPUTED.includes(key))) return;
        const counts = new Map();
        let filled = 0, longest = 0;
        for (const r of rows) {
            if (!(key in r) || typeof r[key] !== "string") continue;
            filled++;
            longest = Math.max(longest, r[key].length);
            counts.set(r[key], (counts.get(r[key]) ?? 0) + 1);
        }
        if (filled < 5 || counts.size < 2 || counts.size > 80 || longest > 60) return;
        if (counts.size > filled * 0.6) return; // mostly unique values: free text, not a choice
        out[key] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
    });
    return out;
}

function loadVisibleColumns(tab, columns, rows) {
    try {
        const saved = JSON.parse(localStorage.getItem(`wux-cols-${tab}`));
        if (Array.isArray(saved)) {
            const kept = saved.filter((c) => columns.includes(c));
            if (kept.length) return kept;
        }
    } catch { /* ignore */ }
    // Default: the first six columns that hold anything.
    return columns.filter((c) => rows.some((r) => c in r)).slice(0, 6);
}

function saveVisibleColumns(ts) {
    localStorage.setItem(`wux-cols-${ts.tab}`, JSON.stringify(ts.visible));
}

// Turns what was typed into the stored value, keeping types stable:
// a number stays a number, text stays text, and a new value only becomes a number when it
// looks exactly like one and the column already holds numbers (like the spreadsheet did).
function parseInput(text, previous, colType) {
    if (text === "") return undefined;
    const numeric = /^-?\d+(\.\d+)?$/.test(text) && String(Number(text)) === text;
    if (typeof previous === "number") return numeric ? Number(text) : text;
    if (typeof previous === "string") return text;
    return numeric && (colType === "number" || colType === "mixed") ? Number(text) : text;
}

// ---------- Server calls ----------

async function api(method, url, body) {
    const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? `${res.status} ${res.statusText}`), { status: res.status });
    return data;
}

// ---------- Rendering ----------

function renderTabList() {
    $("#tabList").innerHTML = state.tabs.map((t) => {
        const ts = state.loaded.get(t.tab);
        const n = ts ? ts.rows.length : t.rows;
        const cls = [state.current?.tab === t.tab ? "active" : "", ts?.isDirty() ? "dirty" : ""].join(" ");
        return `<button type="button" class="${cls}" data-tab="${esc(t.tab)}"><span>${esc(t.tab)}</span><span class="n">${n}</span></button>`;
    }).join("");
}

function filteredEntries() {
    const ts = state.current;
    return entriesMatching(ts, null);
}

// Entries that pass the search box and every column filter except the one on `skipKey`.
function entriesMatching(ts, skipKey) {
    const q = state.search.trim().toLowerCase();
    const match = (r) => ts.columns.some((k) => r[k] !== undefined && String(r[k]).toLowerCase().includes(q));
    const filters = [...ts.filters].filter(([key]) => key !== skipKey);
    if (!q && !filters.length) return ts.entries;
    return ts.entries.filter((e) => (!q || e.rows.some(match)) && filters.every(([key, f]) => passesFilter(filterValues(ts, e, key), f)));
}

// What an entry holds in a column, as text ("" = blank). Effect columns count every effect of the entry.
function filterValues(ts, entry, key) {
    const row = entry.head;
    if (key === EFFECTS) return [String(effectCount(ts, entry))];
    if (key === EFFECT_TYPES) {
        // Each effect counts under its type alone ("Status") and in full ("Status: Chilled").
        const all = effectNames(ts, entry).flatMap(({ type, name }) => [type, name]);
        return all.length ? [...new Set(all)] : [""];
    }
    if (key === "Pts" && ts.assessed) return [pointsSummary(row.Pts)?.total ?? ""];
    if (ts.group?.effectKeys.includes(key)) {
        const all = [row, ...entry.effects].map((r) => String(r[key] ?? "")).filter((v) => v !== "");
        return all.length ? [...new Set(all)] : [""];
    }
    if (LISTS.includes(key)) {
        const parts = String(row[key] ?? "").split(";").map((v) => v.trim()).filter(Boolean);
        if (key === "TechSet" && ts.tab === "Techniques") parts.push(...categoriesOf(row, parts));
        return parts.length ? [...new Set(parts)] : [""];
    }
    return [String(row[key] ?? "")];
}

// The categories a technique is in. One with two styles can be in two; one with no style set has none.
function categoriesOf(row, techSets) {
    const { styles, jobs } = state.categories;
    if (techSets.some((t) => jobs.has(t))) return ["Job techniques"];
    const own = techSets.map((t) => TECHSET_CATEGORIES[t]).filter(Boolean);
    if (own.length) return own;
    return String(row.Group ?? "").split(";").map((g) => styles.get(g.trim())).filter(Boolean);
}

// Which category each style is in, and the names of the jobs, from their own tabs.
async function loadCategories() {
    const [groups, jobs] = await Promise.all(["GroupDefinitions", "Jobs"].map((t) => api("GET", `/api/tab/${t}`)));
    const styles = new Map();
    for (const r of groups.rows) {
        const style = r.Group === "TechAutoFilter" && String(r.Description ?? "").match(/Style_\w+/)?.[0];
        if (style && STYLE_CATEGORIES[r["Sub Group"]]) styles.set(style, STYLE_CATEGORIES[r["Sub Group"]]);
    }
    state.categories = { styles, jobs: new Set(jobs.rows.map((r) => r.Name)) };
}

function passesFilter(values, f) {
    const text = f.text.trim().toLowerCase();
    return values.some((v) => {
        if (f.values.size && !f.values.has(v)) return false;
        if (text && !v.toLowerCase().includes(text)) return false;
        if (f.min !== "" && (v === "" || !(Number(v) >= Number(f.min)))) return false;
        if (f.max !== "" && (v === "" || !(Number(v) <= Number(f.max)))) return false;
        return true;
    });
}

// What each effect of an entry does: { type: "Status", name: "Status: Remove Chilled" }.
// "Add" is left out as the normal case. An effect that's only a sentence is "Text".
function effectNames(ts, entry) {
    return [entry.head, ...entry.effects].filter((r) => hasEffect(ts, r)).map((r) => {
        const type = String(r.E_Type ?? "").trim() || "Text";
        const sub = String(r.E_SubType ?? "").trim();
        const word = KEYWORD_EFFECTS.includes(type) ? String(r.D_Effect ?? "").trim() : "";
        // Damage's subtype is a condition on it ("Status:Chilled"), so it goes after the damage type.
        const detail = (type === "Damage" ? [word, sub && `(${sub})`] : [sub === "Add" ? "" : sub, word]).filter(Boolean).join(" ");
        return { type, name: detail ? `${type}: ${detail}` : type };
    });
}

function effectCount(ts, entry) {
    return hasEffect(ts, entry.head) || entry.effects.length ? entry.effects.length + 1 : "";
}

function cellText(v) {
    if (v === undefined) return "";
    return String(v).replace(/\n/g, " ⏎ ");
}

function rowHtml(ts, entry, index) {
    const row = entry.head;
    const status = ts.entryStatus(entry);
    const first = ts.columns[0];
    const prev = ts.entries[index - 1]?.head;
    const cont = !ts.group && prev && row[first] !== undefined && row[first] === prev[first];
    const rating = ts.assessed ? ratingClass(row.Assessment) : "";
    const cls = [status, row._id === state.selectedId ? "selected" : "", cont ? "cont" : "", rating].join(" ");
    let pinned = "";
    if (ts.assessed) {
        const pts = pointsSummary(row.Pts);
        pinned = `<td class="rating ${rating}">${esc(row.Assessment ?? "")}</td>`
            + `<td class="pts" title="${esc(pts?.range ? `Total ${pts.total}; point range ${pts.range}` : row.Pts ?? "")}">${pts ? `<b>${esc(pts.total)}</b>${pts.range ? ` <span class="muted">${esc(pts.range)}</span>` : ""}` : ""}</td>`;
    }
    pinned += ts.extraPinned.map((k) => {
        const act = k === ts.group.actionKey && filled(row[k]) ? ` act act-${String(row[k]).trim().split(/\s/)[0]}` : "";
        return `<td class="pin${act}" title="${esc(row[k] ?? "")}">${esc(cellText(row[k]))}</td>`;
    }).join("");
    const cells = shownColumns(ts).map((k) => `<td title="${esc(row[k] ?? "")}">${esc(cellText(row[k]))}</td>`).join("");
    const lead = ts.group?.leadKey;
    const fx = !ts.group ? "" : `<td class="num" title="${lead ? esc(ts.headerText(lead)) : "Effects"}">${esc(lead ? row[lead] ?? "" : effectCount(ts, entry))}</td>`;
    return `<tr data-id="${row._id}" class="${cls}"><td class="num">${index + 1}</td>${fx}${firstCell(ts, row)}${pinned}${cells}</tr>`;
}

// With pinned columns, the name column comes first, then rating + points, then the rest you picked.
function shownColumns(ts) {
    return ts.assessed ? ts.visible.filter((k) => k !== ts.columns[0]) : ts.visible;
}
function firstCell(ts, row) {
    if (!ts.assessed) return "";
    const k = ts.columns[0];
    return `<td title="${esc(row[k] ?? "")}">${esc(cellText(row[k]))}</td>`;
}

function renderTable() {
    const ts = state.current;
    ts.regroup();
    const th = (k, label = ts.headerText(k), title = ts.keyHint(k) || ts.headerText(k)) => {
        if (!FILTERABLE.includes(ts.tab)) return `<th title="${esc(title)}">${esc(label)}</th>`;
        const on = ts.filters.has(k);
        return `<th class="filterable${on ? " filtered" : ""}"><button type="button" data-filter="${esc(k)}" title="${esc(title)} (click to filter)" aria-label="Filter ${esc(label)}${on ? " (active)" : ""}">${esc(label)}<span class="arrow" aria-hidden="true">▼</span></button></th>`;
    };
    const fx = !ts.group ? "" : ts.group.leadKey ? th(ts.group.leadKey) : th(EFFECTS, "Effects", "Number of effects");
    const pinned = (ts.assessed ? th(ts.columns[0]) + th("Assessment", "Rating") + th("Pts", "Points", "Total points, then the point range for this kind of entry") : "")
        + ts.extraPinned.map((k) => th(k, PIN_LABELS[k])).join("");
    $("#grid thead").innerHTML = `<tr><th>#</th>${fx}${pinned}${shownColumns(ts).map((k) => th(k)).join("")}</tr>`;
    const entries = filteredEntries();
    const html = entries.map((e) => rowHtml(ts, e, ts.entries.indexOf(e)));
    $("#grid tbody").innerHTML = html.join("") || `<tr><td class="none muted" colspan="99">Nothing matches.</td></tr>`;
    const unit = ts.group ? "entries" : "rows";
    $("#count").textContent = state.search || ts.filters.size ? `${entries.length} of ${ts.entries.length}` : `${ts.entries.length} ${unit}`;
    $("#clearFiltersBtn").disabled = !ts.filters.size && !state.search;
    renderEffectsButton();
    saveFilters();
    updateButtons();
}

// The toolbar's Effects filter button; when it's on, it says what it's filtering by.
function renderEffectsButton() {
    const ts = state.current;
    const f = ts.filters.get(EFFECT_TYPES);
    const by = f ? [...f.values].map((v) => v || "(none)").concat(f.text.trim() ? `“${f.text.trim()}”` : []) : [];
    const btn = $("#effectsBtn");
    btn.hidden = !ts.group;
    btn.classList.toggle("filtered", !!f);
    btn.querySelector(".on").textContent = !by.length ? "" : `: ${by[0]}${by.length > 1 ? ` +${by.length - 1}` : ""}`;
}

// Redraws the table row of the entry `row` belongs to.
function refreshRow(row) {
    const ts = state.current;
    const entry = ts.entryOf.get(row._id);
    if (!entry) return;
    const tr = $(`#grid tbody tr[data-id="${entry.head._id}"]`);
    if (tr) tr.outerHTML = rowHtml(ts, entry, ts.entries.indexOf(entry));
}

function selectedEntry() {
    return state.current?.entryOf.get(state.selectedId) ?? null;
}
function selectedRow() {
    return selectedEntry()?.head ?? null;
}
function rowById(id) {
    return state.current?.rows.find((r) => r._id === Number(id)) ?? null;
}

function originalOf(ts, row) {
    return ts.original.has(row._id) ? JSON.parse(ts.original.get(row._id)) : {};
}

function fieldHtml(ts, row, key, lists) {
    const v = row[key];
    const original = originalOf(ts, row);
    const changed = JSON.stringify(original[key]) !== JSON.stringify(v) ? " changed" : "";
    const type = ts.colTypes[key];
    const typeNote = typeof v === "number" ? "number" : typeof v === "boolean" ? "true/false" : "";
    const attrs = `data-key="${esc(key)}" data-row="${row._id}" aria-label="${esc(ts.headerText(key))}"`;
    let input;
    if (ts.assessed && COMPUTED.includes(key)) {
        input = `<div class="readonly${key === "Assessment" ? " " + ratingClass(v) : ""}" ${attrs}>${esc(computedText(key, v))}</div>`;
    } else if (type === "boolean" || typeof v === "boolean") {
        const opt = (val, text) => `<option value="${val}"${String(v ?? "") === val ? " selected" : ""}>${text}</option>`;
        input = `<select ${attrs}>${opt("", "")}${opt("true", "TRUE")}${opt("false", "FALSE")}</select>`;
    } else if (ts.suggestions[key] && !String(v ?? "").includes("\n")) {
        lists.add(key);
        const unknown = v !== undefined && v !== "" && !ts.suggestions[key].includes(String(v));
        input = `<input type="text" ${attrs} list="dl-${ts.columns.indexOf(key)}" value="${esc(v ?? "")}" spellcheck="false" autocomplete="off">`
            + `<div class="hint"${unknown ? "" : " hidden"}>Not one of this column's existing values</div>`;
    } else {
        input = `<textarea ${attrs} rows="1" spellcheck="false">${esc(v ?? "")}</textarea>`;
    }
    return `<div class="field${changed}${ts.assessed && COMPUTED.includes(key) ? " computed" : ""}"><label><span>${esc(ts.headerText(key))}${ts.keyHint(key) ? ` <span class="muted">(${esc(key)})</span>` : ""}</span><span class="type">${typeNote}</span></label>${input}</div>`;
}

function effectsHtml(ts, entry, showEmpty, lists) {
    const g = ts.group;
    const list = [entry.head, ...entry.effects];
    const showFirst = hasEffect(ts, entry.head) || entry.effects.length || state.openEffect === entry.head._id;
    const own = [...g.effectKeys, ...g.perEffect];
    const cards = (showFirst ? list : []).map((row, k) => {
        const empty = !hasEffect(ts, row);
        // Effect rows normally hold only effect fields; anything else on them is shown too, so nothing is hidden.
        const extra = k === 0 ? [] : ts.columns.slice(1).filter((c) => !own.includes(c) && filled(row[c]));
        const keys = [...own.filter((c) => showEmpty || empty || filled(row[c])), ...extra];
        const status = k > 0 && !ts.original.has(row._id) ? " added" : "";
        const btn = (act, text, title, disabled) => `<button type="button" data-act="${act}" data-k="${k}" title="${title}"${disabled ? " disabled" : ""}>${text}</button>`;
        return `<div class="effect${status}" data-row="${row._id}">
            <div class="effectHead"><strong>Effect ${k + 1}</strong>${k === 0 ? `<span class="muted">on the entry's own row</span>` : ""}
            <span class="effectBtns">${btn("effUp", "▲", "Move this effect up", k === 0)}${btn("effDown", "▼", "Move this effect down", k === list.length - 1)}${btn("effDel", "Remove", "Remove this effect", false)}</span></div>
            ${keys.map((key) => fieldHtml(ts, row, key, lists)).join("")}
        </div>`;
    });
    const none = cards.length ? "" : `<div class="muted">No effects.</div>`;
    return `<section class="effects"><h3>Effects</h3>${none}${cards.join("")}
        <button type="button" data-act="effAdd" title="Add another effect to this entry">+ Add effect</button></section>`;
}

function renderForm() {
    const ts = state.current;
    const entry = selectedEntry();
    const row = entry?.head;
    $("#formEmpty").hidden = !!row;
    $("#formBody").hidden = !row;
    if (!row) return;
    $("#formTitle").textContent = ts.label(row);
    const showEmpty = $("#showEmpty").checked;
    const g = ts.group;
    const lists = new Set();
    const html = [];
    ts.columns.forEach((key, i) => {
        if (g && (g.effectKeys.includes(key) || g.perEffect.includes(key))) return;
        if (!showEmpty && i > 0 && !filled(row[key])) return;
        html.push(fieldHtml(ts, row, key, lists));
    });
    if (g) html.push(effectsHtml(ts, entry, showEmpty, lists));
    for (const key of lists) html.push(`<datalist id="dl-${ts.columns.indexOf(key)}">${ts.suggestions[key].map((o) => `<option value="${esc(o)}">`).join("")}</datalist>`);
    $("#fields").innerHTML = html.join("");
    if (ts.assessed) runAssess(row, false); else $("#rating").hidden = true;
}

function updateButtons() {
    const ts = state.current;
    const entry = selectedEntry();
    const dirty = !!ts?.isDirty();
    const at = entry ? ts.entries.indexOf(entry) : -1;
    $("#recalcBtn").hidden = !ts?.assessed;
    $("#dupBtn").disabled = !entry;
    $("#delBtn").disabled = !entry;
    // Moving swaps with the neighbouring entry, which a column filter may be hiding.
    const filtered = !!ts?.filters.size;
    $("#upBtn").disabled = !entry || filtered || at === 0;
    $("#downBtn").disabled = !entry || filtered || at === ts.entries.length - 1;
    $("#saveBtn").disabled = !dirty;
    $("#saveBuildBtn").disabled = !dirty;
    $("#revertBtn").disabled = !dirty;
    renderTabList();
}

function renderColumnPicker() {
    const ts = state.current;
    const pickable = ts.assessed ? ts.columns.filter((k, i) => i > 0 && !PINNED.includes(k) && !ts.alwaysShown(k)) : ts.columns.filter((k) => !ts.alwaysShown(k));
    $("#colPicker").innerHTML = pickable.map((k) =>
        `<label><input type="checkbox" data-col="${esc(k)}"${ts.visible.includes(k) ? " checked" : ""}> ${esc(ts.headerText(k))}</label>`).join("");
}

// ---------- Column filters ----------

let filterKey = null; // column whose filter menu is open

function openFilter(key, button) {
    const ts = state.current;
    filterKey = key;
    const f = ts.filters.get(key) ?? { text: "", min: "", max: "", values: new Set() };
    const filledValues = ts.entries.flatMap((e) => filterValues(ts, e, key)).filter((v) => v !== "" && v !== "NaN"); // a broken points total is still a points column
    const numeric = filledValues.length > 0 && filledValues.every((v) => Number.isFinite(Number(v)));
    const label = button.firstChild.textContent;
    const pop = $("#filterPop");
    pop.innerHTML = `<div class="filterHead"><strong>${esc(label)}</strong><button type="button" data-clear>Clear</button></div>`
        + (numeric
            ? `<div class="range"><input type="number" step="any" data-f="min" placeholder="Min" aria-label="Minimum" value="${esc(f.min)}"><span class="muted">to</span><input type="number" step="any" data-f="max" placeholder="Max" aria-label="Maximum" value="${esc(f.max)}"></div>`
            : `<input type="text" data-f="text" placeholder="Contains…" aria-label="Contains" value="${esc(f.text)}" autocomplete="off" spellcheck="false">`)
        + `<div class="muted small">Tick values to show only those:</div><div id="filterValues"></div>`;
    renderFilterValues();
    pop.hidden = false;
    const at = button.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = `${at.bottom + 2}px`;
    pop.querySelector("input[data-f]").focus();
}

function closeFilter() {
    filterKey = null;
    $("#filterPop").hidden = true;
}

// The tick list: values among the entries the other filters leave, plus anything already ticked.
function renderFilterValues() {
    const ts = state.current;
    const f = ts.filters.get(filterKey);
    const text = (f?.text ?? "").trim().toLowerCase();
    const counts = new Map([...(f?.values ?? [])].map((v) => [v, 0]));
    for (const e of entriesMatching(ts, filterKey)) for (const v of filterValues(ts, e, filterKey)) counts.set(v, (counts.get(v) ?? 0) + 1);
    const values = [...counts.keys()].filter((v) => f?.values.has(v) || v.toLowerCase().includes(text))
        .sort((a, b) => (a === "") - (b === "") || a.localeCompare(b, undefined, { numeric: true }));
    // Categories go first, in their own order.
    const cats = filterKey === "TechSet" && ts.tab === "Techniques" ? CATEGORIES.filter((c) => values.includes(c)) : [];
    const listed = [...cats, ...values.filter((v) => !cats.includes(v))];
    $("#filterValues").innerHTML = listed.map((v, i) =>
        `${cats.length && i === cats.length ? `<div class="muted small split">TechSet</div>` : ""}<label title="${esc(v)}"><input type="checkbox" value="${esc(v)}"${f?.values.has(v) ? " checked" : ""}><span class="v${v === "" ? " muted" : ""}">${v === "" ? "(blank)" : esc(cellText(v))}</span><span class="muted">${counts.get(v)}</span></label>`).join("")
        || `<div class="muted">No values.</div>`;
}

function changeFilter(edit) {
    const ts = state.current;
    const f = ts.filters.get(filterKey) ?? { text: "", min: "", max: "", values: new Set() };
    edit(f);
    if (f.text.trim() || f.min !== "" || f.max !== "" || f.values.size) ts.filters.set(filterKey, f);
    else ts.filters.delete(filterKey);
    refilterTable();
}

// Redraws the table after a filter or the search changed. If that brought entries back, scrolls the
// selected one to a quarter of the way down (or as near as the ends of the list allow).
function refilterTable() {
    const shown = () => document.querySelectorAll("#grid tbody tr[data-id]").length;
    const before = shown();
    renderTable();
    const tr = $(`#grid tbody tr[data-id="${state.selectedId}"]`);
    if (!tr || shown() <= before) return;
    const wrap = $("#tableWrap");
    wrap.scrollTop += tr.getBoundingClientRect().top - wrap.getBoundingClientRect().top - wrap.clientHeight / 4;
}

// The open tab's filters and search text survive a page refresh. They're kept for this browser tab
// only, so two editor windows don't overwrite each other's.
function saveFilters() {
    const filters = [...state.current.filters].map(([key, f]) => [key, { ...f, values: [...f.values] }]);
    sessionStorage.setItem("wux-filters", JSON.stringify({ tab: state.current.tab, search: state.search, filters }));
}

function restoreFilters() {
    const ts = state.current;
    try {
        const saved = JSON.parse(sessionStorage.getItem("wux-filters"));
        if (saved?.tab !== ts.tab) return;
        state.search = saved.search;
        const known = [...(ts.group && !ts.group.leadKey ? [EFFECTS] : []), ...(ts.group ? [EFFECT_TYPES] : []), ...ts.columns]; // a column may have been removed since
        ts.filters = new Map(saved.filters.filter(([key]) => known.includes(key)).map(([key, f]) => [key, { ...f, values: new Set(f.values) }]));
    } catch { /* unreadable: start unfiltered */ }
}

// ---------- Actions ----------

async function openTab(tab) {
    if (!state.loaded.has(tab)) {
        try {
            if (tab === "Techniques") await loadCategories();
            state.loaded.set(tab, new TabState(await api("GET", `/api/tab/${tab}`)));
        } catch (err) {
            return toast(err.message, true);
        }
    }
    closeFilter();
    const before = state.current;
    state.current = state.loaded.get(tab);
    if (!before) restoreFilters(); // the page was just loaded
    else if (before.tab === tab) state.current.filters = before.filters; // reopened, e.g. by Revert
    else { state.current.filters.clear(); state.search = ""; } // other data: start unfiltered
    state.selectedId = null;
    $("#search").value = state.search;
    $("#colPicker").hidden = true;
    location.hash = tab;
    renderTable();
    renderForm();
    $("#tableWrap").scrollTop = 0;
}

function selectRow(id, scroll) {
    if (state.openEffect !== id) state.openEffect = null;
    state.selectedId = id;
    document.querySelectorAll("#grid tbody tr.selected").forEach((tr) => tr.classList.remove("selected"));
    const tr = $(`#grid tbody tr[data-id="${id}"]`);
    tr?.classList.add("selected");
    if (scroll) tr?.scrollIntoView({ block: "center" });
    renderForm();
    updateButtons();
}

// Inserts rows (a whole entry) after the selected entry, and selects the new entry's main row.
function insertAfterSelected(newRows, head = newRows[0], label = "add an entry") {
    const ts = state.current;
    const entry = selectedEntry();
    const at = entry ? ts.rows.indexOf(entry.rows[entry.rows.length - 1]) + 1 : ts.rows.length;
    ts.history.now.selectedId = entry?.head._id ?? null; // undo goes back to this selection
    ts.rows.splice(at, 0, ...newRows);
    ts.regroup();
    if (!filteredEntries().includes(ts.entryOf.get(head._id))) {
        if (ts.filters.size) toast("Filters cleared to show the new entry");
        state.search = ""; $("#search").value = "";
        ts.filters.clear();
    }
    renderTable();
    if (Object.keys(head).length <= 1) $("#showEmpty").checked = true; // a blank entry has nothing else to show; not remembered
    selectRow(head._id, true);
    record(ts, label);
    $("#fields textarea")?.focus();
}

function moveSelected(delta) {
    const ts = state.current;
    const entry = selectedEntry();
    if (!entry) return;
    const i = ts.entries.indexOf(entry);
    const j = i + delta;
    if (j < 0 || j >= ts.entries.length) return;
    const entries = ts.entries.slice();
    [entries[i], entries[j]] = [entries[j], entries[i]];
    ts.rows.splice(0, ts.rows.length, ...entries.flatMap((e) => e.rows));
    renderTable();
    selectRow(entry.head._id, true);
    record(ts, `move ${ts.label(entry.head)}`);
}

async function deleteSelected() {
    const ts = state.current;
    const entry = selectedEntry();
    if (!entry) return;
    const extra = entry.rows.length > 1 ? ` (${entry.rows.length} rows: the entry and its effects)` : "";
    if (!(await confirmDialog("Delete?", `${ts.label(entry.head)}${extra}\n\nThis only changes the editor until you save.`, "Delete"))) return;
    // Select a neighbour that's on screen, not one the search or a filter hides.
    const shown = filteredEntries();
    const i = shown.indexOf(entry);
    const gone = new Set(entry.rows);
    const name = ts.label(entry.head);
    ts.rows.splice(0, ts.rows.length, ...ts.rows.filter((r) => !gone.has(r)));
    const next = i < 0 ? null : shown[i + 1] ?? shown[i - 1];
    renderTable();
    state.selectedId = null;
    if (next) selectRow(next.head._id, true); else renderForm();
    record(ts, `delete ${name}`);
}

function duplicateSelected() {
    const ts = state.current;
    const entry = selectedEntry();
    if (!entry) return;
    const first = ts.columns[0];
    // Two entries with one name would be merged by the generator, so a grouped copy gets a new name.
    const name = ts.group && filled(entry.head[first]) ? `${entry.head[first]} (copy)` : undefined;
    const copies = entry.rows.map((r) => {
        const c = { ...structuredClone(r), _id: state.nextId++ };
        if (name !== undefined) c[first] = name;
        return c;
    });
    insertAfterSelected(copies, copies[entry.rows.indexOf(entry.head)], `duplicate ${ts.label(entry.head)}`);
}

// ---------- Undo / redo ----------

// Each tab keeps its own history of whole-tab snapshots. A snapshot holds a copy of every row, but
// rows that didn't change share the previous snapshot's copy, so a step costs only what it changed.
const MAX_UNDO = 200;
const TYPING_PAUSE = 1000; // typing in one field is one step until you pause this long

function sameRow(a, b) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

// pending: id of an edited entry whose new rating hasn't come back yet
function snapshot(ts, previous, pending = null) {
    const old = new Map(previous?.rows.map((r) => [r._id, r]));
    const rows = ts.rows.map((r) => { const o = old.get(r._id); return o && sameRow(o, r) ? o : { ...r }; });
    return { rows, pending, selectedId: state.selectedId, merges: ts.merges.length };
}

// Call after changing rows. Steps with the same `key` close together in time are joined into one.
function record(ts, label, { key = null, pending = null } = {}) {
    const h = ts.history;
    const now = snapshot(ts, h.now, pending);
    if (now.rows.length === h.now.rows.length && now.rows.every((r, i) => r === h.now.rows[i])) return;
    const time = Date.now();
    if (!(key !== null && key === h.key && time - h.at < TYPING_PAUSE)) {
        h.undo.push({ snap: h.now, label });
        if (h.undo.length > MAX_UNDO) h.undo.shift();
    }
    h.redo = [];
    Object.assign(h, { now, key, at: time });
}

// Folds a rating that just came back into the step that caused it.
function amendHistory(ts) {
    ts.history.now = { ...snapshot(ts, ts.history.now), selectedId: ts.history.now.selectedId };
}

function undoRedo(back) {
    const ts = state.current;
    if (!ts) return;
    const h = ts.history;
    const step = (back ? h.undo : h.redo).pop();
    if (!step) { toast(back ? "Nothing to undo" : "Nothing to redo"); return; }
    (back ? h.redo : h.undo).push({ snap: h.now, label: step.label });
    const from = h.now;
    const to = rebased(ts, step.snap);
    Object.assign(h, { now: to, key: null });
    restoreSnapshot(ts, from, to);
    toast(`${back ? "Undid" : "Redid"}: ${step.label}`);
}

function restoreSnapshot(ts, from, to) {
    // A rating still on its way belongs to the state we're leaving.
    clearTimeout(assessTimer);
    assessDue = null;
    assessSeq++;
    const field = document.activeElement?.closest("#fields [data-key]");
    const focus = field && { key: field.dataset.key, row: field.dataset.row };
    const scroll = $("#form").scrollTop;

    const live = new Map(ts.rows.map((r) => [r._id, r]));
    ts.rows.splice(0, ts.rows.length, ...to.rows.map((copy) => {
        const r = live.get(copy._id) ?? {};
        if (!sameRow(r, copy)) { for (const k of Object.keys(r)) delete r[k]; Object.assign(r, copy); }
        return r;
    }));
    ts.regroup();

    // Show what changed: stay on the selected entry if it's part of it, else go to the changed one.
    const old = new Map(from.rows.map((r) => [r._id, r]));
    const kept = new Set(to.rows.map((r) => r._id));
    const changed = new Set(to.rows.filter((r) => old.get(r._id) !== r).map((r) => ts.entryOf.get(r._id)));
    // A removed effect row has no entry any more; the entry it was part of is the one with its name.
    const first = ts.columns[0];
    const gone = new Set(from.rows.filter((r) => !kept.has(r._id) && filled(r[first])).map((r) => r[first]));
    if (ts.group && gone.size) for (const e of ts.entries) if (gone.has(e.head[first])) changed.add(e);
    const wasSelected = state.selectedId;
    const current = ts.entryOf.get(state.selectedId);
    const target = current && (changed.has(current) || changed.size !== 1) ? current
        : [...changed][0] ?? ts.entryOf.get(to.selectedId) ?? null;
    state.selectedId = target?.head._id ?? null;

    renderTable();
    if (target) selectRow(target.head._id, target.head._id !== wasSelected); else renderForm();
    if (target?.head._id === wasSelected) {
        $("#form").scrollTop = scroll;
        const el = focus && document.querySelector(`#fields [data-key="${CSS.escape(focus.key)}"][data-row="${focus.row}"]`);
        el?.focus({ preventScroll: true });
        if (el?.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length);
    }
    // This state was left before its rating came back, so work it out now.
    const waiting = to.pending !== null && ts.entryOf.get(to.pending)?.head;
    if (waiting) runAssess(waiting, true).then(() => { if (state.current === ts && selectedRow() !== waiting) renderForm(); });
}

// ---------- Effects (grouped tabs) ----------

function effectChanged(entry, label, focusRow) {
    const ts = state.current;
    ts.regroup();
    record(ts, `${label} ${ts.label(entry.head)}`, { pending: ts.assessed ? entry.head._id : null });
    refreshRow(entry.head);
    renderForm();
    updateButtons();
    if (focusRow) document.querySelector(`#fields .effect[data-row="${focusRow._id}"] [data-key]`)?.focus();
    if (ts.assessed) scheduleAssess(entry.head);
}

function addEffect(entry) {
    const ts = state.current;
    const first = ts.columns[0];
    if (!hasEffect(ts, entry.head) && !entry.effects.length) {
        // The first effect lives on the entry's own row: just open its (empty) card.
        state.openEffect = entry.head._id;
        renderForm();
        document.querySelector(`#fields .effect [data-key]`)?.focus();
        return;
    }
    if (!filled(entry.head[first])) { toast(`Give it a ${ts.headerText(first)} first`, true); return; }
    const row = { _id: state.nextId++, [first]: entry.head[first] };
    ts.rows.splice(ts.rows.indexOf(entry.rows[entry.rows.length - 1]) + 1, 0, row);
    effectChanged(entry, "add an effect to", row);
}

function moveEffectFields(from, to) {
    for (const key of [...state.current.group.effectKeys, ...state.current.group.perEffect]) {
        if (filled(from[key])) to[key] = from[key]; else delete to[key];
    }
}

function removeEffect(entry, k) {
    const ts = state.current;
    const list = [entry.head, ...entry.effects];
    if (k === 0) {
        // Effect 1 is on the entry's own row: pull effect 2 up into it (or just clear it).
        if (entry.effects.length) {
            moveEffectFields(entry.effects[0], entry.head);
            ts.rows.splice(ts.rows.indexOf(entry.effects[0]), 1);
        } else {
            moveEffectFields({}, entry.head);
            state.openEffect = null;
        }
    } else {
        ts.rows.splice(ts.rows.indexOf(list[k]), 1);
    }
    effectChanged(entry, "remove an effect from");
}

function moveEffect(entry, k, delta) {
    const list = [entry.head, ...entry.effects];
    const a = list[k], b = list[k + delta];
    if (!a || !b) return;
    const tmp = {};
    moveEffectFields(a, tmp);
    moveEffectFields(b, a);
    moveEffectFields(tmp, b);
    effectChanged(entry, "move an effect of", b);
}

function describeChanges(ts) {
    const lines = [];
    const byId = new Map(ts.rows.map((r) => [r._id, r]));
    const show = (v) => (v === undefined ? "(empty)" : JSON.stringify(v));
    for (const row of ts.rows) {
        const status = ts.rowStatus(row);
        if (status === "added") lines.push(`+ Added: ${ts.label(row)}`);
        if (status === "changed") {
            const before = JSON.parse(ts.original.get(row._id));
            const after = JSON.parse(rowJson(row, ts.columns));
            const diffs = ts.columns.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
                .map((k) => `    ${ts.headerText(k)}: ${show(before[k])} → ${show(after[k])}`);
            lines.push(`~ Changed: ${ts.label(row)}`, ...diffs);
        }
    }
    for (const id of ts.originalOrder) {
        if (!byId.has(id)) {
            const before = JSON.parse(ts.original.get(id));
            const name = before[ts.columns[0]];
            const what = ts.group && !(ts.group.actionKey in before) ? (ts.group.effectKeys.some((k) => k in before) ? " — an effect" : " (title row)") : "";
            lines.push(`- Deleted: ${name !== undefined ? name + what : "(row with no " + ts.columns[0] + ")"}`);
        }
    }
    const kept = ts.rows.filter((r) => ts.original.has(r._id)).map((r) => r._id);
    const keptOriginal = ts.originalOrder.filter((id) => byId.has(id));
    if (kept.some((id, i) => id !== keptOriginal[i])) lines.push("↕ Row order changed");
    return lines;
}

// ---------- Tier order ----------

// The group a technique is listed under: its style, or its job (TechSet). Perks aren't sorted,
// because their list pairs each perk with the one that builds on it.
function tierGroup(entry) {
    const { TechSet, Group, Tier } = entry.head;
    if (!filled(Tier) || !Number.isFinite(Number(Tier)) || !filled(TechSet) || TechSet === "Perk") return null;
    if (TechSet !== "Style") return TechSet;
    return String(Group ?? "").split(";").map((s) => s.trim()).find((s) => s.startsWith("Style_")) ?? null;
}

// Works out the order that puts every group with an added or changed technique in tier order.
// Techniques of the same tier keep their order, and as few as possible move.
// Returns { entries, lines } (lines describe it for the save dialog), or null if nothing is out of order.
function tierOrder(ts) {
    if (ts.tab !== "Techniques") return null;
    const groups = new Map();
    for (const e of ts.entries) {
        const g = tierGroup(e);
        if (g === null) continue;
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(e);
    }
    const entries = ts.entries.slice();
    const lines = [];
    for (const [name, list] of groups) {
        if (!list.some((e) => ts.entryStatus(e) !== "")) continue;
        const sorted = list.slice().sort((a, b) => Number(a.head.Tier) - Number(b.head.Tier));
        if (sorted.every((e, i) => e === list[i])) continue;
        const stay = longestInOrder(list, sorted);
        sorted.forEach((e, i) => {
            if (stay.has(e)) return;
            entries.splice(entries.indexOf(e), 1);
            // Everything before it in `sorted` is already in place, so it goes right after the previous one.
            const at = i ? entries.indexOf(sorted[i - 1]) + 1 : entries.indexOf(sorted.find((x) => stay.has(x)));
            entries.splice(at, 0, e);
        });
        lines.push(`↕ ${name.replace(/^Style_/, "")} will be put in tier order:`, ...sorted.map((e) => `    ${e.head.Tier}  ${ts.label(e.head)}`));
    }
    return lines.length ? { entries, lines } : null;
}

// The largest set of entries in `list` that are already in the same order as in `sorted`.
function longestInOrder(list, sorted) {
    const rank = list.map((e) => sorted.indexOf(e));
    const best = rank.map(() => 1), prev = rank.map(() => -1);
    let end = 0;
    for (let i = 0; i < rank.length; i++) {
        for (let j = 0; j < i; j++) if (rank[j] < rank[i] && best[j] + 1 > best[i]) { best[i] = best[j] + 1; prev[i] = j; }
        if (best[i] > best[end]) end = i;
    }
    const stay = new Set();
    for (let i = end; i !== -1; i = prev[i]) stay.add(list[i]);
    return stay;
}

// ---------- Merging with a file that changed on disk ----------

// Three-way merge, used when data/<tab>.json changed since this page read it. `base` is the file as
// the page last knew it, `mine` the rows in the editor, `theirs` the file now. A change made on one
// side only is kept. A conflict is the same thing changed on both sides to different values.
// Rows carry _ids, and the file doesn't, so adoptIds first gives the file's rows the ids they had.

const same = (a, b) => (a ?? "") === (b ?? "");

// The tab as it would be with other rows: same methods, its own rows and entries.
function viewOf(ts, rows) {
    const view = Object.create(ts);
    view.rows = rows;
    view.regroup();
    return view;
}
function computedKeys(ts) { return ts.assessed ? COMPUTED : []; }
// What was typed into an entry, leaving out what the assessment fills in.
function entryContent(ts, entry, skipName = false) {
    const skip = [...computedKeys(ts), ...(skipName ? [ts.columns[0]] : [])];
    const keys = ts.columns.filter((k) => !skip.includes(k));
    return JSON.stringify(entry.rows.map((r) => rowJson(r, keys)));
}
function entryJson(ts, entry) { return JSON.stringify(entry.rows.map((r) => rowJson(r, ts.columns))); }

// Finds which entry of the file is which entry of `base` (or one just added here under the same
// name), and returns the file's rows with those ids. Anything else gets new ids.
function adoptIds(ts, baseRows, mineRows, fileRows) {
    const first = ts.columns[0];
    const theirs = viewOf(ts, fileRows.map((r) => ({ _id: null, ...r })));
    const base = viewOf(ts, baseRows);
    const name = (e) => String(e.head[first] ?? "");
    const pairs = new Map(); // file entry -> known entry
    let left = base.entries, open = theirs.entries;
    const pair = (t, b) => pairs.set(t, b);
    const settle = () => {
        const used = new Set(pairs.values());
        left = left.filter((b) => !used.has(b));
        open = open.filter((t) => !pairs.has(t));
    };
    const byKey = (key) => {
        const pool = new Map();
        for (const b of left) { const k = key(b); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(b); }
        for (const t of open) { const b = pool.get(key(t))?.shift(); if (b) pair(t, b); }
        settle();
    };
    // 1. Unchanged entries. 2. Names used once on both sides.
    byKey((e) => entryContent(ts, e));
    const count = (list) => { const n = new Map(); for (const e of list) n.set(name(e), (n.get(name(e)) ?? 0) + 1); return n; };
    const inBase = count(left), inFile = count(open);
    for (const t of open) {
        const n = name(t);
        if (n !== "" && inBase.get(n) === 1 && inFile.get(n) === 1) pair(t, left.find((b) => name(b) === n));
    }
    settle();
    // 3. The rest (repeated, blank or changed names): the most alike, if they're alike enough.
    const keys = ts.columns.filter((k) => k !== first && !computedKeys(ts).includes(k));
    const candidates = [];
    for (const t of open) for (const b of left) {
        let total = 0, equal = 0;
        for (const k of keys) {
            if (!filled(t.head[k]) && !filled(b.head[k])) continue;
            total++;
            if (same(t.head[k], b.head[k])) equal++;
        }
        const named = name(t) !== "" && name(t) === name(b);
        if (named ? equal * 2 >= total : equal >= 3 && equal >= total * 0.7) candidates.push({ t, b, score: equal / (total || 1) + (named ? 1 : 0) });
    }
    candidates.sort((x, y) => y.score - x.score);
    const taken = new Set();
    for (const { t, b } of candidates) if (!pairs.has(t) && !taken.has(b)) { pair(t, b); taken.add(b); }
    settle();
    // 4. Added both here and in the file.
    const known = new Set(baseRows.map((r) => r._id));
    left = viewOf(ts, mineRows).entries.filter((e) => !known.has(e.head._id));
    byKey((e) => entryContent(ts, e));
    byKey((e) => name(e) || Symbol());

    for (const t of theirs.entries) {
        const b = pairs.get(t);
        if (t.title) t.title._id = b?.title?._id ?? state.nextId++;
        t.head._id = b?.head._id ?? state.nextId++;
        t.effects.forEach((r, i) => { r._id = b?.effects[i]?._id ?? state.nextId++; });
    }
    return theirs.rows;
}

// Merges the three. `choice` ("mine" or "theirs") settles the conflicts, which are also listed.
// Returns { rows, conflicts: [text], recalc: Map(entry id -> true if both sides edited it) }.
function mergeRows(ts, baseRows, mineRows, theirRows, choice) {
    const first = ts.columns[0];
    const [base, mine, theirs] = [baseRows, mineRows, theirRows].map((rows) => viewOf(ts, rows));
    const [B, M, T] = [base, mine, theirs].map((v) => new Map(v.entries.map((e) => [e.head._id, e])));
    const useMine = choice === "mine";
    const computed = computedKeys(ts);
    const conflicts = [];
    const recalc = new Map();
    const merged = new Map(); // entry id -> its rows
    const nameOf = (e) => (filled(e.head[first]) ? String(e.head[first]) : `(row with no ${ts.headerText(first)})`);
    const show = (v) => (filled(v) ? JSON.stringify(v) : "(empty)");

    for (const id of new Set([...T.keys(), ...M.keys(), ...B.keys()])) {
        const b = B.get(id), m = M.get(id), t = T.get(id);
        const keep = (e) => { if (e) merged.set(id, e.rows); };
        if (!m && !t) continue;
        if (m && t && entryJson(ts, m) === entryJson(ts, t)) { keep(t); continue; }
        if (!b) {
            if (!m || !t) { keep(m ?? t); continue; }
            if (entryContent(ts, m) === entryContent(ts, t)) { keep(t); recalc.set(id, false); continue; }
            conflicts.push(`${nameOf(m)}\n    Added both here and in the file, with different contents`);
            keep(useMine ? m : t);
            continue;
        }
        if (!m || !t) { // deleted on one side
            const other = m ?? t;
            if (entryContent(ts, other) === entryContent(ts, b)) continue;
            conflicts.push(`${nameOf(b)}\n    ${m ? "You changed it, but it was deleted from the file" : "You deleted it, but it was changed in the file"}`);
            keep(useMine ? m : t);
            continue;
        }
        const jb = entryJson(ts, b);
        if (entryJson(ts, m) === jb) { keep(t); continue; }
        if (entryJson(ts, t) === jb) { keep(m); continue; }
        merged.set(id, mergeEntry(b, m, t));
        recalc.set(id, entryContent(ts, m) !== entryContent(ts, b) && entryContent(ts, t) !== entryContent(ts, b));
    }

    // Both sides changed this entry: go field by field.
    function mergeEntry(b, m, t) {
        const found = [];
        const mergeFields = (rb, rm, rt, keys, where) => {
            const out = {};
            for (const k of keys) {
                let v;
                if (same(rm[k], rt[k]) || same(rm[k], rb[k])) v = rt[k];
                else if (same(rt[k], rb[k])) v = rm[k];
                else if (computed.includes(k)) v = k === "Version" ? laterVersion(rm[k], rt[k]) : rm[k]; // worked out again afterwards
                else {
                    found.push(`    ${where}${ts.headerText(k)}: was ${show(rb[k])}, yours ${show(rm[k])}, in the file ${show(rt[k])}`);
                    v = useMine ? rm[k] : rt[k];
                }
                if (filled(v)) out[k] = v;
            }
            return out;
        };
        const g = ts.group;
        const headKeys = g ? ts.columns.filter((k) => !g.effectKeys.includes(k) && !g.perEffect.includes(k)) : ts.columns;
        const head = { _id: t.head._id, ...mergeFields(b.head, m.head, t.head, headKeys, "") };
        let effects = [];
        if (g) {
            // An effect is known only by its place in the list. So fields are merged effect by effect
            // while both lists still line up, and otherwise one side's whole list has to be picked.
            const slotKeys = [...g.effectKeys, ...g.perEffect];
            const rowKeys = ts.columns.filter((k) => k !== first);
            const list = (e) => [e.head, ...e.effects];
            const text = (e) => list(e).map((r, i) => rowJson(r, (i ? rowKeys : slotKeys).filter((k) => !computed.includes(k))));
            const [xb, xm, xt] = [b, m, t].map(text);
            const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
            const rearranged = (x) => x.length < xb.length || xb.some((s, i) => s !== "{}" && x[i] !== s && x.includes(s));
            const changedM = !eq(xm, xb), changedT = !eq(xt, xb);
            let from = null;
            if (eq(xm, xt) || !changedM) from = t;
            else if (!changedT) from = m;
            else if (rearranged(xm) || rearranged(xt) || (xm.length > xb.length && xt.length > xb.length)) {
                found.push(`    Effects: added, removed or moved on one side and changed on the other (yours has ${xm.length}, the file has ${xt.length})`);
                from = useMine ? m : t;
            }
            if (from) {
                for (const k of slotKeys) if (filled(from.head[k])) head[k] = from.head[k];
                effects = from.effects.map((r) => ({ ...r }));
            } else {
                Object.assign(head, mergeFields(b.head, m.head, t.head, slotKeys, "Effect 1, "));
                const longer = xm.length > xt.length ? m : t;
                effects = longer.effects.map((r, i) => (b.effects[i]
                    ? { _id: t.effects[i]._id, ...mergeFields(b.effects[i], m.effects[i], t.effects[i], rowKeys, `Effect ${i + 2}, `) }
                    : { ...r }));
            }
            for (const r of effects) if (filled(head[first])) r[first] = head[first]; else delete r[first];
        }
        if (found.length) conflicts.push(`${nameOf(m)}\n${found.join("\n")}`);
        const title = t.title && m.title ? { _id: t.title._id, [first]: head[first] } : null;
        return [title, head, ...effects].filter(Boolean);
    }

    // The generator joins entries that share a name, so a merge mustn't create a second one.
    if (ts.group) {
        const headOf = (rows, id) => rows.find((r) => r._id === id);
        const names = new Map();
        for (const [id, rows] of merged) {
            const n = headOf(rows, id)[first];
            if (filled(n)) names.set(n, [...(names.get(n) ?? []), id]);
        }
        for (const [n, ids] of names) {
            const had = (v) => v.entries.filter((e) => e.head[first] === n).length;
            if (ids.length <= Math.max(1, had(mine), had(theirs))) continue;
            conflicts.push(`${n}\n    Two different entries now have this name: one here, one in the file`);
            for (const id of ids) {
                const side = (useMine ? M : T).get(id);
                recalc.delete(id);
                if (side) merged.set(id, side.rows); else merged.delete(id);
            }
        }
    }

    const order = mergeOrder(...[base, mine, theirs].map((v) => v.entries.map((e) => e.head._id)), merged, useMine,
        (id) => conflicts.push(`${nameOf(M.get(id))}\n    Moved to different places here and in the file`));
    const rows = order.flatMap((id) => merged.get(id)).map((r) => ({ ...r }));
    if (new Set(rows.map((r) => r._id)).size !== rows.length) throw new Error("The file changed in a way that can't be merged safely. Nothing was saved.");
    return { rows, conflicts, recalc };
}

function laterVersion(a, b) {
    const parts = (v) => String(v ?? "").split(".").map(Number);
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) ? a : b;
    return a;
}

// The file's order, with the entries you moved or added put back after the one they follow here.
function mergeOrder(base, mine, theirs, present, useMine, conflict) {
    const inM = new Set(mine), inT = new Set(theirs);
    const common = base.filter((id) => inM.has(id) && inT.has(id) && present.has(id));
    const shared = new Set(common);
    const m = mine.filter((id) => shared.has(id)), t = theirs.filter((id) => shared.has(id));
    const equal = (a, b) => a.every((id, i) => id === b[i]);
    const moved = (list) => {
        if (equal(list, common)) return new Set();
        const stay = longestInOrder(list, common);
        return new Set(list.filter((id) => !stay.has(id)));
    };
    const mineMoved = equal(m, t) ? new Set() : moved(m);
    if (mineMoved.size) {
        const theirMoved = moved(t);
        for (const id of [...mineMoved]) {
            if (!theirMoved.has(id) || m[m.indexOf(id) - 1] === t[t.indexOf(id) - 1]) continue;
            conflict(id);
            if (!useMine) mineMoved.delete(id);
        }
    }
    const out = theirs.filter((id) => present.has(id) && !mineMoved.has(id));
    const placed = new Set(out);
    let previous = null;
    for (const id of mine) {
        if (!present.has(id)) continue;
        if (!placed.has(id)) { out.splice(previous === null ? 0 : out.indexOf(previous) + 1, 0, id); placed.add(id); }
        previous = id;
    }
    for (const id of present.keys()) if (!placed.has(id)) out.push(id);
    return out;
}

// Merges the tab with the file's current contents, asking about conflicts. The tab itself isn't
// touched: this returns a copy to save and then apply, or null if you chose to hold off.
async function mergeWithFile(ts, fresh) {
    const missing = ts.columns.filter((c) => !fresh.columns.includes(c));
    if (missing.length) throw new Error(`data/${ts.tab}.json no longer has the column${missing.length > 1 ? "s" : ""} ${missing.join(", ")}, so your edits can't be merged into it. Nothing was saved.`);
    const next = Object.create(ts);
    next.columns = fresh.columns;
    next.headers = fresh.headers ?? {};
    next.hash = fresh.hash;
    const base = ts.originalOrder.map((id) => ({ _id: id, ...JSON.parse(ts.original.get(id)) }));
    const mine = ts.rows.map((r) => ({ ...r }));
    const theirs = adoptIds(next, base, mine, fresh.rows);
    let choice = "mine";
    let result = mergeRows(next, base, mine, theirs, choice);
    if (result.conflicts.length) {
        const n = result.conflicts.length;
        const answer = await confirmDialog(`${n} conflict${n === 1 ? "" : "s"} in data/${ts.tab}.json`,
            `The file changed since you opened it, and ${n === 1 ? "this was" : "these were"} changed both here and there. Everything else can be merged.\n\n`
            + capLines(result.conflicts.join("\n\n").split("\n"), 80).join("\n"),
            "Keep mine", { cancel: "Hold off", alt: "Use the file's" });
        if (!answer) return null;
        if (answer === "alt") result = mergeRows(next, base, mine, theirs, choice = "theirs");
    }
    next.rows = result.rows;
    next.regroup();
    next.setBaseline(theirs);
    await rateMerged(next, result.recalc);
    const file = viewOf(next, theirs);
    file.original = ts.original;
    file.originalOrder = ts.originalOrder;
    next.fileChanges = describeChanges(file);
    next.merge = { base, theirs, choice };
    return next;
}

// Works out the ratings of entries that now hold both sides' changes.
async function rateMerged(next, recalc) {
    if (!next.assessed) return;
    const at = new Map(next.rows.map((r, i) => [r._id, i]));
    const ids = [...recalc.keys()].filter((id) => at.has(id));
    const apply = (changes) => {
        for (const c of changes) {
            const r = next.rows[c.index];
            if (!r) continue;
            if (c.value === "" || c.value === undefined) delete r[c.key]; else r[c.key] = c.value;
        }
    };
    const rated = ids.filter((id) => !recalc.get(id)).map((id) => at.get(id));
    if (rated.length) {
        const { results } = await api("POST", "/api/assess-all", { tab: next.tab, rows: next.plainRows(), indexes: rated });
        for (const res of results) apply(res.changes);
    }
    for (const id of ids.filter((id) => recalc.get(id))) {
        const index = at.get(id), offset = Math.max(0, index - WINDOW);
        const rows = next.rows.slice(offset, index + WINDOW + 1).map((r) => JSON.parse(rowJson(r, next.columns)));
        apply((await api("POST", "/api/assess", { tab: next.tab, rows, offset, index })).changes);
    }
}

// Puts a merged copy into the tab. Undo still steps back through your own edits: older steps get
// the same merge when you reach them (see rebased), so undoing never drops the file's changes.
function applyMerge(ts, next) {
    const live = new Map(ts.rows.map((r) => [r._id, r]));
    ts.rows.splice(0, ts.rows.length, ...next.rows.map((copy) => {
        const r = live.get(copy._id) ?? {};
        for (const k of Object.keys(r)) delete r[k];
        return Object.assign(r, copy);
    }));
    ts.columns = next.columns;
    ts.headers = next.headers;
    ts.hash = next.hash;
    ts.regroup();
    ts.setBaseline(next.merge.theirs);
    ts.colTypes = inferTypes(ts.columns, ts.rows);
    ts.suggestions = buildSuggestions(ts.columns, ts.rows, ts.assessed);
    ts.merges.push(next.merge);
    Object.assign(ts.history, { now: snapshot(ts, ts.history.now), key: null });
    if (state.current === ts && !ts.entryOf.has(state.selectedId)) state.selectedId = null;
}

// An undo step from before a merge, with that merge applied to it.
function rebased(ts, snap) {
    if (snap.merges === ts.merges.length) return snap;
    let rows = snap.rows;
    for (const { base, theirs, choice } of ts.merges.slice(snap.merges)) rows = mergeRows(ts, base, rows, theirs, choice).rows;
    const now = new Map(ts.history.now.rows.map((r) => [r._id, r]));
    rows = rows.map((r) => { const o = now.get(r._id); return o && sameRow(o, r) ? o : r; });
    return { ...snap, rows, merges: ts.merges.length };
}

function capLines(lines, max) {
    return lines.length > max ? [...lines.slice(0, max), `…and ${lines.length - max} more lines`] : lines;
}

// ---------- Saving ----------

let saving = false;
async function saveCurrent() {
    const ts = state.current;
    if (saving) return false;
    if (!ts.isDirty()) { toast("Nothing to save"); return false; }
    saving = true;
    try {
        let done;
        do done = await trySave(ts); while (done === "again");
        return done;
    } catch (err) {
        if (state.current === ts) { renderTable(); renderForm(); }
        await confirmDialog("Couldn't save", err.message, "OK", { alertOnly: true });
        return false;
    } finally {
        saving = false;
    }
}

// Returns true (saved), false (you cancelled) or "again" (something changed while the dialog was up).
async function trySave(ts) {
    await settleAssess();
    if (state.current !== ts) return false;
    const stamp = () => JSON.stringify(ts.plainRows());
    const before = stamp();
    const fresh = await api("GET", `/api/tab/${ts.tab}`);
    const next = fresh.hash === ts.hash ? ts : await mergeWithFile(ts, fresh);
    if (!next) { toast("Not saved. Your edits are still here.", false, 4000); return false; }
    const merging = next !== ts;

    const finish = (message) => { renderTable(); renderForm(); toast(message, false, merging ? 4000 : undefined); return true; };
    if (merging && !next.isDirty()) {
        if (stamp() !== before) return "again";
        applyMerge(ts, next);
        return finish(next.merge.choice === "theirs"
            ? `Loaded the file's version of data/${ts.tab}.json. Nothing left to save.`
            : `Your changes were already in data/${ts.tab}.json. Loaded its latest version.`);
    }

    const order = tierOrder(next);
    const mineLines = capLines([...(order?.lines ?? []), ...describeChanges(next)], 80);
    const text = merging
        ? ["The file changed since you opened it. Your changes will be merged into it.", "", "YOUR CHANGES", ...mineLines,
            "", "ALREADY IN THE FILE (kept)", ...capLines(next.fileChanges, 60)]
        : mineLines;
    if (!(await confirmDialog(`${merging ? "Merge and save" : "Save"} data/${ts.tab}.json?`, text.join("\n"), merging ? "Merge and save" : "Save"))) return false;
    if (merging) {
        if (stamp() !== before) return "again";
        applyMerge(ts, next);
    }
    if (order) {
        const at = new Map(ts.entries.map((e) => [e.head._id, e]));
        ts.rows.splice(0, ts.rows.length, ...order.entries.flatMap((e) => at.get(e.head._id).rows));
        ts.regroup();
        record(ts, "put in tier order");
    }
    try {
        const res = await api("PUT", `/api/tab/${ts.tab}`, { rows: ts.plainRows(), hash: ts.hash });
        ts.hash = res.hash;
    } catch (err) {
        if (err.status === 409) return "again"; // changed again in the meantime: merge that too
        throw err;
    }
    ts.resetBaseline();
    return finish(`Saved data/${ts.tab}.json${merging ? ", merged with the file's changes" : ""}${order ? ", in tier order" : ""}`);
}

async function rebuild() {
    const dirtyTabs = [...state.loaded.values()].filter((t) => t.isDirty()).map((t) => t.tab);
    if (dirtyTabs.length && !(await confirmDialog("Unsaved changes",
        `These tabs have unsaved edits that won't be in the build:\n${dirtyTabs.join(", ")}\n\nRebuild anyway?`, "Rebuild"))) return;
    $("#buildBtn").disabled = true;
    $("#buildBtn").textContent = "Building…";
    try {
        const res = await api("POST", "/api/build");
        // A failure keeps the dialog so the error can be read; success is just a message.
        if (res.ok) toast(rebuildSummary(res.output), false, 4000);
        else await confirmDialog("Rebuild failed", res.output, "OK", { alertOnly: true });
        // A build can write bumped Versions back into data files; reload any clean tabs so the editor shows them.
        for (const [tab, ts] of state.loaded) {
            if (ts.isDirty()) continue;
            const fresh = await api("GET", `/api/tab/${tab}`);
            if (fresh.hash !== ts.hash) {
                const reloaded = new TabState(fresh);
                reloaded.filters = ts.filters;
                state.loaded.set(tab, reloaded);
                if (state.current?.tab === tab) { state.current = state.loaded.get(tab); state.selectedId = null; renderTable(); renderForm(); }
            }
        }
    } catch (err) {
        await confirmDialog("Rebuild failed", err.message, "OK", { alertOnly: true });
    } finally {
        $("#buildBtn").disabled = false;
        $("#buildBtn").textContent = "Rebuild sheet";
    }
}

// One line for the success message, from the build's output.
function rebuildSummary(output) {
    const wrote = (output.match(/^\s*wrote\b/gm) ?? []).length;
    const bumped = output.match(/Bumped (\d+) version/);
    const parts = [wrote ? `Sheet rebuilt: ${wrote} file${wrote === 1 ? "" : "s"} updated` : "Sheet rebuilt: no changes"];
    if (bumped) parts.push(`${bumped[1]} version${bumped[1] === "1" ? "" : "s"} bumped`);
    return parts.join(", ");
}

async function revertCurrent() {
    const ts = state.current;
    if (!(await confirmDialog("Revert?", `Throw away all unsaved changes in ${ts.tab}?`, "Revert"))) return;
    state.loaded.delete(ts.tab);
    await openTab(ts.tab);
}

// ---------- Live assessment ----------

let assessTimer;
let assessSeq = 0;
let assessDue = null;     // edited entry whose rating is about to be worked out
let assessRunning = null; // promise of the one being worked out
function scheduleAssess(row) {
    clearTimeout(assessTimer);
    $("#ratingValue").textContent = "Assessing…";
    assessDue = row;
    assessTimer = setTimeout(settleAssess, 300);
}
// Finishes the rating of the latest edit now, so a save includes it.
function settleAssess() {
    if (assessDue) {
        clearTimeout(assessTimer);
        assessRunning = runAssess(assessDue, true);
        assessDue = null;
    }
    return assessRunning;
}

function withoutComputed(row) {
    if (!row) return "{}";
    const o = typeof row === "string" ? JSON.parse(row) : row;
    const out = {};
    for (const [k, v] of Object.entries(o)) if (k !== "_id" && !COMPUTED.includes(k) && v !== "" && v !== undefined) out[k] = v;
    return JSON.stringify(out);
}

// Runs the spreadsheet's assessment for the entry around `row`.
// apply = true after an edit: writes Assessment / Pts / Generated Groups and bumps Version, like
// the spreadsheet's onEdit did. If the entry ends up exactly as it was saved (you undid your edit),
// those columns go back to their saved values too, so nothing is bumped for no reason.
// apply = false when you just select a row: only shows the rating.
async function runAssess(row, apply) {
    const ts = state.current;
    const index = ts.rows.indexOf(row);
    if (index < 0) return;
    const offset = Math.max(0, index - WINDOW);
    const windowRows = ts.rows.slice(offset, index + WINDOW + 1);
    const seq = ++assessSeq;
    let res;
    try {
        res = await api("POST", "/api/assess", { tab: ts.tab, rows: windowRows.map((r) => JSON.parse(rowJson(r, ts.columns))), offset, index });
    } catch (err) {
        showRating({ error: err.message });
        return;
    }
    if (seq !== assessSeq || state.current !== ts) return; // a newer edit or another tab took over

    const touched = new Set();
    if (apply) {
        for (const c of res.changes) {
            const r = ts.rows[c.index];
            if (!r) continue;
            if (c.value === "" || c.value === undefined) delete r[c.key]; else r[c.key] = c.value;
            touched.add(r);
        }
        const entry = ts.entryOf.get(row._id);
        const entryUnchanged = (!entry || ts.originalEntryIds.get(entry.head._id) === entryIds(entry))
            && [...touched, ...(entry?.rows ?? [row])].every((r) => ts.original.has(r._id) && withoutComputed(r) === withoutComputed(ts.original.get(r._id)));
        if (entryUnchanged) {
            for (const r of touched) {
                const before = JSON.parse(ts.original.get(r._id));
                for (const k of COMPUTED) { if (k in before) r[k] = before[k]; else delete r[k]; }
            }
            res.version = null;
        }
        amendHistory(ts);
        for (const r of touched) refreshRow(r);
        refreshComputedFields();
        updateButtons();
    }
    const head = res.version ? ts.rows[res.version.index] : null;
    const assessmentRow = res.changes.find((c) => c.key === "Assessment");
    showRating({
        assessment: apply || !assessmentRow ? findAssessment(ts, row) : assessmentRow.value,
        stored: !apply && assessmentRow ? findAssessment(ts, row) : null,
        note: res.note,
        version: apply && res.version && head && ts.original.has(head._id) ? res.version : null,
    });
}

// Re-runs the assessment for every entry in the tab, including ones a filter hides. The results
// are ordinary unsaved changes: Save lists them, Revert drops them.
async function recalcAll() {
    const ts = state.current;
    const btn = $("#recalcBtn");
    btn.disabled = true;
    btn.textContent = "Recalculating…";
    ts.regroup();
    const rows = ts.rows.slice();
    const sent = rows.map(withoutComputed);
    const at = new Map(rows.map((r, i) => [r, i]));
    try {
        const { results } = await api("POST", "/api/assess-all", { tab: ts.tab, rows: ts.plainRows(), indexes: ts.entries.map((e) => at.get(e.head)) });
        const failed = [];
        let updated = 0, bumped = 0;
        for (const res of results) {
            if (res.error) { failed.push(`${ts.label(rows[res.index])}: ${res.error}`); continue; }
            // Edited while this was running: that edit's own assessment is the right one.
            if (res.changes.some((c) => withoutComputed(rows[c.index]) !== sent[c.index])) continue;
            for (const c of res.changes) {
                const r = rows[c.index];
                if (c.value === "" || c.value === undefined) delete r[c.key]; else r[c.key] = c.value;
            }
            updated++;
            if (res.version) bumped++;
        }
        record(ts, "recalculate all");
        if (state.current === ts) { renderTable(); renderForm(); } else renderTabList();
        const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
        toast(updated
            ? `${ts.tab}: ${plural(updated, "entry", "entries")} updated${bumped ? `, ${plural(bumped, "version", "versions")} bumped` : ""}. Not saved yet.`
            : `${ts.tab}: everything was already up to date`, false, 4000);
        if (failed.length) await confirmDialog("Some entries couldn't be assessed", failed.join("\n"), "OK", { alertOnly: true });
    } catch (err) {
        toast(`Couldn't recalculate: ${err.message}`, true, 5000);
    } finally {
        btn.disabled = false;
        btn.textContent = "Recalculate all";
    }
}

// The Assessment value sits on the entry's first row; walk up to it.
function findAssessment(ts, row) {
    let i = ts.rows.indexOf(row);
    const name = row[ts.columns[0]];
    while (i > 0 && ts.rows[i - 1][ts.columns[0]] === name && !ts.rows[i].Assessment) i--;
    return ts.rows[i]?.Assessment ?? "";
}

function refreshComputedFields() {
    const ts = state.current;
    for (const el of document.querySelectorAll("#fields [data-key][data-row]")) {
        const key = el.dataset.key;
        if (!COMPUTED.includes(key)) continue;
        const row = rowById(el.dataset.row);
        if (!row) continue;
        el.textContent = computedText(key, row[key]);
        if (key === "Assessment") el.className = `readonly ${ratingClass(row[key])}`;
        el.closest(".field").classList.toggle("changed", JSON.stringify(originalOf(ts, row)[key]) !== JSON.stringify(row[key]));
    }
}

function showRating({ assessment, stored, note, version, error }) {
    const box = $("#rating");
    box.hidden = false;
    box.className = "";
    if (error) {
        $("#ratingValue").textContent = "Couldn't assess";
        $("#ratingExtra").textContent = error;
        $("#ratingNote").textContent = "";
        box.classList.add("bad");
        return;
    }
    if (!assessment && !note && !version) { box.hidden = true; return; } // section headings and other unrated rows
    const text = assessment || "(no rating)";
    $("#ratingValue").textContent = text;
    const band = ratingClass(text);
    if (band) box.classList.add(band);
    const extra = String(note || "").split("\n").filter((line) => /^(Over the damage cap|Favor limit):/.test(line));
    if (text === "???") extra.push("\"???\" means this entry's points add up to exactly 0, so the rating code can't place it.");
    if (stored && stored !== assessment) extra.push(`Stored rating was "${stored}"; it updates when you next edit this entry.`);
    if (version) extra.push(`Version will go ${version.from ?? "(new)"} → ${version.to} when you save.`);
    $("#ratingExtra").textContent = extra.join(" ");
    $("#ratingNote").textContent = note || "";
    $("#ratingNoteBox").hidden = !note;
}

// ---------- Dialog + toast ----------

// Resolves to true (OK), "alt" (the optional third button) or false.
function confirmDialog(title, text, okText = "OK", { alertOnly = false, cancel = "Cancel", alt = null } = {}) {
    const dlg = $("#dialog");
    $("#dialogTitle").textContent = title;
    $("#dialogText").textContent = text;
    $("#dialogOk").textContent = okText;
    $("#dialogCancel").hidden = alertOnly;
    $("#dialogCancel").textContent = cancel;
    $("#dialogAlt").hidden = !alt;
    $("#dialogAlt").textContent = alt ?? "";
    dlg.returnValue = "";
    dlg.showModal();
    return new Promise((resolve) => dlg.addEventListener("close", () => resolve(dlg.returnValue === "alt" ? "alt" : dlg.returnValue === "ok"), { once: true }));
}

let toastTimer;
function toast(msg, error = false, ms = 2600) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = `show${error ? " error" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ""), ms);
}

// ---------- Events ----------

$("#tabList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-tab]");
    if (btn) openTab(btn.dataset.tab);
});

$("#grid tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (tr) selectRow(Number(tr.dataset.id));
});

for (const el of [$("#grid thead"), $("#effectsBtn")]) el.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-filter]");
    if (!btn) return;
    if (filterKey === btn.dataset.filter) closeFilter(); else openFilter(btn.dataset.filter, btn);
});
let filterTimer;
$("#filterPop").addEventListener("input", (e) => {
    const field = e.target.dataset.f;
    if (!field) return;
    const key = filterKey;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => {
        if (filterKey !== key) return;
        changeFilter((f) => { f[field] = e.target.value; });
        if (field === "text") renderFilterValues();
    }, 120);
});
$("#filterPop").addEventListener("change", (e) => {
    if (e.target.type !== "checkbox") return;
    changeFilter((f) => { if (e.target.checked) f.values.add(e.target.value); else f.values.delete(e.target.value); });
});
$("#filterPop").addEventListener("click", (e) => {
    if (!e.target.closest("[data-clear]")) return;
    clearTimeout(filterTimer);
    state.current.filters.delete(filterKey);
    closeFilter();
    refilterTable();
});
$("#clearFiltersBtn").addEventListener("click", () => {
    clearTimeout(filterTimer);
    clearTimeout(searchTimer);
    closeFilter();
    state.current.filters.clear();
    state.search = "";
    $("#search").value = "";
    refilterTable();
});
document.addEventListener("pointerdown", (e) => {
    if (filterKey !== null && !e.target.closest("#filterPop, [data-filter]")) closeFilter();
});

let searchTimer;
$("#search").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.search = e.target.value; refilterTable(); }, 120);
});

$("#fields").addEventListener("input", (e) => {
    const el = e.target.closest("[data-key]");
    const row = el && rowById(el.dataset.row);
    if (!el || !row) return;
    const ts = state.current;
    const entry = ts.entryOf.get(row._id);
    const key = el.dataset.key;
    let value;
    if (el.tagName === "SELECT") value = el.value === "" ? undefined : el.value === "true";
    else {
        const before = ts.original.has(row._id) ? JSON.parse(ts.original.get(row._id))[key] : undefined;
        value = parseInput(el.value, row[key] !== undefined ? row[key] : before, ts.colTypes[key]);
    }
    if (value === undefined) delete row[key]; else row[key] = value;
    const original = ts.original.has(row._id) ? JSON.parse(ts.original.get(row._id))[key] : undefined;
    el.closest(".field").classList.toggle("changed", JSON.stringify(original) !== JSON.stringify(row[key]));
    if (el.list) {
        const hint = el.closest(".field").querySelector(".hint");
        if (hint) hint.hidden = el.value === "" || ts.suggestions[key].includes(el.value);
    }
    // Renaming an entry renames its title row and effect rows too, so they stay part of it.
    if (ts.group && key === ts.columns[0] && entry?.head === row) {
        for (const r of entry.rows) if (r !== row) { if (value === undefined) delete r[key]; else r[key] = value; }
    }
    const rated = ts.assessed && !COMPUTED.includes(key);
    record(ts, `edit ${ts.headerText(key)} of ${ts.label(row)}`, { key: `${row._id}:${key}`, pending: rated ? (entry?.head ?? row)._id : null });
    if (rated) scheduleAssess(entry?.head ?? row);
    if (key === ts.columns[0]) $("#formTitle").textContent = ts.label(row);
    refreshRow(row);
    updateButtons();
});

$("#fields").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    const entry = selectedEntry();
    if (!btn || !entry) return;
    const k = Number(btn.dataset.k);
    if (btn.dataset.act === "effAdd") addEffect(entry);
    if (btn.dataset.act === "effDel") removeEffect(entry, k);
    if (btn.dataset.act === "effUp") moveEffect(entry, k, -1);
    if (btn.dataset.act === "effDown") moveEffect(entry, k, 1);
});

$("#showEmpty").checked = localStorage.getItem("wux-show-empty") === "1";
$("#showEmpty").addEventListener("change", (e) => {
    localStorage.setItem("wux-show-empty", e.target.checked ? "1" : "0");
    renderForm();
});
$("#addBtn").addEventListener("click", () => insertAfterSelected([{ _id: state.nextId++ }]));
$("#dupBtn").addEventListener("click", duplicateSelected);
$("#upBtn").addEventListener("click", () => moveSelected(-1));
$("#downBtn").addEventListener("click", () => moveSelected(1));
$("#delBtn").addEventListener("click", deleteSelected);
$("#saveBtn").addEventListener("click", saveCurrent);
$("#saveBuildBtn").addEventListener("click", async () => { if (await saveCurrent()) await rebuild(); });
$("#buildBtn").addEventListener("click", rebuild);
$("#recalcBtn").addEventListener("click", recalcAll);
$("#revertBtn").addEventListener("click", revertCurrent);
$("#colsBtn").addEventListener("click", () => {
    const picker = $("#colPicker");
    picker.hidden = !picker.hidden;
    if (!picker.hidden) renderColumnPicker();
});
$("#colPicker").addEventListener("change", (e) => {
    const ts = state.current;
    const key = e.target.dataset.col;
    if (!key) return;
    ts.visible = e.target.checked ? ts.columns.filter((c) => c === key || ts.visible.includes(c)) : ts.visible.filter((c) => c !== key);
    if (!e.target.checked) ts.filters.delete(key); // no filtering by a column you can't see
    if (!ts.visible.length && !ts.assessed) ts.visible = [ts.columns[0]];
    saveVisibleColumns(ts);
    refilterTable();
});

document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") {
        // The search box and filter menus keep the browser's own undo.
        const typing = e.target.closest("input:not([type=checkbox]), textarea");
        if (!$("#dialog").open && (!typing || typing.closest("#fields"))) { e.preventDefault(); undoRedo(!e.shiftKey); }
    }
    if (e.key === "Escape" && filterKey !== null) closeFilter();
    if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); if (state.current?.isDirty()) saveCurrent(); }
    if ((e.metaKey || e.ctrlKey) && e.key === "f" && !e.shiftKey) { e.preventDefault(); $("#search").focus(); $("#search").select(); }
});

window.addEventListener("beforeunload", (e) => {
    if ([...state.loaded.values()].some((t) => t.isDirty())) { e.preventDefault(); e.returnValue = ""; }
});

// ---------- Start ----------

(async () => {
    try {
        state.tabs = (await api("GET", "/api/tabs")).tabs;
    } catch (err) {
        return toast(`Couldn't reach the editor server: ${err.message}`, true);
    }
    const wanted = decodeURIComponent(location.hash.slice(1));
    await openTab(state.tabs.some((t) => t.tab === wanted) ? wanted : (state.tabs.find((t) => t.tab === "Techniques") ?? state.tabs[0]).tab);
})();
