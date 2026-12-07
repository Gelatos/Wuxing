// Imgur Linker page. Talks to build/imgur-linker/server.mjs.
const $ = (sel) => document.querySelector(sel);

const state = {
    folders: [],
    current: null,      // folder info from /api/folder
    rows: [],           // [{ name, file, url, origUrl, keep, image }]  image: index into images or -1
    images: [],         // [{ id, url, title, description, name }]
    defaultName: "",
};

async function api(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { "Content-Type": "application/json" } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error ?? r.statusText);
    return body;
}

function setStatus(text, kind = "") {
    const el = $("#status");
    el.textContent = text;
    el.className = "status " + kind;
}

// ---------- folder list ----------
async function loadFolders() {
    state.folders = (await api("/api/folders")).folders;
    renderFolders();
}

function renderFolders() {
    const list = $("#folderList");
    const q = $("#filter").value.trim().toLowerCase();
    const onlyEmpty = $("#onlyEmpty").checked;
    const hideUploaded = $("#hideUploaded").checked;
    list.innerHTML = "";
    let group = null;
    for (const f of state.folders) {
        if (q && !f.path.toLowerCase().includes(q)) continue;
        if (onlyEmpty && f.total && f.filled === f.total) continue;
        if (hideUploaded && f.path.split("/").includes("~Uploaded")) continue;
        const parent = f.path.split("/").slice(0, -1).join(" / ") || "(top)";
        if (parent !== group) {
            group = parent;
            const g = document.createElement("div");
            g.className = "group";
            g.textContent = parent;
            list.append(g);
        }
        const b = document.createElement("button");
        b.className = state.current?.path === f.path ? "active" : "";
        const count = document.createElement("span");
        count.className = "count " + (f.total && f.filled === f.total ? "done" : f.filled === 0 ? "none" : "");
        count.textContent = `${f.filled}/${f.total}`;
        const label = document.createElement("span");
        label.textContent = f.label;
        b.append(label, count);
        b.onclick = () => openFolder(f.path);
        list.append(b);
    }
}
$("#filter").oninput = renderFolders;
// The sidebar checkboxes are remembered between visits.
for (const id of ["onlyEmpty", "hideUploaded"]) {
    const box = $("#" + id);
    box.checked = localStorage.getItem("imgurLinker." + id) === "1";
    box.onchange = () => { localStorage.setItem("imgurLinker." + id, box.checked ? "1" : "0"); renderFolders(); };
}

// ---------- one folder ----------
async function openFolder(p) {
    const info = await api("/api/folder?path=" + encodeURIComponent(p));
    state.current = info;
    state.images = [];
    state.rows = info.rows.map((r) => ({ ...r, origUrl: r.url, keep: true, image: -1 }));
    const byUrl = state.rows.find((r) => r.url && r.url === info.defaultEmote);
    state.defaultName = byUrl?.name ?? state.rows.find((r) => r.name === "Serious")?.name ?? state.rows[0]?.name ?? "";

    $("#empty").hidden = true;
    $("#editor").hidden = false;
    $("#folderTitle").textContent = info.folderName;
    $("#folderPath").textContent = info.path;
    $("#dataName").value = info.name;
    $("#albumUrl").value = "";
    $("#pasteText").value = "";
    setStatus(info.hasData ? "" : "No 0-Data.txt yet: saving will create one.");
    renderFolders();
    renderRows();
}

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp)$/, "");

// Matches album images to emotes: first by an image's file name, title or description
// naming the emote, then the rest in album order against the emotes (alphabetical, Token excluded).
function assignImages() {
    const folder = norm(state.current.folderName);
    const keyOf = (s) => { const n = norm(s); return n.startsWith(folder + "-") ? n.slice(folder.length + 1) : n; };
    const taken = new Set();
    for (const r of state.rows) r.image = -1;

    const targets = state.rows.filter((r) => r.keep && r.file);
    let byName = 0;
    for (const r of targets) {
        const want = norm(r.name);
        const i = state.images.findIndex((img, k) => !taken.has(k) && [img.name, img.title, img.description].some((s) => s && keyOf(s) === want));
        if (i >= 0) { r.image = i; taken.add(i); byName++; }
    }
    let next = 0;
    for (const r of targets) {
        if (r.image >= 0) continue;
        while (taken.has(next)) next++;
        if (next >= state.images.length) break;
        r.image = next; taken.add(next);
    }
    for (const r of state.rows) if (r.image >= 0) r.url = state.images[r.image].url;

    const unused = state.images.length - taken.size;
    const missing = targets.filter((r) => r.image < 0).length;
    const how = byName === targets.length ? "all by name" : byName ? `${byName} by name, the rest in album order` : "in album order";
    let msg = `${state.images.length} album images matched ${how}.`;
    let kind = "ok";
    if (unused) { msg += ` ${unused} image(s) left over.`; kind = "warn"; }
    if (missing) { msg += ` ${missing} emote(s) got no image.`; kind = "warn"; }
    if (state.images.length !== targets.length) msg += " The counts differ, so check the pairs below.";
    setStatus(msg, kind);
    renderRows();
}

$("#fetchBtn").onclick = async () => {
    const url = $("#albumUrl").value.trim();
    if (!url) return setStatus("Paste an album link first.", "error");
    $("#fetchBtn").disabled = true;
    setStatus("Fetching album...");
    try {
        const r = await api("/api/album?url=" + encodeURIComponent(url));
        state.images = r.images;
        if (!r.images.length) return setStatus("That album has no images.", "error");
        assignImages();
        if (r.total > r.images.length) {
            setStatus(`Imgur listed only ${r.images.length} of the album's ${r.total} images. ` + $("#status").textContent, "warn");
        }
    } catch (e) {
        setStatus(e.message, "error");
    } finally {
        $("#fetchBtn").disabled = false;
    }
};

$("#pasteBtn").onclick = () => {
    const text = $("#pasteText").value;
    const seen = new Set();
    const images = [];
    for (const m of text.matchAll(/i\.imgur\.com\/([A-Za-z0-9]{5,10})(?:[_a-z]*)?(\.[a-z]{3,4})?/g)) {
        const id = m[1];
        if (seen.has(id)) continue;
        seen.add(id);
        const ext = m[2] && m[2] !== ".webp" ? m[2] : ".png";
        images.push({ id, url: `https://i.imgur.com/${id}${ext}`, title: "", description: "", name: "" });
    }
    if (!images.length) return setStatus("No i.imgur.com links found in that text.", "error");
    state.images = images;
    assignImages();
};

$("#dataName").oninput = renderPreview;

const thumbOf = (url) => {
    const m = String(url).match(/i\.imgur\.com\/([A-Za-z0-9]+)\./);
    return m ? `https://i.imgur.com/${m[1]}s.png` : url;
};

function img(src, title) {
    const el = document.createElement("img");
    el.className = "thumb" + (src ? "" : " blank");
    el.referrerPolicy = "no-referrer";
    if (src) el.src = src;
    if (title) el.title = title;
    el.alt = "";
    return el;
}

function renderRows() {
    const body = $("#emoteTable tbody");
    body.innerHTML = "";
    for (const r of state.rows) {
        const tr = document.createElement("tr");
        tr.className = [r.keep ? "" : "off", r.file ? "" : "nofile", r.url !== r.origUrl ? "changed" : ""].join(" ");

        const keep = document.createElement("input");
        keep.type = "checkbox";
        keep.checked = r.keep;
        keep.onchange = () => { r.keep = keep.checked; renderRows(); };

        const def = document.createElement("input");
        def.type = "radio";
        def.name = "default";
        def.checked = state.defaultName === r.name;
        def.onchange = () => { state.defaultName = r.name; renderPreview(); };

        const sel = document.createElement("select");
        sel.disabled = !state.images.length;
        sel.append(new Option(state.images.length ? "(none)" : "(fetch an album)", "-1"));
        state.images.forEach((im, i) => {
            const label = `#${i + 1} ${im.id}${im.name || im.title ? " · " + (im.name || im.title) : ""}`;
            sel.append(new Option(label, String(i)));
        });
        sel.value = String(r.image);
        sel.onchange = () => {
            r.image = Number(sel.value);
            r.url = r.image >= 0 ? state.images[r.image].url : r.origUrl;
            renderRows();
        };

        const url = document.createElement("input");
        url.className = "url";
        url.value = r.url;
        url.placeholder = "https://i.imgur.com/....png";
        url.onchange = () => { r.url = url.value.trim(); r.image = -1; renderRows(); };

        const name = document.createElement("span");
        name.className = "emote";
        name.textContent = r.name;

        const cells = [
            keep, def,
            img(r.file ? "/api/image?path=" + encodeURIComponent(r.file) : "", r.file ?? ""),
            name, sel,
            img(r.url ? thumbOf(r.url) : "", r.url),
            url,
        ];
        for (const c of cells) {
            const td = document.createElement("td");
            td.append(c);
            tr.append(td);
        }
        body.append(tr);
    }
    renderPreview();
}

function output() {
    const emotes = state.rows.filter((r) => r.keep).map((r) => ({ name: r.name, url: r.url }));
    const def = state.rows.find((r) => r.keep && r.name === state.defaultName);
    return { name: $("#dataName").value.trim(), defaultEmote: def?.url ?? "", emotes };
}

function renderPreview() {
    $("#preview").textContent = JSON.stringify(output());
}

$("#saveBtn").onclick = async () => {
    const out = output();
    const blank = out.emotes.filter((e) => !e.url).map((e) => e.name);
    if (blank.length && !confirm(`These emotes have no URL: ${blank.join(", ")}.\nSave anyway?`)) return;
    $("#saveBtn").disabled = true;
    try {
        const r = await api("/api/save", {
            method: "POST",
            body: JSON.stringify({ path: state.current.path, ...out, moveToUploaded: $("#moveToUploaded").checked }),
        });
        await loadFolders();
        await openFolder(r.path);
        setStatus(`Saved to ${r.path}/0-Data.txt.`, "ok");
    } catch (e) {
        setStatus(e.message, "error");
        await loadFolders().catch(() => {});
    } finally {
        $("#saveBtn").disabled = false;
    }
};

// ---------- move finished folders ----------
function listItems(el, items, text) {
    el.innerHTML = "";
    for (const it of items) {
        const li = document.createElement("li");
        li.textContent = text(it);
        el.append(li);
    }
}

function showMoveResult(r) {
    const n = r.moved.length;
    $("#moveIntro").textContent = r.applied
        ? (n ? `Moved ${n} folder${n === 1 ? "" : "s"}:` : "Nothing was moved.")
        : (n ? (n === 1 ? "This folder has a URL for every emote and will move into the ~Uploaded folder beside it:"
                      : `These ${n} folders have a URL for every emote and will move into the ~Uploaded folder beside them:`)
             : "No finished folders to move: every folder outside ~Uploaded still has emotes without a URL.");
    listItems($("#moveList"), r.moved, (m) => `${m.from}  →  ${m.to}`);
    const skipped = $("#moveSkipped");
    skipped.innerHTML = "";
    if (r.skipped.length) {
        const p = document.createElement("p");
        p.textContent = `Not moved (${r.skipped.length}):`;
        const ul = document.createElement("ul");
        listItems(ul, r.skipped, (m) => `${m.from}: ${m.why}`);
        skipped.append(p, ul);
    }
    $("#moveConfirm").hidden = r.applied || !n;
    $("#moveCancel").textContent = r.applied || !n ? "Close" : "Cancel";
    $("#movePanel").hidden = false;
}

$("#moveFinishedBtn").onclick = async () => {
    try { showMoveResult(await api("/api/move-finished", { method: "POST", body: JSON.stringify({ apply: false }) })); }
    catch (e) { alert(e.message); }
};
$("#moveCancel").onclick = () => { $("#movePanel").hidden = true; };
$("#moveConfirm").onclick = async () => {
    $("#moveConfirm").disabled = true;
    try {
        const r = await api("/api/move-finished", { method: "POST", body: JSON.stringify({ apply: true }) });
        showMoveResult(r);
        // If the open folder moved, follow it.
        const followed = state.current && r.moved.find((m) => m.from === state.current.path);
        await loadFolders();
        if (followed) await openFolder(followed.to);
    } catch (e) {
        alert(e.message);
    } finally {
        $("#moveConfirm").disabled = false;
    }
};

loadFolders().catch((e) => setStatus(e.message, "error"));
