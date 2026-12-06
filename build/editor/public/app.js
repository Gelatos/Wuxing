// Wuxing data editor (browser side). Plain JavaScript, no build step.
"use strict";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Tabs whose entries the spreadsheet assessed on every edit, and the columns that assessment fills in.
const ASSESSED = ["Techniques", "Gear", "Consumables"];
const COMPUTED = ["Assessment", "Pts", "Generated Groups", "Version"];
const WINDOW = 16;

const state = {
    tabs: [],             // [{ tab, rows, columns }] from the server
    loaded: new Map(),    // tab -> TabState (kept while switching tabs, so unsaved edits survive)
    current: null,        // TabState
    selectedId: null,
    search: "",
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
        this.resetBaseline();
        this.colTypes = inferTypes(this.columns, payload.rows);
        this.visible = loadVisibleColumns(this.tab, this.columns, payload.rows);
        this.assessed = ASSESSED.includes(this.tab);
        this.suggestions = buildSuggestions(this.columns, payload.rows, this.assessed);
        this.manualVersion = new Set(); // row ids whose Version you typed yourself: never auto-bumped
    }
    resetBaseline() {
        this.original = new Map(this.rows.map((r) => [r._id, rowJson(r, this.columns)]));
        this.originalOrder = this.rows.map((r) => r._id);
    }
    label(row) {
        const first = row[this.columns[0]];
        return first !== undefined && first !== "" ? String(first) : `(row ${this.rows.indexOf(row) + 1}, no ${this.columns[0]})`;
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
    headerText(key) { return key in this.headers ? (this.headers[key] || "(untitled)") : key; }
    plainRows() {
        return this.rows.map((r) => {
            const out = {};
            for (const key of this.columns) if (r[key] !== undefined && r[key] !== "") out[key] = r[key];
            return out;
        });
    }
}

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

function filteredRows() {
    const ts = state.current;
    const q = state.search.trim().toLowerCase();
    if (!q) return ts.rows;
    return ts.rows.filter((r) => ts.columns.some((k) => r[k] !== undefined && String(r[k]).toLowerCase().includes(q)));
}

function cellText(v) {
    if (v === undefined) return "";
    return String(v).replace(/\n/g, " ⏎ ");
}

function rowHtml(ts, row, index, prev) {
    const status = ts.rowStatus(row);
    const first = ts.columns[0];
    const cont = prev && row[first] !== undefined && row[first] === prev[first];
    const cls = [status, row._id === state.selectedId ? "selected" : "", cont ? "cont" : ""].join(" ");
    const cells = ts.visible.map((k) => `<td title="${esc(row[k] ?? "")}">${esc(cellText(row[k]))}</td>`).join("");
    return `<tr data-id="${row._id}" class="${cls}"><td class="num">${index + 1}</td>${cells}</tr>`;
}

function renderTable() {
    const ts = state.current;
    $("#grid thead").innerHTML = `<tr><th>#</th>${ts.visible.map((k) => `<th title="${esc(k)}">${esc(ts.headerText(k))}</th>`).join("")}</tr>`;
    const rows = filteredRows();
    const html = [];
    for (const row of rows) {
        const index = ts.rows.indexOf(row);
        html.push(rowHtml(ts, row, index, ts.rows[index - 1]));
    }
    $("#grid tbody").innerHTML = html.join("");
    $("#count").textContent = state.search ? `${rows.length} of ${ts.rows.length}` : `${ts.rows.length} rows`;
    updateButtons();
}

function refreshRow(row) {
    const tr = $(`#grid tbody tr[data-id="${row._id}"]`);
    if (!tr) return;
    const ts = state.current;
    const index = ts.rows.indexOf(row);
    tr.outerHTML = rowHtml(ts, row, index, ts.rows[index - 1]);
}

function selectedRow() {
    return state.current?.rows.find((r) => r._id === state.selectedId) ?? null;
}

function renderForm() {
    const ts = state.current;
    const row = selectedRow();
    $("#formEmpty").hidden = !!row;
    $("#formBody").hidden = !row;
    if (!row) return;
    $("#formTitle").textContent = ts.label(row);
    const showEmpty = $("#showEmpty").checked;
    const original = ts.original.has(row._id) ? JSON.parse(ts.original.get(row._id)) : {};
    const html = [];
    ts.columns.forEach((key, i) => {
        const v = row[key];
        if (!showEmpty && i > 0 && (v === undefined || v === "")) return;
        const changed = JSON.stringify(original[key]) !== JSON.stringify(v) ? " changed" : "";
        const type = ts.colTypes[key];
        const typeNote = typeof v === "number" ? "number" : typeof v === "boolean" ? "true/false" : "";
        let input;
        if (type === "boolean" || typeof v === "boolean") {
            const opt = (val, text) => `<option value="${val}"${String(v ?? "") === val ? " selected" : ""}>${text}</option>`;
            input = `<select data-key="${esc(key)}" aria-label="${esc(ts.headerText(key))}">${opt("", "")}${opt("true", "TRUE")}${opt("false", "FALSE")}</select>`;
        } else if (ts.suggestions[key] && !String(v ?? "").includes("\n")) {
            const listId = `dl-${ts.columns.indexOf(key)}`;
            const unknown = v !== undefined && v !== "" && !ts.suggestions[key].includes(String(v));
            input = `<input type="text" data-key="${esc(key)}" aria-label="${esc(ts.headerText(key))}" list="${listId}" value="${esc(v ?? "")}" spellcheck="false" autocomplete="off">`
                + `<datalist id="${listId}">${ts.suggestions[key].map((o) => `<option value="${esc(o)}">`).join("")}</datalist>`
                + `<div class="hint"${unknown ? "" : " hidden"}>Not one of this column's existing values</div>`;
        } else {
            input = `<textarea data-key="${esc(key)}" aria-label="${esc(ts.headerText(key))}" rows="1" spellcheck="false">${esc(v ?? "")}</textarea>`;
        }
        html.push(`<div class="field${changed}${ts.assessed && COMPUTED.includes(key) ? " computed" : ""}"><label><span>${esc(ts.headerText(key))}${key !== ts.headerText(key) ? ` <span class="muted">(${esc(key)})</span>` : ""}</span><span class="type">${typeNote}</span></label>${input}</div>`);
    });
    $("#fields").innerHTML = html.join("");
    if (ts.assessed) runAssess(row, false); else $("#rating").hidden = true;
}

function updateButtons() {
    const ts = state.current;
    const row = selectedRow();
    const dirty = !!ts?.isDirty();
    $("#dupBtn").disabled = !row;
    $("#delBtn").disabled = !row;
    $("#upBtn").disabled = !row || ts.rows.indexOf(row) === 0;
    $("#downBtn").disabled = !row || ts.rows.indexOf(row) === ts.rows.length - 1;
    $("#saveBtn").disabled = !dirty;
    $("#saveBuildBtn").disabled = !dirty;
    $("#revertBtn").disabled = !dirty;
    renderTabList();
}

function renderColumnPicker() {
    const ts = state.current;
    $("#colPicker").innerHTML = ts.columns.map((k) =>
        `<label><input type="checkbox" data-col="${esc(k)}"${ts.visible.includes(k) ? " checked" : ""}> ${esc(ts.headerText(k))}</label>`).join("");
}

// ---------- Actions ----------

async function openTab(tab) {
    if (!state.loaded.has(tab)) {
        try {
            state.loaded.set(tab, new TabState(await api("GET", `/api/tab/${tab}`)));
        } catch (err) {
            return toast(err.message, true);
        }
    }
    state.current = state.loaded.get(tab);
    state.selectedId = null;
    state.search = "";
    $("#search").value = "";
    $("#colPicker").hidden = true;
    location.hash = tab;
    renderTable();
    renderForm();
    $("#tableWrap").scrollTop = 0;
}

function selectRow(id, scroll) {
    state.selectedId = id;
    document.querySelectorAll("#grid tbody tr.selected").forEach((tr) => tr.classList.remove("selected"));
    const tr = $(`#grid tbody tr[data-id="${id}"]`);
    tr?.classList.add("selected");
    if (scroll) tr?.scrollIntoView({ block: "center" });
    renderForm();
    updateButtons();
}

function insertAfterSelected(newRow) {
    const ts = state.current;
    const row = selectedRow();
    const at = row ? ts.rows.indexOf(row) + 1 : ts.rows.length;
    ts.rows.splice(at, 0, newRow);
    if (state.search && !filteredRows().includes(newRow)) { state.search = ""; $("#search").value = ""; }
    renderTable();
    selectRow(newRow._id, true);
    $("#showEmpty").checked = Object.keys(newRow).length <= 1;
    renderForm();
    $("#fields textarea")?.focus();
}

function moveSelected(delta) {
    const ts = state.current;
    const row = selectedRow();
    const i = ts.rows.indexOf(row);
    const j = i + delta;
    if (!row || j < 0 || j >= ts.rows.length) return;
    [ts.rows[i], ts.rows[j]] = [ts.rows[j], ts.rows[i]];
    renderTable();
    selectRow(row._id, true);
}

async function deleteSelected() {
    const ts = state.current;
    const row = selectedRow();
    if (!row) return;
    if (!(await confirmDialog("Delete row?", `${ts.label(row)}\n\nThis only changes the editor until you save.`, "Delete"))) return;
    const i = ts.rows.indexOf(row);
    ts.rows.splice(i, 1);
    const next = ts.rows[i] ?? ts.rows[i - 1];
    renderTable();
    state.selectedId = null;
    if (next) selectRow(next._id, true); else renderForm();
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
            lines.push(`- Deleted: ${name !== undefined ? name : "(row with no " + ts.columns[0] + ")"}`);
        }
    }
    const kept = ts.rows.filter((r) => ts.original.has(r._id)).map((r) => r._id);
    const keptOriginal = ts.originalOrder.filter((id) => byId.has(id));
    if (kept.some((id, i) => id !== keptOriginal[i])) lines.push("↕ Row order changed");
    return lines;
}

async function saveCurrent() {
    const ts = state.current;
    if (!ts.isDirty()) { toast("Nothing to save"); return false; }
    const lines = describeChanges(ts);
    const shown = lines.length > 80 ? [...lines.slice(0, 80), `…and ${lines.length - 80} more lines`] : lines;
    if (!(await confirmDialog(`Save data/${ts.tab}.json?`, shown.join("\n"), "Save"))) return false;
    try {
        const res = await api("PUT", `/api/tab/${ts.tab}`, { rows: ts.plainRows(), hash: ts.hash });
        ts.hash = res.hash;
        ts.resetBaseline();
        renderTable();
        renderForm();
        toast(`Saved data/${ts.tab}.json`);
        return true;
    } catch (err) {
        await confirmDialog("Couldn't save", err.message, "OK", true);
        return false;
    }
}

async function rebuild() {
    const dirtyTabs = [...state.loaded.values()].filter((t) => t.isDirty()).map((t) => t.tab);
    if (dirtyTabs.length && !(await confirmDialog("Unsaved changes",
        `These tabs have unsaved edits that won't be in the build:\n${dirtyTabs.join(", ")}\n\nRebuild anyway?`, "Rebuild"))) return;
    $("#buildBtn").disabled = true;
    $("#buildBtn").textContent = "Building…";
    try {
        const res = await api("POST", "/api/build");
        await confirmDialog(res.ok ? "Rebuild finished" : "Rebuild failed", res.output, "OK", true);
        // A build can write bumped Versions back into data files; reload any clean tabs so the editor shows them.
        for (const [tab, ts] of state.loaded) {
            if (ts.isDirty()) continue;
            const fresh = await api("GET", `/api/tab/${tab}`);
            if (fresh.hash !== ts.hash) {
                state.loaded.set(tab, new TabState(fresh));
                if (state.current?.tab === tab) { state.current = state.loaded.get(tab); state.selectedId = null; renderTable(); renderForm(); }
            }
        }
    } catch (err) {
        await confirmDialog("Rebuild failed", err.message, "OK", true);
    } finally {
        $("#buildBtn").disabled = false;
        $("#buildBtn").textContent = "Rebuild sheet";
    }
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
function scheduleAssess(row) {
    clearTimeout(assessTimer);
    $("#ratingValue").textContent = "Assessing…";
    assessTimer = setTimeout(() => runAssess(row, true), 300);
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
            if (!r || (c.key === "Version" && ts.manualVersion.has(r._id))) continue;
            if (c.value === "" || c.value === undefined) delete r[c.key]; else r[c.key] = c.value;
            touched.add(r);
        }
        const entryUnchanged = [...touched, row].every((r) => ts.original.has(r._id) && withoutComputed(r) === withoutComputed(ts.original.get(r._id)));
        if (entryUnchanged) {
            for (const r of touched) {
                if (ts.manualVersion.has(r._id)) continue;
                const before = JSON.parse(ts.original.get(r._id));
                for (const k of COMPUTED) { if (k in before) r[k] = before[k]; else delete r[k]; }
            }
            res.version = null;
        }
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
        version: apply && res.version && head && !ts.manualVersion.has(head._id) && ts.original.has(head._id) ? res.version : null,
    });
}

// The Assessment value sits on the entry's first row; walk up to it.
function findAssessment(ts, row) {
    let i = ts.rows.indexOf(row);
    const name = row[ts.columns[0]];
    while (i > 0 && ts.rows[i - 1][ts.columns[0]] === name && !ts.rows[i].Assessment) i--;
    return ts.rows[i]?.Assessment ?? "";
}

function refreshComputedFields() {
    const row = selectedRow();
    if (!row) return;
    const ts = state.current;
    const original = ts.original.has(row._id) ? JSON.parse(ts.original.get(row._id)) : {};
    for (const key of COMPUTED) {
        const el = document.querySelector(`#fields [data-key="${CSS.escape(key)}"]`);
        if (!el || el === document.activeElement) continue;
        el.value = row[key] ?? "";
        el.closest(".field").classList.toggle("changed", JSON.stringify(original[key]) !== JSON.stringify(row[key]));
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
    if (/too strong|invalid/i.test(text)) box.classList.add("bad");
    else if (/^strong/i.test(text)) box.classList.add("warn");
    const extra = [];
    if (text === "???") extra.push("\"???\" means this entry's points add up to exactly 0, so the rating code can't place it.");
    if (stored && stored !== assessment) extra.push(`Stored rating was "${stored}"; it updates when you next edit this entry.`);
    if (version) extra.push(`Version will go ${version.from ?? "(new)"} → ${version.to} when you save.`);
    $("#ratingExtra").textContent = extra.join(" ");
    $("#ratingNote").textContent = note || "";
    $("#ratingNoteBox").hidden = !note;
}

// ---------- Dialog + toast ----------

function confirmDialog(title, text, okText = "OK", alertOnly = false) {
    const dlg = $("#dialog");
    $("#dialogTitle").textContent = title;
    $("#dialogText").textContent = text;
    $("#dialogOk").textContent = okText;
    $("#dialogCancel").hidden = alertOnly;
    dlg.returnValue = "";
    dlg.showModal();
    return new Promise((resolve) => dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), { once: true }));
}

let toastTimer;
function toast(msg, error = false) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = `show${error ? " error" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ""), 2600);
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

let searchTimer;
$("#search").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.search = e.target.value; renderTable(); }, 120);
});

$("#fields").addEventListener("input", (e) => {
    const el = e.target.closest("[data-key]");
    const row = selectedRow();
    if (!el || !row) return;
    const ts = state.current;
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
    if (ts.assessed && key === "Version") ts.manualVersion.add(row._id);
    if (ts.assessed && !COMPUTED.includes(key)) scheduleAssess(row);
    if (key === ts.columns[0]) $("#formTitle").textContent = ts.label(row);
    refreshRow(row);
    updateButtons();
});

$("#showEmpty").addEventListener("change", renderForm);
$("#addBtn").addEventListener("click", () => insertAfterSelected({ _id: state.nextId++ }));
$("#dupBtn").addEventListener("click", () => {
    const row = selectedRow();
    if (row) insertAfterSelected({ ...structuredClone(row), _id: state.nextId++ });
});
$("#upBtn").addEventListener("click", () => moveSelected(-1));
$("#downBtn").addEventListener("click", () => moveSelected(1));
$("#delBtn").addEventListener("click", deleteSelected);
$("#saveBtn").addEventListener("click", saveCurrent);
$("#saveBuildBtn").addEventListener("click", async () => { if (await saveCurrent()) await rebuild(); });
$("#buildBtn").addEventListener("click", rebuild);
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
    if (!ts.visible.length) ts.visible = [ts.columns[0]];
    saveVisibleColumns(ts);
    renderTable();
});

document.addEventListener("keydown", (e) => {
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
