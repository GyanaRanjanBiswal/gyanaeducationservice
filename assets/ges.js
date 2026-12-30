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
      const pages = [...group((v) => v.path)].map(([path, g]) => ({ path, visits: g.visits 
