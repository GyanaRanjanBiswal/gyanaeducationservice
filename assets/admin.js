/* Gyana Education Service: admin page (upload, arrange, publish, updates, students, settings). */
{
  const { api, esc, KINDS, CATS, rupee, fmtDate, today, dialog, confirmBox, toast } = GES;
  const $ = (s, el = document) => el.querySelector(s);
  const main = $("#main");
  let site, sections = [], items = [], recs = [], recsOK = false, multiOK = false, detailsOK = false, sylOK = false, cutOK = false, subjOK = false, tab = (location.hash || "#items").slice(1);

  const TABS = [["items", "Notes & tests"], ["sections", "Sections"], ["recruitments", "Recruitments"], ["updates", "Recruitment updates"], ["students", "Students & payments"], ["results", "Mock results"], ["visitors", "Visitors"], ["settings", "Site settings"]];
  function shell(inner) {
    main.innerHTML = `<h1>Admin</h1><div class="adm-tabs">${TABS.map(([k, t]) => `<button class="chip" style="color:var(--fg);border-color:var(--line)" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join("")}</div><div id="pane">${inner || ""}</div>`;
    main.querySelector(".adm-tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; history.replaceState(null, "", "#" + tab); render(); } };
  }
  const pane = () => $("#pane");
  async function refresh() {
    let r;
    [sections, items, r] = await Promise.all([api.listSections(), api.listItems(true), api.listRecruitments(true).catch(() => null)]);
    recsOK = Array.isArray(r); recs = r || [];
    multiOK = recsOK && (api.multiRecOK ? await api.multiRecOK().catch(() => false) : false);
    detailsOK = recsOK && (api.recDetailsOK ? await api.recDetailsOK().catch(() => false) : false);
    sylOK = detailsOK && (api.recSyllabusOK ? await api.recSyllabusOK().catch(() => false) : false);
    cutOK = detailsOK && (api.recCutoffOK ? await api.recCutoffOK().catch(() => false) : false);
    subjOK = recsOK && (api.subjectsOK ? await api.subjectsOK().catch(() => false) : false);
  }
  const subjList = (r) => String((r && r.subjects) || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  function subjectFields(item) {
    const all = [...new Set(recs.flatMap(subjList))];
    if (item.subject && !all.some((x) => x.toLowerCase() === String(item.subject).toLowerCase())) all.push(item.subject);
    const part = item.subject_part || (GES.partOf ? GES.partOf(item) : "");
    return `<div class="row2"><div class="field"><label for="i-subj">Subject (optional)</label><select id="i-subj"><option value="">None (for all subjects)</option>${all.map((x) => `<option value="${esc(x)}" ${String(item.subject || "").toLowerCase() === x.toLowerCase() ? "selected" : ""}>${esc(x)}</option>`).join("")}</select><small class="muted">Shows this item in that subject's section on the recruitment pages you ticked. Add subjects in the Recruitments tab.</small></div>
      <div class="field"><label for="i-part">Shows under (inside the subject)</label><select id="i-part"${item.subject_part ? ' data-touched="1"' : ""}>${(GES.SUBJECT_PARTS || []).map(([k, t]) => `<option value="${k}" ${k === part ? "selected" : ""}>${esc(t + (ALT_PART[k] ? " (college/PG: " + ALT_PART[k] + ")" : ""))}</option>`).join("")}</select><small class="muted">For +3 and CPET pages the names in brackets show instead.</small></div></div>`;
  }
  const ALT_PART = { pyq_india: "PYQs / Previous year question papers", pyq_odisha: "Solved question papers", internal: "+3 and PG internal exam" };
  const recIds = (i) => [...new Set([].concat(i.recruitment_ids || [], i.recruitment_id ? [i.recruitment_id] : []))];
  function recChecks(current) {
    const cur = new Set(current || []);
    return `<input id="rec-q" type="search" placeholder="Type to find a recruitment" style="margin-bottom:6px"><div class="panel" id="rec-box" style="max-height:220px;overflow:auto;padding:8px 10px">${examOrder().map((e) => { const list = recs.filter((r) => r.exam === e); return list.length ? `<div class="rec-grp"><div class="muted small" style="font-weight:700;margin:6px 0 2px">${esc(e)}</div>${list.map((r) => `<label class="check" style="margin:4px 0"><input type="checkbox" name="rec" value="${esc(r.id)}" ${cur.has(r.id) ? "checked" : ""}>${esc(e + " · " + r.name)}</label>`).join("")}</div>` : ""; }).join("") || '<p class="muted">Add recruitments in the Recruitments tab first.</p>'}</div>`;
  }
  // exams in the order set in Site settings, then any others used by recruitments
  const examOrder = () => [...new Set((site.exams || []).concat(recs.map((r) => r.exam)))];
  const recName = (id) => { const r = recs.find((x) => x.id === id); return r ? r.exam + " · " + r.name : ""; };
  function recSelect(id, current) {
    return `<select id="${id}"><option value="">None</option>${examOrder().map((e) => { const list = recs.filter((r) => r.exam === e); return list.length ? `<optgroup label="${esc(e)}">${list.map((r) => `<option value="${esc(r.id)}" ${r.id === current ? "selected" : ""}>${esc(e + " · " + r.name)}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>`;
  }

  // ---------------- Items ----------------
  function itemsPane() {
    const groups = sections.map((s) => ({ s, list: items.filter((i) => i.section_id === s.id) }));
    const loose = items.filter((i) => !sections.some((s) => s.id === i.section_id));
    if (loose.length) groups.push({ s: { id: null, name: "No section" }, list: loose });
    pane().innerHTML = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
        <button class="btn primary" id="add">Add new item</button>
        <input id="find" type="search" placeholder="Search your items" aria-label="Search your items" style="max-width:320px">
        <span class="muted small">${items.length} items · use ↑ ↓ to change the order students see</span></div>
      ${groups.map((g) => `<section class="panel" style="margin-bottom:14px"><h2 style="font-size:19px">${esc(g.s.name)}</h2>
        ${g.list.length ? g.list.map((i, k) => `<div class="adm-row" data-row="${esc(i.id)}" data-text="${esc((i.title + " " + (i.exams || []).join(" ")).toLowerCase())}">
          <div class="t">${esc(i.title)}<small>${esc(KINDS[i.kind] || i.kind)} · ${esc(rupee(i.price))}${(i.exams || []).length ? " · " + esc(i.exams.join(", ")) : ""}${recIds(i).map(recName).filter(Boolean).length ? " · " + esc(recIds(i).map(recName).filter(Boolean).join(", ")) : ""}${i.kind !== "mock" && i.kind !== "bundle" && i.kind !== "link" && !i.file_path ? " · no PDF yet" : ""}</small></div>
          <span class="tag ${i.published ? "ok" : "bad"}">${i.published ? "Shown" : "Hidden"}</span>
          <button class="btn sm" data-up="${esc(i.id)}" ${k === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
          <button class="btn sm" data-down="${esc(i.id)}" ${k === g.list.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
          <button class="btn sm" data-pub="${esc(i.id)}">${i.published ? "Hide" : "Show"}</button>
          <button class="btn sm" data-edit="${esc(i.id)}">Edit</button>
          <a class="btn sm" href="item.html#${esc(i.id)}">View</a>
          <button class="btn sm danger" data-del="${esc(i.id)}">Delete</button></div>`).join("") : '<p class="muted">Empty</p>'}</section>`).join("")}`;
    $("#add").onclick = () => itemForm(null);
    $("#find").oninput = (e) => { const w = e.target.value.toLowerCase(); pane().querySelectorAll("[data-row]").forEach((r) => (r.style.display = r.dataset.text.includes(w) ? "" : "none")); };
    pane().onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const id = b.dataset.up || b.dataset.down || b.dataset.pub || b.dataset.edit || b.dataset.del; if (!id) return;
      const item = items.find((i) => i.id === id);
      try {
        if (b.dataset.edit) return itemForm(item);
        if (b.dataset.pub) { await api.saveItem({ id, published: !item.published }); toast(item.published ? "Hidden from students" : "Now shown to students"); }
        if (b.dataset.del) {
          if (!(await confirmBox("Delete this item?", `"${item.title}" and its file will be removed. Students who bought it lose access. This can't be undone.`, "Delete", true))) return;
          await api.deleteItem(id); toast("Deleted");
        }
        if (b.dataset.up || b.dataset.down) {
          const list = items.filter((i) => (i.section_id ?? null) === (item.section_id ?? null));
          const k = list.indexOf(item), j = b.dataset.up ? k - 1 : k + 1; if (j < 0 || j >= list.length) return;
          [list[k], list[j]] = [list[j], list[k]];
          await api.saveOrder(list.map((x, n) => ({ id: x.id, sort: n + 1, section_id: x.section_id ?? null })));
        }
        await refresh(); itemsPane();
      } catch (err) { toast(err.message, 4000); }
    };
  }

  // ---------- mock test file reading ----------
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    text = text.replace(/^﻿/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  const nl2br = (t) => esc(t).replace(/\n/g, "<br>");
  function mockFromCSV(text) {
    const rows = parseCSV(text); if (rows.length < 2) throw new Error("The CSV file has no questions.");
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const col = (names) => head.findIndex((h) => names.includes(h));
    const C = { sec: col(["section"]), q: col(["question"]), a: col(["option a", "a"]), b: col(["option b", "b"]), c: col(["option c", "c"]), d: col(["option d", "d"]), ans: col(["answer", "correct"]), exp: col(["explanation", "solution"]), topic: col(["topic"]) };
    ["q", "a", "b", "c", "d", "ans"].forEach((k) => { if (C[k] < 0) throw new Error("The CSV needs these columns: Section, Question, Option A, Option B, Option C, Option D, Answer, Explanation. Download the template to see the layout."); });
    const secNames = [], qs = [];
    rows.slice(1).forEach((r, n) => {
      const name = (C.sec >= 0 ? r[C.sec] : "").trim() || "General";
      if (!secNames.includes(name)) secNames.push(name);
      const ans = String(r[C.ans] || "").trim().toUpperCase();
      const a = "ABCD".indexOf(ans.charAt(0)) >= 0 ? "ABCD".indexOf(ans.charAt(0)) : Number(ans) - 1;
      if (!(a >= 0 && a <= 3)) throw new Error(`Row ${n + 2}: the Answer must be A, B, C or D.`);
      qs.push({ s: String.fromCharCode(65 + secNames.indexOf(name)), t: C.topic >= 0 ? (r[C.topic] || "").trim() : name, q: nl2br(r[C.q]), o: [r[C.a], r[C.b], r[C.c], r[C.d]].map((x) => nl2br(String(x || "").trim())), a, e: nl2br(C.exp >= 0 ? r[C.exp] || "" : ""), f: null, p: null });
    });
    if (secNames.length > 26) throw new Error("Too many different sections (26 at most).");
    return { data: { sections: secNames.map((nm, i) => [String.fromCharCode(65 + i), nm]), qs } };
  }
  function mockFromHTML(text) {
    const line = text.split("\n").find((l) => l.startsWith("const DATA = "));
    if (!line) throw new Error("This test file is in an older format I can't read here. Use the Excel (CSV) template instead, or ask for it to be converted.");
    const data = JSON.parse(line.slice("const DATA = ".length).replace(/;\s*$/, ""));
    const ex = (text.match(/const EXAM = \{([\s\S]*?)\};/) || [])[1] || "";
    const g = (k, num) => { const m = ex.match(new RegExp(k + ':\\s*' + (num ? '([\\d.]+)' : '"([^"]*)"'))); return m ? (num ? Number(m[1]) : m[1]) : undefined; };
    return { data, exam: { title: g("title"), test: g("test"), minutes: g("minutes", 1), plus: g("plus", 1), minus: g("minus", 1) } };
  }
  function checkMock(m) {
    const d = m.data;
    if (!d || !Array.isArray(d.qs) || !d.qs.length) throw new Error("No questions found in this file.");
    if (!Array.isArray(d.sections) || !d.sections.length) {
      const codes = [...new Set(d.qs.map((q) => q.s || "A"))]; d.sections = codes.map((c) => [c, "Section " + c]); d.qs.forEach((q) => (q.s = q.s || "A"));
    }
    d.qs.forEach((q, i) => { if (!q.q || !Array.isArray(q.o) || q.o.length < 2 || typeof q.a !== "number") throw new Error(`Question ${i + 1} is incomplete.`); });
    return m;
  }
  async function readMockFile(file) {
    const text = await file.text();
    const n = file.name.toLowerCase();
    if (n.endsWith(".csv")) return checkMock(mockFromCSV(text));
    if (n.endsWith(".json")) { const j = JSON.parse(text); return checkMock(j.qs ? { data: j } : { data: j.data, exam: j.exam }); }
    if (n.endsWith(".html") || n.endsWith(".htm")) return checkMock(mockFromHTML(text));
    // Tablets and phones may save a downloaded file as .txt or with no extension, so look at what is inside.
    const t = text.replace(/^\uFEFF/, "").trim();
    if (/<html|<script|const\s+DATA\s*=/i.test(t)) return checkMock(mockFromHTML(text));
    if (t.startsWith("{") || t.startsWith("[")) { const j = JSON.parse(t); return checkMock(j.qs ? { data: j } : { data: j.data, exam: j.exam }); }
    if (t.includes(",")) return checkMock(mockFromCSV(text));
    throw new Error("Choose a .csv (from Excel), .html or .json file.");
  }
  function downloadText(name, text, type) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const CSV_TEMPLATE = "﻿Section,Question,Option A,Option B,Option C,Option D,Answer,Explanation,Topic\n" +
    'Odisha GK,Which river is called the Sorrow of Odisha?,Brahmani,Mahanadi,Baitarani,Subarnarekha,B,"The Mahanadi caused frequent floods before the Hirakud Dam.",Rivers\n' +
    "Reasoning,\"Find the next number: 2, 6, 12, 20, ?\",28,30,32,36,B,Differences are 4 6 8 so the next is 10.,Series\n";

  // ---------- add / edit form ----------
  async function itemForm(item) {
    const isNew = !item;
    item = item || { kind: "notes", exams: [], price: 0, published: false, allow_download: true, section_id: sections[0]?.id ?? null, description: "" };
    const mock = !isNew && item.kind === "mock" ? await api.getMock(item.id).catch(() => null) : null;
    const bundle = !isNew && item.kind === "bundle" ? await api.getBundle(item.id) : [];
    let newFile = null, newMock = null;
    pane().innerHTML = `<form class="panel" id="f" style="max-width:820px">
      <h2>${isNew ? "Add new item" : "Edit item"}</h2>
      <div class="field"><label for="i-title">Title</label><input id="i-title" required maxlength="160" value="${esc(item.title || "")}" placeholder="e.g. SSB Librarian 2026 – PYQs Booklet"></div>
      <div class="row2">
        <div class="field"><label for="i-kind">Type</label><select id="i-kind">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}" ${k === item.kind ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="field"><label for="i-sec">Section on the home page</label><select id="i-sec"><option value="">No section</option>${sections.map((s) => `<option value="${s.id}" ${s.id === item.section_id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
      </div>
      <div class="field"><span style="font-weight:600;font-size:14px">Exams</span><div class="exam-picks">${(site.exams || []).map((e) => `<label class="check"><input type="checkbox" name="exam" value="${esc(e)}" ${(item.exams || []).includes(e) ? "checked" : ""}>${esc(e)}</label>`).join("")}</div></div>
      ${recsOK && multiOK ? `<div class="field"><span style="font-weight:600;font-size:14px">Show on these recruitment pages (tick one or more, optional)</span>${recChecks(recIds(item))}<small class="muted">For a common paper like GK or General English, tick every recruitment it suits. You upload it once.</small></div>`
        : recsOK ? `<div class="field"><label for="i-rec">Recruitment (optional)</label>${recSelect("i-rec", item.recruitment_id)}<small class="muted">Shows this item on that recruitment's page, e.g. OAVS · PGT. Add recruitments in the Recruitments tab.</small></div>` : ""}
      ${subjOK ? subjectFields(item) : ""}
      <div class="row2">
        <div class="field"><label for="i-price">Price in ₹ (0 = free)</label><input id="i-price" type="number" min="0" step="1" inputmode="numeric" value="${Number(item.price) || 0}"></div>
        <div class="field"><label for="i-mrp">Cut price in ₹ (optional, shown struck out)</label><input id="i-mrp" type="number" min="0" step="1" inputmode="numeric" value="${item.mrp || ""}"></div>
        <div class="field"><label for="i-badge">Badge (optional)</label><input id="i-badge" maxlength="20" value="${esc(item.badge || "")}" placeholder="New, Bestseller…"></div>
      </div>
      <div class="field"><label for="i-desc">Description for students</label><textarea id="i-desc" maxlength="4000">${esc(item.description || "")}</textarea></div>

      <div class="field kind-pdf"><span style="font-weight:600;font-size:14px">PDF file</span>
        <div class="drop"><p class="muted small" style="margin:0 0 8px" id="pdf-now">${item.file_name ? "Current file: " + esc(item.file_name) : "No file yet"}</p>
        <input id="i-file" type="file" accept="application/pdf,.pdf" aria-label="Choose PDF file"></div></div>
      <div class="row2 kind-pdf">
        <div class="field"><label for="i-pages">Number of pages (optional)</label><input id="i-pages" type="number" min="1" value="${item.pages || ""}"></div>
        <div class="field" style="align-self:end"><label class="check"><input id="i-dl" type="checkbox" ${item.allow_download !== false ? "checked" : ""}>Students can download the PDF</label></div>
      </div>

      <div class="kind-mock">
        <div class="field"><span style="font-weight:600;font-size:14px">Questions</span>
          <div class="drop"><p class="muted small" style="margin:0 0 8px" id="mock-now">${mock ? `Current test: ${mock.data.qs.length} questions in ${mock.data.sections.length} sections` : "No questions yet"}</p>
          <input id="i-mock" type="file" aria-label="Choose questions file">
          <p class="muted small" style="margin:8px 0 0">Make the questions in Excel and save as <b>CSV UTF-8</b>, or upload one of your existing GES mock test .html files. <button class="btn sm" type="button" id="tpl">Download Excel template</button></p></div></div>
        <div class="row2">
          <div class="field"><label for="m-test">Test name</label><input id="m-test" maxlength="80" value="${esc(mock?.exam?.test || "Mock Test - 1")}"></div>
          <div class="field"><label for="m-min">Time (minutes)</label><input id="m-min" type="number" min="1" value="${mock?.exam?.minutes || 60}"></div>
          <div class="field"><label for="m-plus">Marks for correct</label><input id="m-plus" type="number" step="0.01" min="0" value="${mock?.exam?.plus ?? 1}"></div>
          <div class="field"><label for="m-minus">Minus for wrong (0 = none)</label><input id="m-minus" type="number" step="0.01" min="0" value="${mock?.exam?.minus ?? 0.25}"></div>
        </div>
        <div class="row2">
          <div class="field"><label for="m-login">Test Login ID (students type this)</label><input id="m-login" maxlength="40" value="${esc(mock?.cbt_login || "GES2026")}"></div>
          <div class="field"><label for="m-pw">Test Password (students type this)</label><input id="m-pw" maxlength="40" value="${esc(mock?.cbt_password || "ges2026")}"></div>
        </div>
        <p class="muted small">The Login ID and Password show on the test page only to students who have access. The password box on the test screen is empty, so students type it.</p>
      </div>

      <div class="field kind-link"><label for="i-url">Link address (https://…)</label><input id="i-url" type="url" value="${esc(item.external_url || "")}" placeholder="https://"></div>

      <div class="field kind-bundle"><span style="font-weight:600;font-size:14px">This package unlocks <span class="muted small" id="inc-n"></span></span>
        <input id="inc-q" type="search" placeholder="Type to find items, e.g. Compulsory, PGT, Pedagogy" style="margin:6px 0">
        <div class="panel" id="inc-box" style="max-height:280px;overflow:auto;padding:10px">${items.filter((i) => i.kind !== "bundle" && i.id !== item.id).map((i) => `<label class="check" style="margin:6px 0"><input type="checkbox" name="inc" value="${esc(i.id)}" ${bundle.includes(i.id) ? "checked" : ""}>${esc(i.title)} <span class="muted small">&nbsp;${esc(rupee(i.price))}</span></label>`).join("") || '<p class="muted">Add some items first.</p>'}</div></div>

      <div class="field"><label class="check"><input id="i-pub" type="checkbox" ${item.published ? "checked" : ""}>Show this to students now</label>
        <label class="check"><input id="i-feat" type="checkbox" ${item.featured ? "checked" : ""}>Featured (keep near the top)</label></div>
      <div id="fmsg"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="submit" id="save">Save</button><button class="btn" type="button" id="cancel">Cancel</button></div>
    </form>`;
    const f = $("#f");
    const filt = (q, box, sel) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); box.querySelectorAll(sel).forEach((l) => { l.style.display = w.every((x) => l.textContent.toLowerCase().includes(x)) ? "" : "none"; }); };
    const incN = () => { const n = f.querySelectorAll('input[name="inc"]:checked').length; const el = $("#inc-n"); if (el) el.textContent = n ? "(" + n + " ticked)" : ""; };
    if ($("#inc-q")) { $("#inc-q").oninput = (e) => filt(e.target.value, $("#inc-box"), "label"); $("#inc-box").onchange = incN; incN(); }
    if ($("#rec-q")) $("#rec-q").oninput = (e) => { filt(e.target.value, $("#rec-box"), "label"); $("#rec-box").querySelectorAll(".rec-grp").forEach((g) => { g.style.display = [...g.querySelectorAll("label")].some((l) => l.style.display !== "none") ? "" : "none"; }); };
    const showKind = () => { const k = $("#i-kind").value; f.querySelectorAll(".kind-pdf").forEach((el) => el.classList.toggle("hide", !["notes", "pyq", "material"].includes(k))); f.querySelector(".kind-mock").classList.toggle("hide", k !== "mock"); f.querySelector(".kind-link").classList.toggle("hide", k !== "link"); f.querySelector(".kind-bundle").classList.toggle("hide", k !== "bundle"); };
    showKind(); $("#i-kind").onchange = () => { showKind(); const pt = $("#i-part"); if (pt && !pt.dataset.touched && GES.partOf) pt.value = GES.partOf({ kind: $("#i-kind").value }); };
    if ($("#i-part")) $("#i-part").onchange = (e) => { e.target.dataset.touched = "1"; };
    $("#cancel").onclick = () => itemsPane();
    $("#tpl").onclick = () => downloadText("GES-mock-test-template.csv", CSV_TEMPLATE, "text/csv;charset=utf-8");
    $("#i-file").onchange = (e) => { newFile = e.target.files[0] || null; if (newFile) $("#pdf-now").textContent = "New file: " + newFile.name + " (" + Math.round(newFile.size / 1024) + " KB)"; };
    $("#i-mock").onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        newMock = await readMockFile(file);
        $("#mock-now").textContent = `Read ${newMock.data.qs.length} questions in ${newMock.data.sections.length} sections: ${newMock.data.sections.map((s) => s[1]).join(", ")}`;
        const ex = newMock.exam || {};
        if (ex.test) $("#m-test").value = ex.test; if (ex.minutes) $("#m-min").value = ex.minutes;
        if (ex.plus != null) $("#m-plus").value = ex.plus; if (ex.minus != null) $("#m-minus").value = ex.minus;
        if (!$("#i-title").value && ex.title) $("#i-title").value = ex.title + (ex.test ? " – " + ex.test : "");
      } catch (err) { newMock = null; $("#mock-now").innerHTML = `<span style="color:var(--bad)">${esc(err.message)}</span>`; e.target.value = ""; }
    };
    f.onsubmit = async (e) => {
      e.preventDefault(); const btn = $("#save"); btn.disabled = true; $("#fmsg").innerHTML = "";
      try {
        const kind = $("#i-kind").value;
        const row = {
          title: $("#i-title").value.trim(), kind, section_id: $("#i-sec").value ? Number($("#i-sec").value) : null,
          exams: [...f.querySelectorAll('input[name="exam"]:checked')].map((x) => x.value),
          price: Math.max(0, Math.round(Number($("#i-price").value) || 0)), mrp: $("#i-mrp").value ? Math.round(Number($("#i-mrp").value)) : null,
          badge: $("#i-badge").value.trim() || null, description: $("#i-desc").value,
          pages: $("#i-pages").value ? Number($("#i-pages").value) : null, allow_download: $("#i-dl").checked,
          external_url: $("#i-url").value.trim() || null, published: $("#i-pub").checked, featured: $("#i-feat").checked
        };
        if (recsOK && multiOK) {
          const ids = [...f.querySelectorAll('input[name="rec"]:checked')].map((x) => x.value);
          row.recruitment_ids = ids; row.recruitment_id = ids[0] || null;
          ids.forEach((id) => { const rec = recs.find((r) => r.id === id); if (rec && !row.exams.includes(rec.exam)) row.exams.push(rec.exam); });
        } else if (recsOK) {
          row.recruitment_id = $("#i-rec").value || null;
          const rec = recs.find((r) => r.id === row.recruitment_id);
          if (rec && !row.exams.includes(rec.exam)) row.exams.push(rec.exam);
        }
        if (subjOK) { row.subject = $("#i-subj").value || null; row.subject_part = $("#i-part").value || null; }
        if (!row.title) throw new Error("Please add a title.");
        if (kind === "link" && row.external_url && !/^https?:\/\//i.test(row.external_url)) throw new Error("The link must start with https://");
        if (newFile) {
          if (!/pdf$/i.test(newFile.type) && !/\.pdf$/i.test(newFile.name)) throw new Error("Only PDF files can be uploaded.");
          if (newFile.size > 50 * 1024 * 1024) throw new Error("The PDF is larger than 50 MB. Please compress it first.");
          btn.textContent = "Uploading PDF…";
          const up = await api.uploadFile(newFile); row.file_path = up.path; row.file_name = up.name;
        }
        if (kind === "mock" && !newMock && !mock && row.published) throw new Error("Upload the questions file before showing this test to students.");
        if (!isNew) row.id = item.id;
        btn.textContent = "Saving…";
        const saved = await api.saveItem(row);
        if (kind === "mock" && (newMock || mock)) {
          await api.saveMock(saved.id, {
            data: newMock ? newMock.data : mock.data,
            exam: { title: (newMock?.exam?.title) || mock?.exam?.title || row.title, test: $("#m-test").value.trim() || "Mock Test", minutes: Number($("#m-min").value) || 60, plus: Number($("#m-plus").value) || 1, minus: Number($("#m-minus").value) || 0 },
            cbt_login: $("#m-login").value.trim() || "GES2026", cbt_password: $("#m-pw").value || "ges2026"
          });
        }
        try { sessionStorage.removeItem("ges-haspk"); } catch (e) {}
        if (kind === "bundle") await api.setBundle(saved.id, [...f.querySelectorAll('input[name="inc"]:checked')].map((x) => x.value));
        toast("Saved"); await refresh(); itemsPane();
      } catch (err) { $("#fmsg").innerHTML = `<div class="msg bad">${esc(err.message)}</div>`; btn.disabled = false; btn.textContent = "Save"; }
    };
    $("#i-title").focus();
  }

  // ---------------- Sections ----------------
  function sectionsPane() {
    pane().innerHTML = `<section class="panel" style="max-width:720px"><h2 style="font-size:19px">Sections on the home page</h2>
      <p class="muted small">Students see your items grouped under these headings, in this order.</p>
      ${sections.map((s, k) => `<div class="adm-row"><input value="${esc(s.name)}" data-name="${s.id}" aria-label="Section name" style="flex:1 1 220px">
        <button class="btn sm" data-up="${s.id}" ${k === 0 ? "disabled" : ""} aria-label="Move up">↑</button><button class="btn sm" data-down="${s.id}" ${k === sections.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
        <button class="btn sm" data-save="${s.id}">Rename</button><button class="btn sm danger" data-del="${s.id}">Delete</button></div>`).join("")}
      <form id="ns" style="display:flex;gap:8px;margin-top:14px"><input id="ns-name" placeholder="New section, e.g. SSB Librarian" required aria-label="New section name"><button class="btn primary" type="submit">Add</button></form></section>`;
    $("#ns").onsubmit = async (e) => { e.preventDefault(); try { await api.saveSection({ name: $("#ns-name").value.trim(), sort: sections.length + 1 }); await refresh(); sectionsPane(); } catch (err) { toast(err.message, 4000); } };
    pane().onclick = async (e) => {
      const b = e.target.closest("button[data-up],button[data-down],button[data-save],button[data-del]"); if (!b) return;
      const id = Number(b.dataset.up || b.dataset.down || b.dataset.save || b.dataset.del); const s = sections.find((x) => x.id === id);
      try {
        if (b.dataset.save) await api.saveSection({ id, name: pane().querySelector(`[data-name="${id}"]`).value.trim(), sort: s.sort });
        if (b.dataset.del) { if (!(await confirmBox("Delete this section?", `Items in "${s.name}" stay, but move to "No section".`, "Delete", true))) return; await api.deleteSection(id); }
        if (b.dataset.up || b.dataset.down) {
          const k = sections.indexOf(s), j = b.dataset.up ? k - 1 : k + 1; const list = sections.slice(); [list[k], list[j]] = [list[j], list[k]];
          for (let n = 0; n < list.length; n++) await api.saveSection({ id: list[n].id, name: list[n].name, sort: n + 1 });
        }
        toast("Saved"); await refresh(); sectionsPane();
      } catch (err) { toast(err.message, 4000); }
    };
  }

  // ---------------- Recruitments ----------------
  function recruitmentsPane() {
    if (!recsOK) { pane().innerHTML = '<div class="msg bad">Recruitments are not switched on yet. Run the recruitments step in Supabase (SQL Editor) once, then open this tab again.</div>'; return; }
    const ex = examOrder();
    pane().innerHTML = `<div style="margin-bottom:12px"><button class="btn primary" id="nr">Add a recruitment</button></div>
      <p class="muted small">Students tap an exam on the home page, then a recruitment, and see its updates, mock tests, PYQs and notes. Use ↑ ↓ to set the order, for example UGC NET Paper 1 first, then subjects.</p>
      ${ex.map((e) => { const list = recs.filter((r) => r.exam === e); return `<section class="panel" style="margin-bottom:14px"><h2 style="font-size:19px">${esc(e)}</h2>
        ${list.length ? list.map((r, k) => `<div class="adm-row"><div class="t">${esc(r.name)}<small>${((n) => n + (n === 1 ? " item" : " items"))(items.filter((i) => recIds(i).includes(r.id)).length)}</small></div>
          <span class="tag ${r.published !== false ? "ok" : "bad"}">${r.published !== false ? "Shown" : "Hidden"}</span>
          <button class="btn sm" data-up="${esc(r.id)}" ${k === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
          <button class="btn sm" data-down="${esc(r.id)}" ${k === list.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
          <button class="btn sm" data-edit="${esc(r.id)}">Edit</button>
          <a class="btn sm" href="${esc(GES.recUrl(r))}">View</a>
          <button class="btn sm danger" data-del="${esc(r.id)}">Delete</button></div>`).join("") : '<p class="muted">None yet</p>'}</section>`; }).join("")}`;
    $("#nr").onclick = () => recForm(null);
    pane().onclick = async (e) => {
      const b = e.target.closest("button[data-up],button[data-down],button[data-edit],button[data-del]"); if (!b) return;
      const id = b.dataset.up || b.dataset.down || b.dataset.edit || b.dataset.del; const r = recs.find((x) => x.id === id); if (!r) return;
      try {
        if (b.dataset.edit) return recForm(r);
        if (b.dataset.del) { if (!(await confirmBox("Delete this recruitment?", `"${r.exam} · ${r.name}" is removed. Its items and updates stay on the site.`, "Delete", true))) return; await api.deleteRecruitment(id); }
        if (b.dataset.up || b.dataset.down) {
          const list = recs.filter((x) => x.exam === r.exam); const k = list.indexOf(r), j = b.dataset.up ? k - 1 : k + 1; if (j < 0 || j >= list.length) return;
          [list[k], list[j]] = [list[j], list[k]];
          for (let n = 0; n < list.length; n++) await api.saveRecruitment({ id: list[n].id, sort: n + 1 });
        }
        toast("Saved"); await refresh(); recruitmentsPane();
      } catch (err) { toast(err.message, 4000); }
    };
  }
  function recForm(r) {
    const isNew = !r; r = r || { exam: (site.exams || [])[0] || "", published: true };
    pane().innerHTML = `<form class="panel" id="rf" style="max-width:760px"><h2>${isNew ? "Add a recruitment" : "Edit recruitment"}</h2>
      <div class="row2"><div class="field"><label for="r-exam">Exam</label><select id="r-exam">${examOrder().map((e) => `<option value="${esc(e)}" ${e === r.exam ? "selected" : ""}>${esc(e)}</option>`).join("")}</select></div>
        <div class="field"><label for="r-name">Recruitment or paper name</label><input id="r-name" required maxlength="120" value="${esc(r.name || "")}" placeholder="e.g. PGT, TGT, Lecturer, Paper 1 (Compulsory)"></div></div>
      <div class="field"><label for="r-about">Short details for students (optional)</label><textarea id="r-about" maxlength="3000" placeholder="Posts, exam pattern, who can apply…">${esc(r.about || "")}</textarea></div>
      <div class="field"><label for="r-link">Official link (optional)</label><input id="r-link" type="url" value="${esc(r.official_link || "")}" placeholder="https://"></div>
      <h3 style="font-size:17px;margin:18px 0 4px">Details students see on this recruitment's page</h3>
      <p class="muted small" style="margin:0 0 8px">All optional. Start a line with # for a small heading, with - for a bullet point, or write a table with | between columns (first row is the heading), e.g. | Subject | B.Ed required |</p>
      <div class="field"><label for="r-subj">Subjects on this page (optional, one per line)</label><textarea id="r-subj" maxlength="2000" style="min-height:90px" placeholder="Botany&#10;Chemistry&#10;Physics">${esc(r.subjects || "")}</textarea><small class="muted">Each subject gets its own section with theory notes, PYQs, practice sets, mock tests and its package. Then pick the subject when you add an item.</small></div>
      <div class="field"><label for="r-status">Current status (shows in a box at the top)</label><textarea id="r-status" maxlength="1500" style="min-height:70px" placeholder="e.g. Court case going on. Next hearing: 5 January 2027.">${esc(r.status_note || "")}</textarea></div>
      <div class="field"><label for="r-elig">Eligibility</label><textarea id="r-elig" maxlength="8000" style="min-height:160px" placeholder="# Who can apply&#10;- Master's degree with 50% marks&#10;# Age&#10;- 21 to 38 years">${esc(r.eligibility || "")}</textarea></div>
      <div class="field"><label for="r-sel">Selection process</label><textarea id="r-sel" maxlength="8000" style="min-height:140px" placeholder="- Written test: 100 questions, 150 marks">${esc(r.selection || "")}</textarea></div>
      <div class="field"><label for="r-syl">Syllabus</label><textarea id="r-syl" maxlength="20000" style="min-height:140px" placeholder="# Paper I&#10;- General English (50 marks)">${esc(r.syllabus || "")}</textarea></div>
      <div class="field"><label for="r-cut">Cut-off marks</label><textarea id="r-cut" maxlength="20000" style="min-height:140px" placeholder="# Last recruitment&#10;| Subject | UR | SEBC | SC | ST |">${esc(r.cutoff || "")}</textarea></div>
      <div class="field"><label for="r-time">Timeline (one line each: year | what happened)</label><textarea id="r-time" maxlength="5000" style="min-height:110px" placeholder="2018 | Advertisement No. 003/2018&#10;2024 | Advertisement No. 04/2024, 786 posts">${esc(r.timeline || "")}</textarea></div>
      <div class="row2"><div class="field"><label for="r-src">Source (e.g. OAVS Advt. No. 1/2026)</label><input id="r-src" maxlength="200" value="${esc(r.source_name || "")}"></div>
        <div class="field"><label for="r-chk">Checked on</label><input id="r-chk" type="date" value="${esc(r.checked_on || "")}"></div></div>
      <div class="field"><label for="r-srcl">Link to the official advertisement (optional)</label><input id="r-srcl" type="url" value="${esc(r.source_link || "")}" placeholder="https://"></div>
      <div class="field"><label class="check"><input id="r-pub" type="checkbox" ${r.published !== false ? "checked" : ""}>Show to students</label></div>
      <div id="rmsg"></div><div style="display:flex;gap:8px"><button class="btn primary" type="submit">${isNew ? "Add" : "Save"}</button><button class="btn" type="button" id="rc">Cancel</button></div></form>`;
    if (!sylOK && $("#r-syl")) $("#r-syl").closest(".field").remove();
    if (!cutOK && $("#r-cut")) $("#r-cut").closest(".field").remove();
    if (!subjOK && $("#r-subj")) $("#r-subj").closest(".field").remove();
    if (!detailsOK) { $("#rf").querySelectorAll("#r-status,#r-elig,#r-sel,#r-time,#r-src,#r-chk,#r-srcl").forEach((el) => el.closest(".field").remove()); const h = [...$("#rf").querySelectorAll("h3")].find((x) => /Details students see/.test(x.textContent)); if (h) { h.nextElementSibling.textContent = "Eligibility, selection process and timeline are not switched on yet. Run the eligibility step in Supabase (SQL Editor) once."; } }
    $("#rc").onclick = recruitmentsPane;
    $("#rf").onsubmit = async (e) => {
      e.preventDefault();
      const link = $("#r-link").value.trim(); const exam = $("#r-exam").value;
      try {
        if (!$("#r-name").value.trim()) throw new Error("Please add a name.");
        if (link && !/^https?:\/\//i.test(link)) throw new Error("The link must start with https://");
        const srcl = $("#r-srcl").value.trim();
        if (srcl && !/^https?:\/\//i.test(srcl)) throw new Error("The advertisement link must start with https://");
        const row = { exam, name: $("#r-name").value.trim(), about: $("#r-about").value, official_link: link || null, published: $("#r-pub").checked };
        if (detailsOK) Object.assign(row, { status_note: $("#r-status").value.trim(), eligibility: $("#r-elig").value, selection: $("#r-sel").value, timeline: $("#r-time").value, source_name: $("#r-src").value.trim(), source_link: srcl || null, checked_on: $("#r-chk").value || null }); if (sylOK) row.syllabus = $("#r-syl").value; if (cutOK) row.cutoff = $("#r-cut").value; if (subjOK) row.subjects = $("#r-subj").value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).join("\n");
        if (isNew) row.sort = recs.filter((x) => x.exam === exam).length + 1; else { row.id = r.id; if (exam !== r.exam) row.sort = recs.filter((x) => x.exam === exam).length + 1; }
        await api.saveRecruitment(row); toast("Saved"); await refresh(); recruitmentsPane();
      } catch (err) { $("#rmsg").innerHTML = `<div class="msg bad">${esc(err.message)}</div>`; }
    };
    $("#r-name").focus();
  }

  // ---------------- Updates ----------------
  async function updatesPane() {
    const list = await api.listUpdates(true);
    pane().innerHTML = `<div style="margin-bottom:12px"><button class="btn primary" id="nu">Post a new update</button> <a class="btn" href="updates.html">See the updates page</a></div>
      <section class="panel">${list.length ? list.map((u) => `<div class="adm-row"><div class="t">${esc(u.title)}<small>${esc(CATS[u.category] || "News")} · posted ${esc(fmtDate(u.post_date))}${u.last_date ? " · last date " + esc(fmtDate(u.last_date)) : ""}${u.pinned ? " · important" : ""}</small></div>
        <span class="tag ${u.published ? "ok" : "bad"}">${u.published ? "Shown" : "Hidden"}</span>
        <button class="btn sm" data-edit="${esc(u.id)}">Edit</button><button class="btn sm danger" data-del="${esc(u.id)}">Delete</button></div>`).join("") : '<p class="muted">No updates yet.</p>'}</section>`;
    $("#nu").onclick = () => updateForm(null);
    pane().onclick = async (e) => {
      const b = e.target.closest("button[data-edit],button[data-del]"); if (!b) return;
      const u = list.find((x) => x.id === (b.dataset.edit || b.dataset.del));
      if (b.dataset.edit) return updateForm(u);
      if (await confirmBox("Delete this update?", u.title, "Delete", true)) { try { await api.deleteUpdate(u.id); toast("Deleted"); updatesPane(); } catch (err) { toast(err.message, 4000); } }
    };
  }
  function updateForm(u) {
    const isNew = !u; u = u || { category: "upcoming", post_date: today(), published: true };
    pane().innerHTML = `<form class="panel" id="uf" style="max-width:760px"><h2>${isNew ? "Post a new update" : "Edit update"}</h2>
      <div class="row2"><div class="field"><label for="u-cat">Type of update</label><select id="u-cat">${Object.entries(CATS).map(([k, t]) => `<option value="${k}" ${k === u.category ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="field"><label for="u-date">Date posted</label><input id="u-date" type="date" value="${esc(u.post_date || today())}"></div>
        <div class="field"><label for="u-last">Last date to apply (optional)</label><input id="u-last" type="date" value="${esc(u.last_date || "")}"></div></div>
      ${recsOK ? `<div class="field"><label for="u-rec">Recruitment (optional)</label>${recSelect("u-rec", u.recruitment_id)}<small class="muted">Shows this update on that recruitment's page too.</small></div>` : ""}
      <div class="field"><label for="u-title">Headline</label><input id="u-title" required maxlength="200" value="${esc(u.title || "")}" placeholder="e.g. OSSC CGL 2027 notification out: 450 posts"></div>
      <div class="field"><label for="u-body">Details for students</label><textarea id="u-body" maxlength="6000" placeholder="Posts, eligibility, fee, exam date, how to apply…">${esc(u.body || "")}</textarea></div>
      <div class="field"><label for="u-link">Official notice link (optional)</label><input id="u-link" type="url" value="${esc(u.link || "")}" placeholder="https://"></div>
      <div class="field"><label class="check"><input id="u-pin" type="checkbox" ${u.pinned ? "checked" : ""}>Mark as important (stays on top)</label><label class="check"><input id="u-pub" type="checkbox" ${u.published !== false ? "checked" : ""}>Show to students</label></div>
      <div id="umsg"></div><div style="display:flex;gap:8px"><button class="btn primary" type="submit">${isNew ? "Post update" : "Save"}</button><button class="btn" type="button" id="uc">Cancel</button></div></form>`;
    $("#uc").onclick = updatesPane;
    $("#uf").onsubmit = async (e) => {
      e.preventDefault();
      const link = $("#u-link").value.trim();
      try {
        if (link && !/^https?:\/\//i.test(link)) throw new Error("The link must start with https://");
        const row = { id: isNew ? undefined : u.id, category: $("#u-cat").value, title: $("#u-title").value.trim(), body: $("#u-body").value, link: link || null, post_date: $("#u-date").value || today(), last_date: $("#u-last").value || null, pinned: $("#u-pin").checked, published: $("#u-pub").checked };
        if (recsOK) row.recruitment_id = $("#u-rec").value || null;
        await api.saveUpdate(row);
        toast("Saved"); updatesPane();
      } catch (err) { $("#umsg").innerHTML = `<div class="msg bad">${esc(err.message)}</div>`; }
    };
  }

  // ---------------- Students & payments ----------------
  async function studentsPane() {
    const [pays, studs] = await Promise.all([api.adminPurchases(), api.adminStudents()]);
    const paid = pays.filter((p) => p.source === "razorpay");
    const total = paid.reduce((a, p) => a + Number(p.amount || 0), 0);
    pane().innerHTML = `<div class="row2" style="margin-bottom:14px">
        <div class="panel"><div class="muted small">Students with an account</div><div class="price">${studs.length}</div></div>
        <div class="panel"><div class="muted small">Online payments</div><div class="price">${paid.length}</div></div>
        <div class="panel"><div class="muted small">Received online</div><div class="price">${rupee(total)}</div></div></div>
      <section class="panel" style="margin-bottom:14px"><h2 style="font-size:19px">Give access by hand</h2>
        <p class="muted small">For a student who paid you directly (UPI, cash) or as a gift. The student must create an account first.</p>
        <form id="g" class="row2"><div class="field"><label for="g-e">Student's email</label><input id="g-e" type="email" required></div>
          <div class="field"><label for="g-i">Item</label><select id="g-i">${items.filter((i) => Number(i.price) > 0).map((i) => `<option value="${esc(i.id)}">${esc(i.title)}</option>`).join("")}</select></div>
          <div class="field"><label for="g-n">Note (optional)</label><input id="g-n" placeholder="Paid by UPI on 12 Dec"></div>
          <div class="field" style="align-self:end"><button class="btn primary" type="submit">Give access</button></div></form></section>
      <section class="panel"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><h2 style="font-size:19px;margin:0;flex:1">Who has access</h2>
        <input id="pf" type="search" placeholder="Search name, phone, email, payment ID" aria-label="Search payments" style="max-width:320px"><button class="btn sm" id="csv">Download list (CSV)</button></div>
        <div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Student</th><th>Item</th><th>Paid</th><th>Payment ID</th><th></th></tr></thead><tbody id="pt">
        ${pays.map((p) => `<tr data-text="${esc([p.name, p.phone, p.email, p.title, p.payment_id].join(" ").toLowerCase())}"><td>${esc(fmtDate(String(p.created_at).slice(0, 10)))}</td><td>${esc(p.name || "")}<br><span class="muted small">${esc(p.phone || "")} · ${esc(p.email || "")}</span></td><td>${esc(p.title || "")}</td><td>${p.source === "manual" ? "By hand" + (p.note ? "<br><span class='muted small'>" + esc(p.note) + "</span>" : "") : esc(rupee(p.amount))}</td><td>${esc(p.payment_id || "")}</td><td><button class="btn sm danger" data-rev="${esc(p.id)}">Remove</button></td></tr>`).join("") || '<tr><td colspan="6" class="muted">No purchases yet.</td></tr>'}</tbody></table></div></section>`;
    $("#g").onsubmit = async (e) => { e.preventDefault(); try { await api.grant($("#g-e").value, $("#g-i").value, $("#g-n").value.trim() || null); toast("Access given"); studentsPane(); } catch (err) { toast(err.message, 5000); } };
    $("#pf").oninput = (e) => { const w = e.target.value.toLowerCase(); pane().querySelectorAll("#pt tr[data-text]").forEach((r) => (r.style.display = r.dataset.text.includes(w) ? "" : "none")); };
    $("#csv").onclick = () => {
      const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
      downloadText("GES-students-payments.csv", "﻿" + ["Date,Name,Phone,Email,Item,Amount,Source,Payment ID,Note"].concat(pays.map((p) => [String(p.created_at).slice(0, 10), p.name, p.phone, p.email, p.title, p.amount, p.source, p.payment_id, p.note].map(q).join(","))).join("\n"), "text/csv;charset=utf-8");
    };
    pane().querySelector("tbody").onclick = async (e) => {
      const b = e.target.closest("[data-rev]"); if (!b) return;
      if (!(await confirmBox("Remove this access?", "The student will no longer be able to open this item. No money is refunded by this.", "Remove", true))) return;
      try { await api.revoke(isNaN(Number(b.dataset.rev)) ? b.dataset.rev : Number(b.dataset.rev)); toast("Removed"); studentsPane(); } catch (err) { toast(err.message, 4000); }
    };
  }

  // ---------------- Mock results (rank lists) ----------------
  let resDB = null;
  function resClient() {
    if (resDB) return resDB;
    const C = window.GES_CONFIG || {};
    if (!window.supabase || !C.SUPABASE_URL) return null;
    resDB = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
    return resDB;
  }
  const durTxt = (s) => Math.floor((+s || 0) / 60) + " min " + String((+s || 0) % 60).padStart(2, "0") + " s";
  async function resultsPane(itemId) {
    const db = resClient();
    if (!db) { pane().innerHTML = '<div class="msg bad">Results work only on the live website.</div>'; return; }
    const mocks = items.filter((i) => i.kind === "mock");
    if (!itemId) {
      const r = await db.from("mock_results").select("item_id");
      if (r.error) { pane().innerHTML = '<section class="panel"><h2 style="font-size:19px">Mock results</h2><p>Results are not switched on yet. Run the mock results step in Supabase (SQL Editor) once, then open this tab again.</p></section>'; return; }
      const cnt = {}; (r.data || []).forEach((x) => { cnt[x.item_id] = (cnt[x.item_id] || 0) + 1; });
      const list = mocks.slice().sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || String(a.title).localeCompare(String(b.title)));
      const total = (r.data || []).length;
      pane().innerHTML = `<section class="panel"><h2 style="font-size:19px;margin-top:0">Mock results</h2>
        <p class="muted">Each test has its own rank list. Only a student's first attempt counts. Total tests taken: <b>${total}</b></p>
        ${list.length ? `<div class="list">${list.map((i) => `<div class="row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)"><span>${esc(i.title)}</span><span style="display:flex;gap:10px;align-items:center;white-space:nowrap"><b>${cnt[i.id] || 0}</b><span class="muted small">students</span><button class="btn sm" data-res="${esc(i.id)}">See rank list</button></span></div>`).join("")}</div>` : '<p class="muted">No mock tests added yet.</p>'}</section>`;
      pane().querySelectorAll("[data-res]").forEach((b) => (b.onclick = () => resultsPane(b.dataset.res)));
      return;
    }
    const item = mocks.find((i) => i.id === itemId) || { title: "Mock test" };
    const r = await db.from("mock_results").select("*").eq("item_id", itemId).order("score", { ascending: false }).order("time_taken", { ascending: true });
    if (r.error) { pane().innerHTML = '<div class="msg bad">' + esc(r.error.message) + "</div>"; return; }
    const rows = r.data || [];
    const ids = [...new Set(rows.map((x) => x.user_id))];
    const prof = {};
    if (ids.length) { const p = await db.from("profiles").select("id,email,full_name,phone").in("id", ids); (p.data || []).forEach((x) => { prof[x.id] = x; }); }
    let rk = 0, prev = null;
    const body = rows.map((x, n) => { const key = x.score + "|" + x.time_taken; if (key !== prev) { rk = n + 1; prev = key; } const pf = prof[x.user_id] || {};
      return `<tr><td><b>${rk}</b></td><td>${esc(x.name || pf.full_name || "Candidate")}</td><td class="small">${esc(pf.email || "")}${pf.phone ? "<br>" + esc(pf.phone) : ""}</td><td><b>${+x.score}</b></td><td>${x.correct}</td><td>${x.wrong}</td><td>${durTxt(x.time_taken)}</td><td class="small">${esc(new Date(x.submitted_at).toLocaleString("en-IN"))}</td></tr>`; }).join("");
    pane().innerHTML = `<section class="panel"><p class="small"><a href="#results" id="res-back">← All tests</a></p><style>#pane .tbl th,#pane .tbl td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}</style><h2 style="font-size:19px">${esc(item.title)}</h2>
      <p class="muted"><b>${rows.length}</b> students took this test. Same marks: less time comes first.</p>
      ${rows.length ? `<div style="overflow-x:auto"><table class="tbl" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="text-align:left"><th>Rank</th><th>Name</th><th>Contact</th><th>Score</th><th>Right</th><th>Wrong</th><th>Time</th><th>Date</th></tr></thead><tbody>${body}</tbody></table></div>` : '<p class="muted">No student has taken this test yet.</p>'}</section>`;
    pane().querySelector("#res-back").onclick = (e) => { e.preventDefault(); resultsPane(); };
  }

  // ---------------- Visitors ----------------
  async function visitorsPane(days) {
    days = days || 30;
    let st;
    try { st = await api.visitStats(days); }
    catch (e) { pane().innerHTML = '<section class="panel"><h2 style="font-size:19px">Visitors</h2><p>Visitor counts are not switched on yet. Run the visitors step in Supabase (SQL Editor) once, then open this tab again.</p></section>'; return; }
    const pd = (n) => String(n).padStart(2, "0");
    const istDay = (ms) => { const d = new Date(ms + 5.5 * 36e5); return d.getUTCFullYear() + "-" + pd(d.getUTCMonth() + 1) + "-" + pd(d.getUTCDate()); };
    const byDay = new Map((st.daily || []).map((d) => [String(d.day).slice(0, 10), d]));
    const todayKey = istDay(Date.now());
    const sum = (n) => { let v = 0, w = 0; for (let i = 0; i < n; i++) { const d = byDay.get(istDay(Date.now() - i * 864e5)); if (d) { v += +d.visits; w += +d.visitors; } } return { v, w }; };
    const t = byDay.get(todayKey) || { visits: 0, visitors: 0 }, w7 = sum(7);
    const last = []; for (let i = 13; i >= 0; i--) { const k = istDay(Date.now() - i * 864e5); last.push({ k, d: byDay.get(k) || { visits: 0, visitors: 0 } }); }
    const max = Math.max(1, ...last.map((x) => +x.d.visits));
    const PAGE = { "index.html": "Home page", "item.html": "Item pages", "recruitment.html": "Recruitment pages", "updates.html": "Recruitment updates", "my.html": "My Library", "login.html": "Log in", "privacy.html": "Privacy", "terms.html": "Terms", "refund.html": "Refund and cancellation" };
    const refName = (r) => r.path === "item.html" ? ((items.find((i) => i.id === r.ref) || {}).title || "An item that was deleted")
      : r.path === "recruitment.html" ? (recName(r.ref) || "A recruitment that was deleted") : r.ref;
    const fmt = (k) => { const [y, m, d] = k.split("-"); return d + "/" + m; };
    pane().innerHTML = `<section class="panel">
      <div class="sec-title" style="margin-top:0"><h2 style="font-size:19px;margin:0">Visitors</h2>
        <span><button class="btn sm" data-days="7" ${days === 7 ? 'aria-pressed="true"' : ""}>7 days</button> <button class="btn sm" data-days="30" ${days === 30 ? 'aria-pressed="true"' : ""}>30 days</button> <button class="btn sm" data-days="90" ${days === 90 ? 'aria-pressed="true"' : ""}>90 days</button></span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0">
        <div class="panel" style="padding:12px"><div class="muted small">Today</div><div style="font:800 26px var(--display)">${+t.visitors}</div><div class="small">people, ${+t.visits} page opens</div></div>
        <div class="panel" style="padding:12px"><div class="muted small">Last 7 days</div><div style="font:800 26px var(--display)">${w7.v}</div><div class="small">page opens</div></div>
        <div class="panel" style="padding:12px"><div class="muted small">Last ${days} days</div><div style="font:800 26px var(--display)">${+st.total.visitors}</div><div class="small">people, ${+st.total.visits} page opens</div></div>
      </div>
      <h3 style="font-size:16px;margin:16px 0 6px">People each day (last 14 days)</h3>
      <div style="display:grid;gap:4px">${last.map((x) => `<div style="display:grid;grid-template-columns:48px 1fr 40px;gap:8px;align-items:center;font-size:14px"><span class="muted">${fmt(x.k)}</span><span style="background:var(--info-bg);border-radius:4px;height:14px;overflow:hidden"><span style="display:block;height:100%;width:${Math.round((+x.d.visits / max) * 100)}%;background:var(--navy-2)"></span></span><span style="text-align:right">${+x.d.visitors}</span></div>`).join("")}</div>
      <p class="muted small" style="margin-top:4px">The bar shows page opens; the number is people.</p>
      <h3 style="font-size:16px;margin:18px 0 6px">Most opened mock tests, notes and recruitments</h3>
      ${(st.refs || []).length ? `<div class="list">${st.refs.map((r) => `<div class="row" style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(refName(r))}</span><span class="muted small" style="white-space:nowrap">${+r.visitors} people · ${+r.visits} opens</span></div>`).join("")}</div>` : '<p class="muted">No item opened yet.</p>'}
      <h3 style="font-size:16px;margin:18px 0 6px">Most opened pages</h3>
      ${(st.pages || []).length ? st.pages.map((p) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(PAGE[p.path] || p.path)}</span><span class="muted small">${+p.visits} opens</span></div>`).join("") : '<p class="muted">No visits yet.</p>'}
      <p class="muted small" style="margin-top:12px">Counts are anonymous: no names or phone numbers. Each page is counted once per visit, and your own admin visits are not counted. Old mock test links that open outside this site are not counted.</p>
    </section>`;
    pane().querySelectorAll("[data-days]").forEach((b) => (b.onclick = () => visitorsPane(+b.dataset.days)));
  }

  // ---------------- Settings ----------------
  function settingsPane() {
    const s = site;
    pane().innerHTML = `<form class="panel" id="sf" style="max-width:760px"><h2 style="font-size:19px">Site settings</h2>
      <div class="field"><label for="s-ht">Home page headline</label><input id="s-ht" maxlength="120" value="${esc(s.hero_title)}"></div>
      <div class="field"><label for="s-hx">Line under the headline</label><textarea id="s-hx" maxlength="400" style="min-height:70px">${esc(s.hero_text)}</textarea></div>
      <div class="field"><label for="s-an">Announcement strip at the top (leave empty to hide)</label><input id="s-an" maxlength="200" value="${esc(s.announcement || "")}"></div>
      <div class="field"><label for="s-tk">News bar promotions (moving bar at the top of the home page)</label><textarea id="s-tk" maxlength="1200" style="min-height:90px" placeholder="One line each, for example:\nOAVS 2026 PGT mock test series is open\nSSB Lab Assistant group: join on WhatsApp | https://wa.me/919776188019">${esc(s.ticker_promos || "")}</textarea><small class="muted">One promotion per line. To add a link, put | and the link after it. The bar also shows your recruitment updates and anything you added in the last 14 days, with a blinking NEW.</small></div>
      <div class="field"><label class="check"><input id="s-tko" type="checkbox" ${s.ticker_off ? "checked" : ""}>Hide the news bar</label></div>
      <div class="row2"><div class="field"><label for="s-ph">Phone</label><input id="s-ph" value="${esc(s.phone)}"></div>
        <div class="field"><label for="s-wa">WhatsApp number with 91</label><input id="s-wa" value="${esc(s.whatsapp)}"></div></div>
      <div class="row2"><div class="field"><label for="s-yt">YouTube link</label><input id="s-yt" type="url" value="${esc(s.youtube || "")}"></div>
        <div class="field"><label for="s-tg">Telegram link</label><input id="s-tg" type="url" value="${esc(s.telegram || "")}"></div></div>
      <div class="field"><label for="s-ex">Exams (separate with commas)</label><input id="s-ex" value="${esc((s.exams || []).join(", "))}"></div>
      <div class="field"><label class="check"><input id="s-fl" type="checkbox" ${s.free_needs_login ? "checked" : ""}>Ask students to log in for free items too (helps you collect student contacts)</label></div>
      <button class="btn primary" type="submit">Save settings</button>
      ${GES.LIVE ? "" : ' <button class="btn danger" type="button" id="reset">Reset preview data</button>'}</form>`;
    $("#sf").onsubmit = async (e) => {
      e.preventDefault();
      const ns = Object.assign({}, site, { hero_title: $("#s-ht").value.trim(), hero_text: $("#s-hx").value.trim(), announcement: $("#s-an").value.trim(), phone: $("#s-ph").value.trim(), whatsapp: $("#s-wa").value.replace(/\D/g, ""), youtube: $("#s-yt").value.trim(), telegram: $("#s-tg").value.trim(), exams: $("#s-ex").value.split(",").map((x) => x.trim()).filter(Boolean), free_needs_login: $("#s-fl").checked, ticker_promos: $("#s-tk").value.trim(), ticker_off: $("#s-tko").checked });
      try { await api.saveSettings(ns); site = ns; toast("Settings saved"); } catch (err) { toast(err.message, 4000); }
    };
    const r = $("#reset"); if (r) r.onclick = async () => { if (await confirmBox("Reset the preview?", "This puts the sample data back and logs you out of the preview.", "Reset", true)) { await api.resetPreview(); location.href = "index.html"; } };
  }

  async function render() {
    shell('<p class="muted">Loading…</p>');
    try {
      if (tab === "items") itemsPane();
      else if (tab === "sections") sectionsPane();
      else if (tab === "recruitments") recruitmentsPane();
      else if (tab === "updates") await updatesPane();
      else if (tab === "students") await studentsPane();
      else if (tab === "visitors") await visitorsPane();
      else if (tab === "results") await resultsPane();
      else settingsPane();
    } catch (e) { pane().innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; }
  }

  (async () => {
    const r = await GES.layout("admin"); site = r.site;
    if (!r.me) { main.innerHTML = '<div class="empty"><h2>Admin login</h2><p>Log in with your admin account.</p><button class="btn primary" id="al">Log in</button></div>'; $("#al").onclick = () => GES.goLogin("admin.html"); return; }
    if (!r.me.isAdmin) { main.innerHTML = '<div class="empty"><h2>This page is only for the site admin</h2><p><a href="index.html">Go to the home page</a></p></div>'; return; }
    if (!TABS.some(([k]) => k === tab)) tab = "items";
    try { await refresh(); } catch (e) { main.innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; return; }
    render();
  })();
}
