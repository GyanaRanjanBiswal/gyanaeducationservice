/* Gyana Education Service: shared site code (login, data, payments, layout). */
(function () {
  "use strict";
  const CFG = window.GES_CONFIG || {};
  const LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  const BRAND = "Gyana Education Service";

  // ---------- small helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // groups inside each subject on a recruitment page, in this order (key, heading)
  const SUBJECT_PARTS = [["package", "Full subject package"], ["notes", "Theory notes (unit-wise)"], ["pyq_india", "All India PYQs"], ["pyq_odisha", "Odisha PYQs"], ["practice", "Practice sets"], ["mock", "Mock tests"], ["internal", "Internal exam"], ["other", "More"]];
  const partOf = (i) => i.subject_part && SUBJECT_PARTS.some(([k]) => k === i.subject_part) ? i.subject_part : ({ bundle: "package", notes: "notes", material: "notes", pyq: "pyq_india", mock: "mock" })[i.kind] || "other";
  const KINDS = { notes: "PDF Notes", pyq: "PYQs", material: "Study Material", mock: "Mock Test", bundle: "Package", link: "Link" };
  const CATS = { upcoming: "Upcoming recruitment", ongoing: "Ongoing recruitment", admit: "Admit card", result: "Result", news: "News" };
  const rupee = (n) => (Number(n) > 0 ? "₹" + Number(n).toLocaleString("en-IN") : "Free");
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(s) {
    if (!s) return "";
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(s);
    return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const mem = {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : (k in mem ? mem[k] : d); } catch (e) { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { } }
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return mem["s:" + k] || null; } },
    set(k, v) { mem["s:" + k] = v; try { sessionStorage.setItem(k, v); } catch (e) { } },
    del(k) { delete mem["s:" + k]; try { sessionStorage.removeItem(k); } catch (e) { } }
  };
  function loadScript(src) {
    return new Promise((res, rej) => {
      if ($$(`script[src="${src}"]`).length) return res();
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src));
      document.head.appendChild(s);
    });
  }
  function sortItems(items, sections) {
    const so = {}; (sections || []).forEach((s) => (so[s.id] = s.sort));
    return items.slice().sort((a, b) => (so[a.section_id] ?? 999) - (so[b.section_id] ?? 999) || (a.sort ?? 0) - (b.sort ?? 0) || String(b.created_at).localeCompare(String(a.created_at)));
  }
  function sortRecs(list) {
    return list.slice().sort((a, b) => String(a.exam).localeCompare(String(b.exam)) || (a.sort ?? 0) - (b.sort ?? 0) || String(a.name).localeCompare(String(b.name)));
  }
  function sortUpdates(list) {
    return list.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.post_date).localeCompare(String(a.post_date)) || String(b.created_at).localeCompare(String(a.created_at)));
  }
  const DEFAULT_SITE = {
    hero_title: "Prepare for Odisha government exams",
    hero_text: "Notes, PYQs and online CBT mock tests for OPSC, OSSC, OSSSC, SSB, OAVS and more.",
    announcement: "", phone: "9776188019", whatsapp: "919776188019",
    youtube: "https://www.youtube.com/@GyanaEducationService", telegram: "https://t.me/gyanaeducationservice",
    exams: ["OPSC", "OSSC", "OSSSC", "SSB", "OSCSC", "OAVS", "UGC NET"], free_needs_login: false
  };

  // =====================================================================
  // PREVIEW backend: sample data kept in this browser only
  // =====================================================================
  function samplePdf(title) {
    const text = `${BRAND} - ${title} (sample page)`.replace(/[()\\]/g, "");
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      null,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    ];
    const stream = `BT /F1 18 Tf 60 760 Td (${text}) Tj ET`;
    objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    let out = "%PDF-1.4\n"; const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    return "data:application/pdf;base64," + btoa(out);
  }
  function seed() {
    const s1 = 1, s2 = 2, s3 = 3, s4 = 4;
    const now = new Date().toISOString();
    const mockId = uid(), mockPaid = uid(), n1 = uid(), n2 = uid(), p1 = uid(), b1 = uid();
    const qs = [
      { s: "A", t: "Odisha GK", q: "Which river is known as the 'Sorrow of Odisha'?", o: ["Brahmani", "Mahanadi", "Baitarani", "Subarnarekha"], a: 1, e: "The <b>Mahanadi</b> was called the Sorrow of Odisha because of its frequent floods before the Hirakud Dam was built." },
      { s: "A", t: "Odisha GK", q: "The Konark Sun Temple was built by which king?", o: ["Anantavarman Chodaganga", "Narasimhadeva I", "Kapilendradeva", "Purushottama Deva"], a: 1, e: "<b>Narasimhadeva I</b> of the Eastern Ganga dynasty built it in the 13th century." },
      { s: "B", t: "Reasoning", q: "Find the next number: 2, 6, 12, 20, 30, ?", o: ["40", "42", "44", "36"], a: 1, e: "Differences are 4, 6, 8, 10, so the next difference is 12: 30 + 12 = <b>42</b>." }
    ];
    return {
      v: 1,
      settings: { site: Object.assign({}, DEFAULT_SITE, { announcement: "Preview: OAVS 2026 mock test series is now open." }) },
      sections: [
        { id: s1, name: "Online Mock Tests", sort: 1 }, { id: s2, name: "PDF Notes & Booklets", sort: 2 },
        { id: s3, name: "PYQs", sort: 3 }, { id: s4, name: "Packages", sort: 4 }
      ],
      items: [
        { id: mockId, title: "OAVS 2026 Compulsory Paper: Free Mock Test (sample)", kind: "mock", exams: ["OAVS"], section_id: s1, description: "A short sample test to show how the CBT screen works.\nLogin ID and password are shown on this page.", price: 0, badge: "Free", published: true, featured: true, sort: 1, allow_download: false, created_at: now },
        { id: mockPaid, title: "SSB Librarian 2026: Premium Mock Test Set-1", kind: "mock", exams: ["SSB"], section_id: s1, description: "100 PYQ-based questions, 120 minutes, exact SSB pattern with full explanations.", price: 49, mrp: 99, badge: "New", published: true, sort: 2, allow_download: false, created_at: now },
        { id: n1, title: "Odisha Geography Notes (sample)", kind: "notes", exams: ["OSSSC", "OSSC", "OPSC"], section_id: s2, description: "Chapter-wise theory notes with maps, rivers, soils and minerals.", price: 99, mrp: 199, published: true, sort: 1, file_path: "demo:" + n1, file_name: "Odisha-Geography-Notes.pdf", pages: 48, allow_download: true, created_at: now },
        { id: n2, title: "English Grammar Notes (free sample)", kind: "notes", exams: ["OSSSC", "OSSC", "SSB"], section_id: s2, description: "Clear rules with examples for Odisha exams.", price: 0, published: true, sort: 2, file_path: "demo:" + n2, file_name: "English-Grammar-Notes.pdf", pages: 12, allow_download: true, created_at: now },
        { id: p1, title: "OPSC ASO 2025-26 PYQs Booklet", kind: "pyq", exams: ["OPSC"], section_id: s3, description: "English and GK papers with answers and explanations.", price: 79, published: true, sort: 1, file_path: "demo:" + p1, file_name: "OPSC-ASO-PYQs.pdf", pages: 36, allow_download: true, created_at: now },
        { id: b1, title: "SSB Librarian 2026 Full Package", kind: "bundle", exams: ["SSB"], section_id: s4, description: "All SSB Librarian mock tests and PYQ booklets in one payment.", price: 299, mrp: 499, badge: "Best value", published: true, sort: 1, created_at: now }
      ],
      bundle_items: [{ bundle_id: b1, item_id: mockPaid }],
      mocks: [
        { item_id: mockId, data: { sections: [["A", "Odisha GK"], ["B", "Reasoning"]], qs }, exam: { title: "OAVS Recruitment 2026 – Compulsory Paper", test: "Free Mock Test (sample)", minutes: 10, plus: 1, minus: 0.25 }, cbt_login: "GES2026", cbt_password: "ges2026" },
        { item_id: mockPaid, data: { sections: [["A", "Odisha GK"], ["B", "Reasoning"]], qs }, exam: { title: "SSB Librarian Recruitment 2026", test: "Premium Mock Test Set-1", minutes: 10, plus: 1.5, minus: 0.5 }, cbt_login: "SSBLIB01", cbt_password: "lib@2026" }
      ],
      files: {},
      users: [{ id: "demo-admin", email: "admin@demo.in", password: "demo1234", name: "GES Admin", phone: "9776188019", admin: true, created_at: now }],
      purchases: [],
      updates: [
        { id: uid(), category: "upcoming", title: "OSSC CGL 2027: advertisement expected soon", body: "OSSC has indicated a new Combined Graduate Level recruitment. Watch this page for the notification date and vacancy count.", link: "", post_date: today(), pinned: true, published: true, created_at: now },
        { id: uid(), category: "ongoing", title: "SSB Librarian Recruitment 2026: apply online", body: "Online applications are open. Check eligibility and the syllabus on the official notice.", link: "https://example.org/official-notice", last_date: "2027-01-15", post_date: today(), published: true, created_at: now },
        { id: uid(), category: "admit", title: "OAVS 2026 admit card (sample update)", body: "This is a sample update to show how admit card news looks.", post_date: today(), published: true, created_at: now }
      ]
    };
  }
  function demoDB() {
    let db = store.get("ges-demo-db");
    if (!db || db.v !== 1) { db = seed(); store.set("ges-demo-db", db); }
    return db;
  }
  const demoSave = (db) => store.set("ges-demo-db", db);
  const demoMe = () => { const id = store.get("ges-demo-session"); return id ? demoDB().users.find((u) => u.id === id) || null : null; };
  const demoAdmin = () => { const me = demoMe(); if (!me || !me.admin) throw new Error("Only the admin can do this."); return me; };
  function demoAccessSet(db, me) {
    const set = new Set();
    if (!me) return set;
    const own = db.purchases.filter((p) => p.user_id === me.id).map((p) => p.item_id);
    own.forEach((id) => set.add(id));
    db.bundle_items.filter((b) => own.includes(b.bundle_id)).forEach((b) => set.add(b.item_id));
    return set;
  }
  const demoHas = (db, me, item) => !!item && ((me && me.admin) || (item.published && Number(item.price) === 0) || demoAccessSet(db, me).has(item.id));

  const demo = {
    live: false,
    async getUser() { const u = demoMe(); return u ? { id: u.id, email: u.email, name: u.name, phone: u.phone, isAdmin: !!u.admin } : null; },
    async signUp({ name, phone, email, password }) {
      const db = demoDB(); email = email.trim().toLowerCase();
      if (db.users.some((u) => u.email === email)) throw new Error("An account with this email already exists. Please log in.");
      if (String(password).length < 6) throw new Error("Password needs at least 6 characters.");
      const u = { id: uid(), email, password, name, phone, admin: false, created_at: new Date().toISOString() };
      db.users.push(u); demoSave(db); store.set("ges-demo-session", u.id); return { confirm: false };
    },
    async signIn(email, password) {
      const u = demoDB().users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
      if (!u) throw new Error("Email or password is wrong.");
      store.set("ges-demo-session", u.id);
    },
    async signOut() { store.del("ges-demo-session"); },
    async resetPassword() { return true; },
    async updatePassword(pw) { const db = demoDB(); const me = demoMe(); if (!me) throw new Error("Please log in."); db.users.find((u) => u.id === me.id).password = pw; demoSave(db); },
    async getSettings() { return Object.assign({}, DEFAULT_SITE, demoDB().settings.site || {}); },
    async saveSettings(site) { demoAdmin(); const db = demoDB(); db.settings.site = site; demoSave(db); },
    async listSections() { return demoDB().sections.slice().sort((a, b) => a.sort - b.sort); },
    async saveSection(s) {
      demoAdmin(); const db = demoDB();
      if (s.id) Object.assign(db.sections.find((x) => x.id === s.id), s);
      else db.sections.push({ id: Math.max(0, ...db.sections.map((x) => x.id)) + 1, name: s.name, sort: s.sort ?? db.sections.length + 1 });
      demoSave(db);
    },
    async deleteSection(id) { demoAdmin(); const db = demoDB(); db.sections = db.sections.filter((s) => s.id !== id); db.items.forEach((i) => { if (i.section_id === id) i.section_id = null; }); demoSave(db); },
    async listItems(all) {
      const db = demoDB(); const me = demoMe();
      const list = db.items.filter((i) => i.published || (all && me && me.admin));
      return sortItems(list, db.sections);
    },
    async getItem(id) { const db = demoDB(); const me = demoMe(); const i = db.items.find((x) => x.id === id); return i && (i.published || (me && me.admin)) ? i : null; },
    async saveItem(item) {
      demoAdmin(); const db = demoDB();
      if (item.id && db.items.some((x) => x.id === item.id)) { Object.assign(db.items.find((x) => x.id === item.id), item, { updated_at: new Date().toISOString() }); }
      else { item = Object.assign({ id: uid(), created_at: new Date().toISOString(), sort: 999 }, item); db.items.push(item); }
      demoSave(db); return db.items.find((x) => x.id === item.id);
    },
    async deleteItem(id) {
      demoAdmin(); const db = demoDB();
      db.items = db.items.filter((i) => i.id !== id); db.mocks = db.mocks.filter((m) => m.item_id !== id);
      db.bundle_items = db.bundle_items.filter((b) => b.bundle_id !== id && b.item_id !== id);
      db.purchases = db.purchases.filter((p) => p.item_id !== id); delete db.files["demo:" + id]; demoSave(db);
    },
    async saveOrder(rows) { demoAdmin(); const db = demoDB(); rows.forEach((r) => { const i = db.items.find((x) => x.id === r.id); if (i) { i.sort = r.sort; i.section_id = r.section_id; } }); demoSave(db); },
    async getBundle(id) { return demoDB().bundle_items.filter((b) => b.bundle_id === id).map((b) => b.item_id); },
    async setBundle(id, ids) { demoAdmin(); const db = demoDB(); db.bundle_items = db.bundle_items.filter((b) => b.bundle_id !== id).concat(ids.map((x) => ({ bundle_id: id, item_id: x }))); demoSave(db); },
    async uploadFile(file) {
      demoAdmin();
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      const path = "demo:" + uid(); const db = demoDB();
      if (data.length > 3500000) { db.files[path] = null; } else db.files[path] = data;
      demoSave(db); return { path, name: file.name };
    },
    async fileBytes(item) {
      const db = demoDB(); const me = demoMe();
      if (!demoHas(db, me, item)) throw new Error("Please buy this item to open it.");
      const data = db.files[item.file_path] || samplePdf(item.title);
      const bin = atob(data.split(",")[1] || ""); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    },
    async fileLink(item) {
      return URL.createObjectURL(new Blob([await this.fileBytes(item)], { type: "application/pdf" }));
    },
    async getMock(itemId) {
      const db = demoDB(); const me = demoMe(); const item = db.items.find((i) => i.id === itemId);
      if (!demoHas(db, me, item)) return null;
      return db.mocks.find((m) => m.item_id === itemId) || null;
    },
    async saveMock(itemId, m) { demoAdmin(); const db = demoDB(); db.mocks = db.mocks.filter((x) => x.item_id !== itemId); db.mocks.push(Object.assign({ item_id: itemId }, m)); demoSave(db); },
    async myAccess() { return demoAccessSet(demoDB(), demoMe()); },
    async myPurchases() { const me = demoMe(); return me ? demoDB().purchases.filter((p) => p.user_id === me.id) : []; },
    async buy(item) {
      const me = demoMe(); if (!me) return "login";
      const ok = await dialog({
        title: "Preview payment",
        html: `<p>On the real site, Razorpay opens here so the student can pay <b>${esc(rupee(item.price))}</b> by UPI, card or net banking.</p><p class="muted small">In this preview no money moves. Press the button to act as if the payment went through.</p>`,
        buttons: [{ label: "Cancel", value: false }, { label: "Payment successful", value: true, primary: true }]
      });
      if (!ok) return "cancel";
      const db = demoDB();
      if (!db.purchases.some((p) => p.user_id === me.id && p.item_id === item.id))
        db.purchases.push({ id: Date.now(), user_id: me.id, item_id: item.id, amount: item.price, source: "razorpay", payment_id: "pay_DEMO" + Math.random().toString(36).slice(2, 10).toUpperCase(), created_at: new Date().toISOString() });
      demoSave(db); return "ok";
    },
    async listUpdates(all) { const me = demoMe(); return sortUpdates(demoDB().updates.filter((u) => u.published || (all && me && me.admin))); },
    async saveUpdate(u) {
      demoAdmin(); const db = demoDB();
      if (u.id && db.updates.some((x) => x.id === u.id)) Object.assign(db.updates.find((x) => x.id === u.id), u);
      else db.updates.push(Object.assign({ id: uid(), created_at: new Date().toISOString() }, u));
      demoSave(db);
    },
    async deleteUpdate(id) { demoAdmin(); const db = demoDB(); db.updates = db.updates.filter((u) => u.id !== id); demoSave(db); },
    async multiRecOK() { return true; },
    async subjectsOK() { return true; },
    async recDetailsOK() { return true; },
    async recSyllabusOK() { return true; },
    async recCutoffOK() { return true; },
    async hasPackages() { return demoDB().items.some((i) => i.kind === "bundle" && i.published); },
    async packagesFor(id) { const db = demoDB(); const ids = db.bundle_items.filter((b) => b.item_id === id).map((b) => b.bundle_id); return db.items.filter((i) => ids.includes(i.id) && i.published); },
    async logVisit(v) { const db = demoDB(); db.visits = (db.visits || []).concat([Object.assign({ visited_at: new Date().toISOString() }, v)]).slice(-2000); demoSave(db); },
    async visitStats(days) {
      demoAdmin(); const since = Date.now() - days * 864e5; const list = (demoDB().visits || []).filter((v) => new Date(v.visited_at).getTime() >= since);
      const dayOf = (v) => new Date(new Date(v.visited_at).getTime() + 5.5 * 36e5).toISOString().slice(0, 10);
      const group = (key) => { const m = new Map(); list.forEach((v) => { const k = key(v); if (k == null) return; const g = m.get(k) || { visits: 0, who: new Set() }; g.visits++; g.who.add(v.visitor); m.set(k, g); }); return m; };
      const daily = [...group(dayOf)].map(([day, g]) => ({ day, visits: g.visits, visitors: g.who.size })).sort((a, b) => a.day.localeCompare(b.day));
      const pages = [...group((v) => v.path)].map(([path, g]) => ({ path, visits: g.visits })).sort((a, b) => b.visits - a.visits).slice(0, 10);
      const refs = [...group((v) => (v.ref ? v.path + "\u0000" + v.ref : null))].map(([k, g]) => ({ path: k.split("\u0000")[0], ref: k.split("\u0000")[1], visits: g.visits, visitors: g.who.size })).sort((a, b) => b.visits - a.visits).slice(0, 15);
      return { total: { visits: list.length, visitors: new Set(list.map((v) => v.visitor)).size }, daily, pages, refs };
    },
    async listRecruitments(all) { const me = demoMe(); return sortRecs((demoDB().recruitments || []).filter((r) => r.published !== false || (all && me && me.admin))); },
    async getRecruitment(id) { const me = demoMe(); const r = (demoDB().recruitments || []).find((x) => x.id === id); return r && (r.published !== false || (me && me.admin)) ? r : null; },
    async saveRecruitment(r) {
      demoAdmin(); const db = demoDB(); db.recruitments = db.recruitments || [];
      if (r.id && db.recruitments.some((x) => x.id === r.id)) Object.assign(db.recruitments.find((x) => x.id === r.id), r);
      else db.recruitments.push(Object.assign({ id: uid(), created_at: new Date().toISOString(), published: true, sort: 99 }, r));
      demoSave(db);
    },
    async deleteRecruitment(id) {
      demoAdmin(); const db = demoDB(); db.recruitments = (db.recruitments || []).filter((r) => r.id !== id);
      db.items.forEach((i) => { if (i.recruitment_id === id) i.recruitment_id = null; if (i.recruitment_ids) i.recruitment_ids = i.recruitment_ids.filter((x) => x !== id); }); db.updates.forEach((u) => { if (u.recruitment_id === id) u.recruitment_id = null; }); demoSave(db);
    },
    async adminPurchases() {
      demoAdmin(); const db = demoDB();
      return db.purchases.map((p) => { const u = db.users.find((x) => x.id === p.user_id) || {}; const i = db.items.find((x) => x.id === p.item_id) || {}; return Object.assign({}, p, { email: u.email, name: u.name, phone: u.phone, title: i.title }); })
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },
    async adminStudents() { demoAdmin(); return demoDB().users.filter((u) => !u.admin).map((u) => ({ id: u.id, email: u.email, full_name: u.name, phone: u.phone, created_at: u.created_at })); },
    async grant(email, itemId, note) {
      demoAdmin(); const db = demoDB(); const u = db.users.find((x) => x.email === email.trim().toLowerCase());
      if (!u) throw new Error("No student account with this email. Ask the student to create an account first.");
      if (!db.purchases.some((p) => p.user_id === u.id && p.item_id === itemId))
        db.purchases.push({ id: Date.now(), user_id: u.id, item_id: itemId, amount: 0, source: "manual", note, created_at: new Date().toISOString() });
      demoSave(db);
    },
    async revoke(id) { demoAdmin(); const db = demoDB(); db.purchases = db.purchases.filter((p) => p.id !== id); demoSave(db); },
    async resetPreview() { store.del("ges-demo-db"); store.del("ges-demo-session"); }
  };

  // =====================================================================
  // LIVE backend: Supabase + Razorpay
  // =====================================================================
  let sbClient = null;
  async function sb() {
    if (sbClient) return sbClient;
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js");
    sbClient = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    return sbClient;
  }
  const must = ({ data, error }) => { if (error) throw new Error(friendly(error.message)); return data; };
  function friendly(m) {
    m = String(m || "");
    if (/Invalid login credentials/i.test(m)) return "Email or password is wrong.";
    if (/already registered/i.test(m)) return "An account with this email already exists. Please log in.";
    if (/Email not confirmed/i.test(m)) return "Please confirm your email first. Check your inbox for the link.";
    if (/rate limit/i.test(m)) return "Too many tries. Please wait a few minutes and try again.";
    if (/row-level security|permission denied/i.test(m)) return "You don't have permission for this.";
    return m || "Something went wrong. Please try again.";
  }
  let meCache;
  const live = {
    live: true,
    async getUser() {
      if (meCache !== undefined) return meCache;
      const c = await sb();
      const { data: { session: s } } = await c.auth.getSession();
      if (!s) return (meCache = null);
      const u = s.user;
      const [{ data: prof }, { data: adm }] = await Promise.all([
        c.from("profiles").select("full_name,phone").eq("id", u.id).maybeSingle(),
        c.from("admins").select("user_id").eq("user_id", u.id).maybeSingle()
      ]);
      return (meCache = { id: u.id, email: u.email, name: prof?.full_name || u.user_metadata?.full_name || "", phone: prof?.phone || u.user_metadata?.phone || "", isAdmin: !!adm });
    },
    async signUp({ name, phone, email, password }) {
      const c = await sb(); meCache = undefined;
      const data = must(await c.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name, phone }, emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "my.html" } }));
      return { confirm: !data.session };
    },
    async signIn(email, password) { const c = await sb(); meCache = undefined; must(await c.auth.signInWithPassword({ email: email.trim(), password })); },
    async signOut() { const c = await sb(); meCache = undefined; await c.auth.signOut(); },
    async resetPassword(email) { const c = await sb(); must(await c.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "login.html#reset" })); },
    async updatePassword(pw) { const c = await sb(); must(await c.auth.updateUser({ password: pw })); },
    async getSettings() { const c = await sb(); const row = must(await c.from("settings").select("value").eq("key", "site").maybeSingle()); return Object.assign({}, DEFAULT_SITE, row?.value || {}); },
    async saveSettings(site) { const c = await sb(); must(await c.from("settings").upsert({ key: "site", value: site })); },
    async listSections() { const c = await sb(); return must(await c.from("sections").select("*").order("sort")); },
    async saveSection(s) { const c = await sb(); if (s.id) must(await c.from("sections").update({ name: s.name, sort: s.sort }).eq("id", s.id)); else must(await c.from("sections").insert({ name: s.name, sort: s.sort ?? 99 })); },
    async deleteSection(id) { const c = await sb(); must(await c.from("sections").delete().eq("id", id)); },
    async listItems(all) {
      const c = await sb();
      let q = c.from("items").select("*");
      if (!all) q = q.eq("published", true);
      const [items, sections] = await Promise.all([q.then(must), this.listSections()]);
      return sortItems(items, sections);
    },
    async getItem(id) { const c = await sb(); return must(await c.from("items").select("*").eq("id", id).maybeSingle()); },
    async saveItem(item) {
      const c = await sb(); const row = Object.assign({}, item); delete row.created_at; delete row.updated_at;
      if (row.id) return must(await c.from("items").update(row).eq("id", row.id).select().single());
      delete row.id; return must(await c.from("items").insert(row).select().single());
    },
    async deleteItem(id) {
      const c = await sb(); const item = await this.getItem(id);
      if (item?.file_path) await c.storage.from("materials").remove([item.file_path]);
      must(await c.from("items").delete().eq("id", id));
    },
    async saveOrder(rows) { const c = await sb(); await Promise.all(rows.map((r) => c.from("items").update({ sort: r.sort, section_id: r.section_id }).eq("id", r.id).then(must))); },
    async getBundle(id) { const c = await sb(); return must(await c.from("bundle_items").select("item_id").eq("bundle_id", id)).map((r) => r.item_id); },
    async setBundle(id, ids) {
      const c = await sb(); must(await c.from("bundle_items").delete().eq("bundle_id", id));
      if (ids.length) must(await c.from("bundle_items").insert(ids.map((x) => ({ bundle_id: id, item_id: x }))));
    },
    async uploadFile(file) {
      const c = await sb();
      const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").slice(-80);
      const path = `${new Date().getFullYear()}/${uid()}-${safe}`;
      must(await c.storage.from("materials").upload(path, file, { contentType: "application/pdf", upsert: false }));
      return { path, name: file.name };
    },
    async fileBytes(item) {
      const url = await this.fileLink(item, false);
      const r = await fetch(url);
      if (!r.ok) throw new Error("Could not load the PDF. Please try again.");
      return new Uint8Array(await r.arrayBuffer());
    },
    async fileLink(item, download) {
      const c = await sb();
      const data = must(await c.storage.from("materials").createSignedUrl(item.file_path, 600, download ? { download: item.file_name || "notes.pdf" } : undefined));
      return data.signedUrl;
    },
    async getMock(itemId) { const c = await sb(); return must(await c.from("mocks").select("*").eq("item_id", itemId).maybeSingle()); },
    async saveMock(itemId, m) { const c = await sb(); must(await c.from("mocks").upsert(Object.assign({ item_id: itemId, updated_at: new Date().toISOString() }, m))); },
    async myAccess() {
      const set = new Set(); const me = await this.getUser(); if (!me) return set;
      const c = await sb();
      const own = must(await c.from("purchases").select("item_id").eq("user_id", me.id)).map((r) => r.item_id);
      own.forEach((x) => set.add(x));
      if (own.length) must(await c.from("bundle_items").select("item_id").in("bundle_id", own)).forEach((r) => set.add(r.item_id));
      return set;
    },
    async myPurchases() { const me = await this.getUser(); if (!me) return []; const c = await sb(); return must(await c.from("purchases").select("*").eq("user_id", me.id).order("created_at", { ascending: false })); },
    async buy(item) {
      const me = await this.getUser(); if (!me) return "login";
      const c = await sb(); const { data: { session: s } } = await c.auth.getSession();
      const call = async (action, body) => {
        const r = await fetch(`${CFG.SUPABASE_URL}/functions/v1/ges-payments?action=${action}`, {
          method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + s.access_token },
          body: JSON.stringify(body)
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Payment could not start. Please try again.");
        return j;
      };
      const ord = await call("create", { item_id: item.id });
      if (ord.granted) return "ok";
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      return await new Promise((resolve, reject) => {
        const rz = new window.Razorpay({
          key: ord.key_id, amount: ord.amount, currency: "INR", order_id: ord.order_id,
          name: BRAND, description: ord.title,
          prefill: { name: ord.name || me.name, email: ord.email || me.email, contact: ord.phone || me.phone },
          theme: { color: "#0D2B5E" },
          handler: async (resp) => {
            try { await call("verify", resp); resolve("ok"); }
            catch (e) { resolve("pending"); } // the webhook will still unlock it
          },
          modal: { ondismiss: () => resolve("cancel") }
        });
        rz.on("payment.failed", (r) => reject(new Error((r && r.error && r.error.description) || "Payment failed. No money was taken, or it will be refunded by your bank.")));
        rz.open();
      });
    },
    async listUpdates(all) {
      const c = await sb(); let q = c.from("updates").select("*");
      if (!all) q = q.eq("published", true);
      return sortUpdates(must(await q));
    },
    async saveUpdate(u) { const c = await sb(); const row = Object.assign({}, u); delete row.created_at; if (row.id) must(await c.from("updates").update(row).eq("id", row.id)); else { delete row.id; must(await c.from("updates").insert(row)); } },
    async deleteUpdate(id) { const c = await sb(); must(await c.from("updates").delete().eq("id", id)); },
    async recSyllabusOK() { const c = await sb(); const { error } = await c.from("recruitments").select("syllabus").limit(1); return !error; },
    async recCutoffOK() { const c = await sb(); const { error } = await c.from("recruitments").select("cutoff").limit(1); return !error; },
    async recDetailsOK() { const c = await sb(); const { error } = await c.from("recruitments").select("eligibility").limit(1); return !error; },
    async multiRecOK() { const c = await sb(); const { error } = await c.from("items").select("recruitment_ids").limit(1); return !error; },
    async subjectsOK() { const c = await sb(); const a = await c.from("items").select("subject,subject_part").limit(1); if (a.error) return false; const b = await c.from("recruitments").select("subjects").limit(1); return !b.error; },
    async hasPackages() { const c = await sb(); const { data, error } = await c.from("items").select("id").eq("kind", "bundle").eq("published", true).limit(1); return !error && (data || []).length > 0; },
    async packagesFor(id) {
      const c = await sb(); const ids = must(await c.from("bundle_items").select("bundle_id").eq("item_id", id)).map((r) => r.bundle_id);
      return ids.length ? must(await c.from("items").select("*").in("id", ids).eq("published", true)) : [];
    },
    async logVisit(v) { const c = await sb(); const { error } = await c.from("visits").insert(v); if (error) throw new Error(error.message); },
    async visitStats(days) { const c = await sb(); return must(await c.rpc("ges_visit_stats", { n_days: days })); },
    async listRecruitments(all) {
      const c = await sb(); let q = c.from("recruitments").select("*");
      if (!all) q = q.eq("published", true);
      return sortRecs(must(await q));
    },
    async getRecruitment(id) { const c = await sb(); return must(await c.from("recruitments").select("*").eq("id", id).maybeSingle()); },
    async saveRecruitment(r) { const c = await sb(); const row = Object.assign({}, r); delete row.created_at; if (row.id) must(await c.from("recruitments").update(row).eq("id", row.id)); else { delete row.id; must(await c.from("recruitments").insert(row)); } },
    async deleteRecruitment(id) { const c = await sb(); must(await c.from("recruitments").delete().eq("id", id)); },
    async adminPurchases() {
      const c = await sb();
      const rows = must(await c.from("purchases").select("*").order("created_at", { ascending: false }).limit(2000));
      const ids = [...new Set(rows.map((r) => r.user_id))];
      const profs = ids.length ? must(await c.from("profiles").select("id,email,full_name,phone").in("id", ids)) : [];
      const items = must(await c.from("items").select("id,title"));
      const P = {}; profs.forEach((p) => (P[p.id] = p)); const I = {}; items.forEach((i) => (I[i.id] = i));
      return rows.map((r) => Object.assign({}, r, { email: P[r.user_id]?.email, name: P[r.user_id]?.full_name, phone: P[r.user_id]?.phone, title: I[r.item_id]?.title }));
    },
    async adminStudents() { const c = await sb(); return must(await c.from("profiles").select("*").order("created_at", { ascending: false }).limit(5000)); },
    async grant(email, itemId, note) {
      const c = await sb();
      const prof = must(await c.from("profiles").select("id").ilike("email", email.trim()).maybeSingle());
      if (!prof) throw new Error("No student account with this email. Ask the student to create an account first.");
      const { error } = await c.from("purchases").insert({ user_id: prof.id, item_id: itemId, amount: 0, source: "manual", note });
      if (error && !/duplicate/i.test(error.message)) throw new Error(friendly(error.message));
    },
    async revoke(id) { const c = await sb(); must(await c.from("purchases").delete().eq("id", id)); }
  };

  const api = LIVE ? live : demo;

  // =====================================================================
  // UI pieces
  // =====================================================================
  function toast(msg, ms = 2600) {
    const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), ms);
  }
  function dialog({ title, html, buttons }) {
    return new Promise((resolve) => {
      const back = document.createElement("div"); back.className = "dlg-back";
      back.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3><div>${html || ""}</div><div class="acts">${(buttons || [{ label: "OK", value: true, primary: true }]).map((b, i) => `<button class="btn ${b.primary ? "primary" : ""} ${b.danger ? "danger" : ""}" data-i="${i}">${esc(b.label)}</button>`).join("")}</div></div>`;
      const btns = buttons || [{ label: "OK", value: true }];
      const close = (v) => { back.remove(); document.removeEventListener("keydown", key); resolve(v); };
      const key = (e) => { if (e.key === "Escape") close(false); };
      back.addEventListener("click", (e) => { if (e.target === back) close(false); const b = e.target.closest("[data-i]"); if (b) close(btns[Number(b.dataset.i)].value); });
      document.addEventListener("keydown", key);
      document.body.appendChild(back); (back.querySelector(".primary") || back.querySelector("button")).focus();
    });
  }
  const confirmBox = (title, text, label = "Yes", danger = false) => dialog({ title, html: `<p>${esc(text)}</p>`, buttons: [{ label: "Cancel", value: false }, { label, value: true, primary: !danger, danger }] });

  async function layout(active) {
    const [me, site] = await Promise.all([api.getUser().catch(() => null), api.getSettings().catch(() => DEFAULT_SITE)]);
    const head = document.getElementById("site-head");
    const links = [["index.html", "Home", "home"], ["index.html#library", "Library", "library"], ["updates.html", "Recruitment updates", "updates"], ["my.html", "My Library", "my"], ["index.html#contact", "Contact", "contact"]];
    if (me && me.isAdmin) links.push(["admin.html", "Admin", "admin"]);
    if (head) {
      head.innerHTML =
        (!LIVE ? `<div class="demo-bar">Preview mode: sample data, saved only in this browser. Admin login: admin@demo.in / demo1234</div>` : "") +
        (site.announcement ? `<div class="ann-bar">${esc(site.announcement)}</div>` : "") +
        `<div class="site-head"><div class="wrap"><a class="brand" href="index.html"><span class="logo" aria-hidden="true">GES</span><span><b>${BRAND}</b><small>Odisha competitive exam preparation</small></span></a>
        <nav class="site-nav" aria-label="Main">${links.map(([h, t, k]) => `<a href="${h}"${k === active ? ' aria-current="page"' : ""}>${t}</a>`).join("")}
        ${me ? `<button class="btn sm" id="ges-logout">Log out</button>` : `<a class="btn sm primary" href="login.html">Log in</a>`}</nav></div></div>`;
      const lo = document.getElementById("ges-logout");
      if (lo) lo.onclick = async () => { await api.signOut(); location.href = "index.html"; };
    }
    const foot = document.getElementById("site-foot");
    if (foot) {
      foot.className = "site-foot";
      foot.innerHTML = `<div class="wrap"><span>© ${new Date().getFullYear()} <b>${BRAND}</b></span>
        <span>Help: <a href="https://wa.me/${esc(site.whatsapp)}">WhatsApp ${esc(site.phone)}</a> · Call ${esc(site.phone)}</span>
        <span>${site.youtube ? `<a href="${esc(site.youtube)}">YouTube</a>` : ""} ${site.telegram ? ` · <a href="${esc(site.telegram)}">Telegram</a>` : ""}</span>
        <span><a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="refund.html">Refund and cancellation</a></span></div>`;
    }
    addPackagesLink(active);
    countVisit(me);
    return { me, site };
  }
  // "Packages" in the top menu, shown once at least one package is published.
  async function addPackagesLink(active) {
    try {
      let has = sessionStorage.getItem("ges-haspk");
      if (has === null) { has = (await api.hasPackages()) ? "1" : "0"; sessionStorage.setItem("ges-haspk", has); }
      const nav = document.querySelector(".site-nav"); if (has !== "1" || !nav || nav.querySelector('[data-k="packages"]')) return;
      const a = document.createElement("a"); a.href = "index.html#packages"; a.textContent = "Packages"; a.dataset.k = "packages";
      if (active === "packages") a.setAttribute("aria-current", "page");
      const contact = [...nav.querySelectorAll("a")].find((x) => x.getAttribute("href") === "index.html#contact");
      nav.insertBefore(a, contact || nav.querySelector("button, .btn"));
    } catch (e) { /* menu link is optional */ }
  }
  // Anonymous visit count for the admin page: page name, item or recruitment opened, time, and a random code kept in this browser.
  function countVisit(me) {
    try {
      if (me && me.isAdmin) return;                               // your own visits are not counted
      let vid = localStorage.getItem("ges-vid");
      if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : uid() + uid()).slice(0, 36); localStorage.setItem("ges-vid", vid); }
      const page = (location.pathname.split("/").pop() || "index.html").slice(0, 60);
      const ref = /^(item|recruitment)\.html$/.test(page) ? (itemHash() || "").slice(0, 64) || null : null;
      const key = "ges-seen:" + page + ":" + (ref || "");
      if (sessionStorage.getItem(key)) return;                     // one count per page per browser session
      sessionStorage.setItem(key, "1");
      setTimeout(() => api.logVisit({ path: page, ref, visitor: vid }).catch(() => sessionStorage.removeItem(key)), 1200);
    } catch (e) { /* counting must never break the page */ }
  }

  function priceHTML(item) {
    if (Number(item.price) <= 0) return `<span class="price free">Free</span>`;
    return `<span class="price">${rupee(item.price)}${item.mrp && Number(item.mrp) > Number(item.price) ? `<s>${rupee(item.mrp)}</s>` : ""}</span>`;
  }
  function card(item, access) {
    const has = access && access.has(item.id);
    const free = Number(item.price) <= 0;
    const label = has ? "Open" : free ? (item.kind === "mock" ? "Start free test" : "Open free") : "View & buy";
    return `<article class="card k-${esc(item.kind || "")}">
      <div class="tags"><span class="tag kind">${esc(KINDS[item.kind] || item.kind)}</span>${item.badge ? `<span class="tag gold">${esc(item.badge)}</span>` : ""}${has ? `<span class="tag ok">Unlocked</span>` : ""}${!item.published ? `<span class="tag bad">Hidden</span>` : ""}</div>
      <h3><a href="item.html#${esc(item.id)}">${esc(item.title)}</a></h3>
      ${item.description ? `<p>${esc(item.description)}</p>` : ""}
      <div class="tags">${(item.exams || []).map((e) => `<span class="tag" style="background:transparent;border:1px solid var(--line);color:var(--muted)">${esc(e)}</span>`).join("")}</div>
      <div class="foot">${has ? `<span class="price free">Unlocked</span>` : priceHTML(item)}<a class="btn sm ${has || free ? "" : "primary"}" href="item.html#${esc(item.id)}">${label}</a></div></article>`;
  }
  function updateHTML(u, full) {
    const closed = u.last_date && u.last_date < today();
    const cls = { upcoming: "gold", ongoing: "ok", admit: "", result: "", news: "" }[u.category] || "";
    return `<article class="${full ? "upd-full" : "upd"} c-${esc(u.category || "news")}">
      <div class="tags"><span class="tag ${cls}">${esc(CATS[u.category] || "News")}</span>${u.pinned ? `<span class="tag gold">Important</span>` : ""}${u.last_date ? `<span class="tag ${closed ? "bad" : ""}">${closed ? "Closed" : "Last date " + esc(fmtDate(u.last_date))}</span>` : ""}${!u.published ? `<span class="tag bad">Hidden</span>` : ""}</div>
      <h3>${!full && u.id ? `<a href="updates.html?u=${encodeURIComponent(u.id)}">${esc(u.title)}</a>` : esc(u.title)}</h3>
      <div class="meta">Posted ${esc(fmtDate(u.post_date))}</div>
      ${!full && u.id && (u.body || u.link) ? `<a class="more" href="updates.html?u=${encodeURIComponent(u.id)}" style="font-weight:600;font-size:14px">Read full details &rarr;</a>` : ""}
      ${full && u.body ? `<div class="body">${esc(u.body)}</div>` : ""}
      ${full && u.link && /^https?:\/\//i.test(u.link) ? `<a class="btn sm" href="${esc(u.link)}" rel="noopener">Official notice</a>` : ""}</article>`;
  }
  function itemHash() { return decodeURIComponent((location.hash || "").slice(1)) || new URLSearchParams(location.search).get("id") || ""; }
  // ---------- Student name on PDFs ----------
  // Prints "Licensed to <name> · <email>" small and light at the bottom of every page.
  // The PDF's own watermark and content stay as they are.
  function pdfText(t) { return String(t || "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "").replace(/\s+/g, " ").trim(); }
  async function stampPdf(bytes, user) {
    await loadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js");
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const name = pdfText(user.name), email = pdfText(user.email);
    const label = "Licensed to " + [name, email].filter(Boolean).join(" \u00B7 ") + " \u00B7 Gyana Education Service";
    const size = 7;
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      const w = font.widthOfTextAtSize(label, size);
      const angle = ((page.getRotation().angle % 360) + 360) % 360;
      const opts = { size, font, color: rgb(0.4, 0.4, 0.4), opacity: 0.5 };
      if (angle === 90) page.drawText(label, { ...opts, x: 12, y: (height - w) / 2, rotate: degrees(90) });
      else if (angle === 180) page.drawText(label, { ...opts, x: (width + w) / 2, y: height - 12, rotate: degrees(180) });
      else if (angle === 270) page.drawText(label, { ...opts, x: width - 12, y: (height + w) / 2, rotate: degrees(270) });
      else page.drawText(label, { ...opts, x: Math.max(8, (width - w) / 2), y: 10 });
    }
    return await doc.save();
  }
  // Opens or downloads an item's PDF. A logged-in student gets a copy with their name on it.
  async function openPdf(item, download) {
    let win = null;
    if (!download) { try { win = window.open("", "_blank"); } catch (e) { win = null; } }
    try {
      const user = await api.getUser();
      let url;
      if (user && !user.isAdmin) {
        toast("Preparing your PDF…", 2500);
        const bytes = await api.fileBytes(item);
        let out = bytes;
        try { out = await stampPdf(bytes, user); } catch (e) { console.warn("Name stamp failed", e); }
        url = URL.createObjectURL(new Blob([out], { type: "application/pdf" }));
      } else {
        url = await api.fileLink(item, download);
      }
      if (win && !win.closed) { win.location.href = url; return; }
      const a = document.createElement("a"); a.href = url; a.rel = "noopener"; a.target = "_blank";
      if (download) a.download = item.file_name || "notes.pdf";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { if (win && !win.closed) win.close(); throw e; }
  }
  function goLogin(next) { session.set("ges-next", next || location.pathname.split("/").pop() + location.hash); location.href = "login.html"; }
  function nextPage() { const n = session.get("ges-next"); session.del("ges-next"); return n && /^[a-z]+\.html/.test(n) ? n : "my.html"; }

  // Readable page address for a recruitment, e.g. recruitment.html?r=ssb-lecturer (better for Google than #id)
  const recSlug = (r) => String((r.exam || "") + " " + (r.name || "")).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const recUrl = (r) => "recruitment.html?r=" + encodeURIComponent(recSlug(r));
  window.GES = { SUBJECT_PARTS, partOf, recSlug, recUrl, api, LIVE, BRAND, KINDS, CATS, esc, $, $$, rupee, fmtDate, today, uid, store, layout, card, priceHTML, updateHTML, dialog, confirmBox, toast, itemHash, goLogin, nextPage, openPdf, stampPdf, DEFAULT_SITE };
})();
