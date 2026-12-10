// The Roll20 copy page: the three combined files side by side, each with a Copy button.
"use strict";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Where each file goes in Roll20.
const WHERE = {
    "Wux2Sheet.html": "Character sheet → HTML Layout",
    "Wux2Styles.css": "Character sheet → CSS Styling",
    "Wux2API.js": "API Scripts",
};

const texts = new Map();   // name -> file text
let shown = "";            // the modified times last loaded, to spot a new build

function size(bytes) {
    return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

function ago(iso) {
    const mins = Math.round((Date.now() - new Date(iso)) / 60000);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
    if (mins < 60) return rtf.format(-mins, "minute");
    if (mins < 60 * 24) return rtf.format(-Math.round(mins / 60), "hour");
    return rtf.format(-Math.round(mins / 1440), "day");
}

// The badge saying whether the file differs from the last commit, i.e. whether Roll20 needs it again.
function badge(f) {
    const g = f.git;
    if (!g) return "";
    const since = g.commit ? `commit ${esc(g.commit.hash)}, ${esc(ago(g.commit.date))}` : "";
    const title = g.commit ? ` title="Last commit: ${esc(g.commit.hash)} ${esc(g.commit.subject)} (${esc(when(g.commit.date))})"` : "";
    if (g.state === "changed") return `<div class="badge changed"${title}>Changed since the last commit (${since}): update it in Roll20</div>`;
    if (g.state === "same") return `<div class="badge same"${title}>Same as the last commit (${since}): no need to update</div>`;
    if (g.state === "new") return `<div class="badge changed">Never committed: update it in Roll20</div>`;
    return `<div class="badge">Couldn't read git status</div>`;
}

function when(iso) {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

async function load(force) {
    const list = await (await fetch("/api/roll20", { cache: "no-store" })).json();
    const stamp = list.files.map((f) => `${f.modified}:${f.git?.state}:${f.git?.commit?.hash}`).join("|");
    if (!force && stamp === shown) return false;
    shown = stamp;
    const changed = list.files.filter((f) => f.git && f.git.state !== "same").length;
    $("#summary").textContent = changed === 0 ? "Nothing changed since the last commit."
        : `${changed} of ${list.files.length} changed since the last commit.`;
    $("#summary").className = changed ? "changed" : "";
    $("#columns").innerHTML = list.files.map((f, i) => `
        <section class="col" aria-label="${esc(f.name)}">
            <div class="colHead">
                <h2>${esc(f.name)}</h2>
                <button type="button" class="primary" data-copy="${esc(f.name)}" disabled>Copy</button>
                <div class="where muted">${esc(WHERE[f.name] ?? "")}</div>
                <div class="meta muted">${f.bytes === null ? "Not built yet" : `${size(f.bytes)} · built ${esc(when(f.modified))}`}</div>
                ${badge(f)}
            </div>
            <textarea id="text${i}" readonly wrap="off" spellcheck="false" aria-label="${esc(f.name)} contents">Loading…</textarea>
        </section>`).join("");
    await Promise.all(list.files.map(async (f, i) => {
        const area = $(`#text${i}`);
        const res = await fetch(`/api/roll20/${encodeURIComponent(f.name)}`, { cache: "no-store" });
        if (!res.ok) {
            area.outerHTML = `<div class="error">${esc((await res.json().catch(() => ({}))).error ?? res.statusText)}</div>`;
            return;
        }
        const text = await res.text();
        texts.set(f.name, text);
        area.value = text;
        document.querySelector(`[data-copy="${CSS.escape(f.name)}"]`).disabled = false;
    }));
    return true;
}

async function copy(btn) {
    const name = btn.dataset.copy;
    try {
        try {
            await navigator.clipboard.writeText(texts.get(name));
        } catch (err) {
            // Some browsers refuse the clipboard API; copying the selected text box still works there.
            const area = btn.closest(".col").querySelector("textarea");
            area.focus();
            area.select();
            const ok = document.execCommand("copy");
            area.setSelectionRange(0, 0);
            area.scrollTop = 0;
            if (!ok) throw err;
        }
        toast(`Copied ${name}`);
        document.querySelectorAll("button.done").forEach((b) => { b.classList.remove("done"); b.textContent = "Copy"; });
        btn.classList.add("done");
        btn.textContent = "Copied ✓";
    } catch (err) {
        toast(`Couldn't copy: ${err.message}`, true);
    }
}

let toastTimer;
function toast(msg, error = false) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = `show${error ? " error" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ""), 2600);
}

$("#columns").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-copy]");
    if (btn) copy(btn);
});
$("#reloadBtn").addEventListener("click", async () => { await load(true); toast("Reloaded"); });
// Coming back to this tab after a rebuild shows the new files straight away.
window.addEventListener("focus", async () => { if (await load(false)) toast("New build loaded"); });

load(true).catch((err) => toast(`Couldn't load the files: ${err.message}`, true));
