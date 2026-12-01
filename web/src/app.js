import {EditorState, Compartment} from "@codemirror/state";
import {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor} from "@codemirror/view";
import {defaultKeymap, history, historyKeymap, indentWithTab, undo, redo} from "@codemirror/commands";
import {bracketMatching, indentOnInput, foldGutter, foldKeymap, indentUnit} from "@codemirror/language";
import {closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, snippetCompletion} from "@codemirror/autocomplete";
import {searchKeymap, highlightSelectionMatches} from "@codemirror/search";
import {linter, lintGutter} from "@codemirror/lint";
import JSZip from "jszip";
import {analyze, insights, loadLang, langName} from "./analyze.js";
import {BUILTIN, makeTheme, fromVSCode, parseJsonc} from "./themes.js";
import {TEMPLATES} from "./templates.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const KEY = "ms.studio.v1", KEYX = "ms.studio.ext.v1";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };

const S = {
  projects: load(KEY, {projects: []}).projects,
  set: Object.assign({theme: "neon", font: 14, wrap: false, cur: null, tabs: [], active: null}, load(KEY, {}).set || {}),
  exts: load(KEYX, []),
  states: new Map(), diag: {}, screen: "home", pv: {page: null}, acache: new Map()
};
function persist() {
  flushDoc();
  try { localStorage.setItem(KEY, JSON.stringify({projects: S.projects, set: S.set})); const ex = JSON.stringify(S.exts); if (ex !== persist.ex) { localStorage.setItem(KEYX, ex); persist.ex = ex; } }
  catch (e) { toast("المساحة امتلت، احذف مشاريع قديمة"); }
}
const proj = () => S.projects.find((p) => p.id === S.set.cur);
const files = () => { flushDoc(); return proj() ? proj().files : {}; };
let saveT, flushT; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(persist, 2500); };
const flushSoon = () => { clearTimeout(flushT); flushT = setTimeout(flushDoc, 400); };
addEventListener("pagehide", persist); document.addEventListener("visibilitychange", () => { if (document.hidden) persist(); });
let dirtyDoc = null; // [path, state]: the text is only read on save, not on every keystroke
function flushDoc() { if (!dirtyDoc) return; const [path, st] = dirtyDoc; dirtyDoc = null; const p = proj(); if (p && p.files[path] != null) { p.files[path] = st.doc.toString(); p.updated = Date.now(); S.pv.page = null; } }

/* ---------- UI helpers ---------- */
let toastT;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2400); }
function openSheet(html) { $("#sheet").innerHTML = html; $("#sheet").classList.add("open"); $("#scrim").classList.add("on"); }
function closeSheet() { $("#sheet").classList.remove("open"); if (!$("#drawer").classList.contains("open")) $("#scrim").classList.remove("on"); }
function openDrawer() { renderTree(); $("#drawer").classList.add("open"); $("#scrim").classList.add("on"); }
function closeDrawer() { $("#drawer").classList.remove("open"); $("#scrim").classList.remove("on"); }
$("#scrim").onclick = () => { closeSheet(); closeDrawer(); };
function ask(title, value = "", ok = "تم", ph = "") {
  return new Promise((res) => {
    openSheet(`<h3>${esc(title)}</h3><input class="inp" id="ask-i" value="${esc(value)}" placeholder="${esc(ph)}" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="btn" id="ask-ok">${ok}</button>`);
    const i = $("#ask-i"); setTimeout(() => { i.focus(); i.select(); }, 330);
    const done = (v) => { closeSheet(); res(v); };
    $("#ask-ok").onclick = () => done(i.value.trim() || null);
    i.onkeydown = (e) => { if (e.key === "Enter") done(i.value.trim() || null); };
    $("#scrim").onclick = () => { done(null); closeDrawer(); $("#scrim").onclick = () => { closeSheet(); closeDrawer(); }; };
  });
}
function actions(title, list) {
  openSheet(`<h3>${esc(title)}</h3>` + list.map((a, i) => `<button class="act ${a.d ? "d" : ""}" data-i="${i}"><span>${a.i}</span>${esc(a.t)}</button>`).join(""));
  $("#sheet").querySelectorAll(".act").forEach((b) => (b.onclick = () => { closeSheet(); list[b.dataset.i].f(); }));
}

/* ---------- navigation ---------- */
const ORDER = ["home", "code", "prev", "srv", "prob", "ext"];
function show(name) {
  S.screen = name;
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "s-" + name));
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.s === name));
  $("#glow").style.right = ORDER.indexOf(name) * 100 / 6 + "%";
  document.body.classList.remove("full");
  if (name === "home") renderHome();
  if (name === "prob") renderProblems(true);
  if (name === "srv") renderSrv();
  if (name === "ext") renderStore();
  if (name === "prev" && !S.pv.page) runPreview();
  if (name === "code" && !proj()) { toast("افتح مشروع الأول"); show("home"); }
}
document.querySelectorAll("#nav button").forEach((b) => (b.onclick = () => show(b.dataset.s)));

/* ---------- home ---------- */
function ago(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? "دلوقتي" : m < 60 ? `من ${m} دقيقة` : m < 1440 ? `من ${Math.floor(m / 60)} ساعة` : `من ${Math.floor(m / 1440)} يوم`; }
function renderHome() {
  const list = [...S.projects].sort((a, b) => b.updated - a.updated);
  $("#home-body").innerHTML = `
    <button class="cta" id="h-new"><span class="pl">＋</span><div><b>مشروع جديد</b><small>موقع، لعبة، تطبيق ويب أو أي لغة</small></div></button>
    <div class="sec">مشاريعك (${list.length})</div>` +
    (list.length ? list.map((p) => { const t = TEMPLATES.find((x) => x.id === p.tpl); return `<div class="pcard" data-id="${p.id}"><div class="pic">${t ? t.icon : "📁"}</div><div style="flex:1;min-width:0"><b>${esc(p.name)}</b><small>${Object.keys(p.files).length} ملف · ${ago(p.updated)}</small></div><button class="x" data-m="${p.id}">⋮</button></div>`; }).join("") : `<div class="empty">لسه مفيش مشاريع.<br>ابدأ بمشروع جديد من فوق ⬆️</div>`) +
    `<button class="act" id="h-imp" style="margin-top:14px"><span>📦</span>استيراد مشروع من ملف ZIP</button>`;
  $("#h-new").onclick = newProjectSheet;
  $("#h-imp").onclick = () => pickFiles(importFiles, true);
  document.querySelectorAll(".pcard").forEach((c) => (c.onclick = (e) => { if (e.target.dataset.m) return projMenu(e.target.dataset.m); openProject(c.dataset.id); }));
}
function newProjectSheet() {
  openSheet(`<h3>اختار نوع المشروع</h3><div class="tgrid">${TEMPLATES.map((t) => `<button class="tpl" data-t="${t.id}"><i>${t.icon}</i><b>${t.name}</b><small>${t.desc}</small></button>`).join("")}</div>`);
  document.querySelectorAll(".tpl").forEach((b) => (b.onclick = async () => {
    const t = TEMPLATES.find((x) => x.id === b.dataset.t); closeSheet();
    const name = await ask("اسم المشروع", t.name, "إنشاء"); if (!name) return;
    const p = {id: uid(), name, tpl: t.id, files: {...t.files}, created: Date.now(), updated: Date.now()};
    S.projects.push(p); persist(); openProject(p.id, t.open);
  }));
}
function projMenu(id) {
  const p = S.projects.find((x) => x.id === id);
  actions(p.name, [
    {i: "✏️", t: "إعادة تسمية", f: async () => { const n = await ask("الاسم الجديد", p.name, "حفظ"); if (n) { p.name = n; persist(); renderHome(); } }},
    {i: "📑", t: "نسخ المشروع", f: () => { S.projects.push({...p, id: uid(), name: p.name + " (نسخة)", files: {...p.files}, updated: Date.now()}); persist(); renderHome(); }},
    {i: "📦", t: "تصدير ZIP", f: () => exportZip(p)},
    {i: "🗑", t: "حذف المشروع", d: 1, f: () => { S.projects = S.projects.filter((x) => x.id !== id); if (S.set.cur === id) { S.set.cur = null; S.set.tabs = []; } persist(); renderHome(); }}
  ]);
}
function openProject(id, file) {
  if (S.set.cur !== id) { S.states.clear(); S.diag = {}; S.pv.page = null; S.set.cur = id; S.set.tabs = []; S.set.active = null; }
  const p = proj(); p.updated = Date.now();
  const first = file || S.set.active || Object.keys(p.files).find((f) => /^index\.html?$/.test(f)) || Object.keys(p.files)[0];
  persist(); show("code"); if (first) openFile(first); else mountEmpty();
  refreshAll();
}

/* ---------- editor ---------- */
const langComp = new Compartment();
let view;
const themeObj = () => BUILTIN.concat(S.exts.flatMap((e) => e.themes.map((t) => t.p))).find((t) => t.id === S.set.theme) || BUILTIN[0];
const EXT_LANG = {js: "javascript", mjs: "javascript", jsx: "javascriptreact", ts: "typescript", tsx: "typescriptreact", html: "html", htm: "html", css: "css", scss: "scss", json: "json", py: "python", java: "java", cpp: "cpp", cc: "cpp", c: "c", h: "c", rs: "rust", go: "go", php: "php", sql: "sql", md: "markdown", xml: "xml", yml: "yaml", yaml: "yaml", sh: "shellscript", kt: "kotlin", rb: "ruby", cs: "csharp", dart: "dart", lua: "lua", swift: "swift"};
function bodyConv(b) {
  b = Array.isArray(b) ? b.join("\n") : String(b);
  return b.replace(/\$\{(\d+)\|([^,|}]*)[^}]*\|\}/g, "${$1:$2}").replace(/\$(\d+)/g, "${$1}").replace(/\$\{(\d+)\}/g, (m, n) => (n === "0" ? "${}" : m)).replace(/\$(TM_\w+|CURRENT_\w+|CLIPBOARD)/g, "");
}
function snippetSource(path) {
  const id = EXT_LANG[(path.split(".").pop() || "").toLowerCase()]; const items = [];
  for (const e of S.exts) for (const sn of (e.snippets[id] || [])) for (const pre of [].concat(sn.prefix)) items.push(snippetCompletion(bodyConv(sn.body), {label: pre, detail: sn.description || e.name, type: "text", boost: -1}));
  if (!items.length) return [];
  return [EditorState.languageData.of(() => [{autocomplete: (ctx) => { const w = ctx.matchBefore(/[\w.$-]+/); if (!w && !ctx.explicit) return null; return {from: w ? w.from : ctx.pos, options: items, validFor: /^[\w.$-]*$/}; }}])];
}
function makeState(path, doc) {
  return EditorState.create({doc, extensions: [
    lineNumbers(), highlightActiveLineGutter(), foldGutter(), history(), drawSelection(), dropCursor(), indentOnInput(), bracketMatching(), closeBrackets(), highlightActiveLine(),
    autocompletion(), indentUnit.of("  "), lintGutter(),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab]),
    EditorView.contentAttributes.of({autocorrect: "off", autocapitalize: "off", spellcheck: "false", inputmode: "text", enterkeyhint: "enter"}),
    makeTheme(themeObj()), EditorView.theme({".cm-content,.cm-gutters": {fontSize: S.set.font + "px"}}),
    S.set.wrap ? EditorView.lineWrapping : [], snippetSource(path), langComp.of([]),
    linter(async (v) => {
      if (v.state.doc.length > 150000) return [];
      const d = await analyze(path, v.state.doc.toString(), files()); const old = S.diag[path] || []; S.diag[path] = d; if (old.length !== d.length || (d[0] && old[0] && d[0].from !== old[0].from)) updateBadges();
      return d.map((x) => ({from: x.from, to: x.to, severity: x.severity, message: x.message, source: x.kind === "syntax" ? "فعلي" : x.kind === "approx" ? "تقريبي" : "قاعدة"}));
    }, {delay: 1200}),
    EditorView.updateListener.of((u) => { if (u.docChanged && S.set.active) { dirtyDoc = [S.set.active, u.state]; flushSoon(); saveSoon(); } })
  ]});
}
function ensureView() {
  if (view) return;
  view = new EditorView({parent: $("#editor"), state: EditorState.create({doc: ""})});
  $(".editor-wrap").addEventListener("click", (e) => { if (!view.hasFocus && !e.target.closest(".cm-content")) view.focus(); });
  $("#editor").addEventListener("focusin", () => document.body.classList.add("kb"));
  $("#editor").addEventListener("focusout", () => setTimeout(() => { if (!document.activeElement || !$("#editor").contains(document.activeElement)) document.body.classList.remove("kb"); }, 80));
}
function mountEmpty() { ensureView(); view.setState(EditorState.create({doc: "", extensions: [EditorState.readOnly.of(true)]})); $("#t-file").textContent = "لا يوجد ملف"; renderTabs(); }
async function openFile(path, pos) {
  const p = proj(); if (!p || p.files[path] == null) return;
  ensureView();
  if (S.set.active && S.set.active !== path && p.files[S.set.active] != null) S.states.set(S.set.active, view.state);
  if (!S.set.tabs.includes(path)) S.set.tabs.push(path);
  S.set.active = path;
  const st = S.states.get(path) || makeState(path, p.files[path]);
  const isData = p.files[path].startsWith("data:") && !/^data:(text|application\/json)/.test(p.files[path]);
  view.setState(isData ? EditorState.create({doc: "(ملف ثنائي: " + Math.round(p.files[path].length * .75 / 1024) + " KB)", extensions: [EditorState.readOnly.of(true), makeTheme(themeObj())]}) : st);
  $("#t-proj").textContent = p.name; $("#t-file").textContent = path + " · " + langName(path);
  renderTabs(); saveSoon();
  if (isData) return;
  loadLang(path).then((sup) => { if (sup && S.set.active === path) view.dispatch({effects: langComp.reconfigure(sup)}); });
  if (pos != null) view.dispatch({selection: {anchor: Math.min(pos, view.state.doc.length)}, effects: EditorView.scrollIntoView(Math.min(pos, view.state.doc.length), {y: "center"})});
}
function closeTab(path) {
  S.set.tabs = S.set.tabs.filter((t) => t !== path); S.states.delete(path);
  if (S.set.active === path) { S.set.active = null; const n = S.set.tabs[S.set.tabs.length - 1]; if (n) openFile(n); else { mountEmpty(); } }
  renderTabs(); persist();
}
function renderTabs() {
  $("#tabs").innerHTML = S.set.tabs.map((t) => { const d = S.diag[t] || [], e = d.some((x) => x.severity === "error"), w = d.some((x) => x.severity === "warning");
    return `<div class="tab ${t === S.set.active ? "on" : ""}" data-t="${esc(t)}">${e ? '<i class="dot e"></i>' : w ? '<i class="dot w"></i>' : ""}${esc(t.split("/").pop())}<u data-x="${esc(t)}">✕</u></div>`; }).join("");
  $("#tabs").querySelectorAll(".tab").forEach((el) => (el.onclick = (ev) => { if (ev.target.dataset.x) return closeTab(ev.target.dataset.x); openFile(el.dataset.t); }));
  const on = $("#tabs .on"); if (on) on.scrollIntoView({inline: "center", block: "nearest"});
}
function applyTheme() { const keep = S.set.active; S.states.clear(); if (keep && proj()) openFile(keep); }
$("#b-undo").onclick = () => view && undo(view);
$("#b-redo").onclick = () => view && redo(view);
$("#b-files").onclick = openDrawer;
$("#d-close").onclick = closeDrawer;

const KEYS = [["⇥", "tab"], ["◀", "left"], ["▶", "right"], "{}", "()", "[]", "<", ">", "=", ";", ":", '"', "'", "/", "!", ".", ",", "#", "$", "&", "|", "\\", "`", "_", "-", "+", "*", "%", "?", "@", "~", "^"];
KEYS.forEach((k) => {
  const b = document.createElement("button"); const lab = Array.isArray(k) ? k[0] : k; b.textContent = lab; if (Array.isArray(k)) b.className = "sp";
  b.onpointerdown = (e) => e.preventDefault();
  b.onclick = () => {
    if (!view) return; const r = view.state.selection.main;
    if (Array.isArray(k)) {
      if (k[1] === "tab") view.dispatch({changes: {from: r.from, to: r.to, insert: "  "}, selection: {anchor: r.from + 2}});
      else view.dispatch({selection: {anchor: Math.max(0, Math.min(view.state.doc.length, r.head + (k[1] === "left" ? -1 : 1)))}});
    } else if (k.length === 2 && "{}()[]".includes(k)) view.dispatch({changes: {from: r.from, to: r.to, insert: k}, selection: {anchor: r.from + 1}});
    else view.dispatch({changes: {from: r.from, to: r.to, insert: k}, selection: {anchor: r.from + k.length}});
    view.focus();
  };
  $("#keybar").appendChild(b);
});

/* ---------- files drawer ---------- */
const COL = {html: "#fb923c", css: "#38bdf8", js: "#facc15", json: "#a3e635", py: "#60a5fa", java: "#f87171", md: "#cbd5e1", cpp: "#818cf8", rs: "#fdba74", go: "#67e8f9", sql: "#f0abfc", ts: "#60a5fa"};
function renderTree() {
  const p = proj(); if (!p) return;
  $("#tree").innerHTML = Object.keys(p.files).sort().map((f) => { const e = (f.split(".").pop() || "").toLowerCase(), d = S.diag[f] || [], er = d.filter((x) => x.severity === "error").length;
    return `<button class="fi ${f === S.set.active ? "on" : ""}" data-f="${esc(f)}"><span class="ic" style="background:${COL[e] || "#94a3b8"}">${esc(e.slice(0, 3).toUpperCase() || "TXT")}</span><span class="n">${esc(f)}</span>${er ? `<span class="tag" style="background:#fb718533;color:#fb7185">${er}</span>` : ""}<span class="m" data-m="${esc(f)}">⋮</span></button>`; }).join("");
  $("#tree").querySelectorAll(".fi").forEach((b) => (b.onclick = (e) => { if (e.target.dataset.m) return fileMenu(e.target.dataset.m); closeDrawer(); show("code"); openFile(b.dataset.f); }));
}
function fileMenu(f) {
  actions(f, [
    {i: "✏️", t: "إعادة تسمية / نقل", f: async () => { const n = await ask("الاسم الجديد (ممكن مسار)", f, "حفظ"); if (!n || n === f) return; const p = proj(); if (p.files[n] != null) return toast("الاسم موجود"); p.files[n] = p.files[f]; delete p.files[f]; S.states.delete(f); S.set.tabs = S.set.tabs.map((t) => (t === f ? n : t)); if (S.set.active === f) S.set.active = null; openFile(n); persist(); renderTree(); refreshAll(); } },
    {i: "🗑", t: "حذف الملف", d: 1, f: () => { const p = proj(); delete p.files[f]; delete S.diag[f]; closeTab(f); persist(); renderTree(); refreshAll(); }}
  ]);
}
$("#d-new").onclick = async () => { const n = await ask("اسم الملف", "", "إنشاء", "مثال: app.js أو src/main.py"); if (!n) return; const p = proj(); if (p.files[n] != null) return toast("الاسم موجود"); p.files[n] = ""; persist(); closeDrawer(); show("code"); openFile(n); refreshAll(); };
$("#d-imp").onclick = () => pickFiles(importFiles, false);
$("#d-zip").onclick = () => exportZip(proj());

/* ---------- import/export ---------- */
function pickFiles(cb, asProject, accept) {
  const i = $("#file-in"); i.value = ""; i.accept = accept || ""; i.onchange = () => cb([...i.files], asProject); i.click();
}
const dataUrlToBin = (u) => { const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(u); return m && m[2] ? Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0)) : null; };
async function readAny(f) {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder("utf-8", {fatal: true}).decode(buf); } catch (_) {
    let s = "", b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return "data:" + (f.type || "application/octet-stream") + ";base64," + btoa(s);
  }
}
async function importFiles(list, asProject) {
  if (!list.length) return;
  const zips = list.filter((f) => /\.zip$/i.test(f.name));
  if (zips.length) {
    for (const z of zips) {
      const zip = await JSZip.loadAsync(z), fl = {};
      for (const [n, e] of Object.entries(zip.files)) { if (e.dir || /(^|\/)(node_modules|\.git)\//.test(n)) continue; const u8 = await e.async("uint8array"); try { fl[n] = new TextDecoder("utf-8", {fatal: true}).decode(u8); } catch (_) { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); fl[n] = "data:application/octet-stream;base64," + btoa(s); } }
      const p = {id: uid(), name: z.name.replace(/\.zip$/i, ""), tpl: "", files: fl, created: Date.now(), updated: Date.now()}; S.projects.push(p);
    }
    persist(); toast("اتضاف المشروع"); return renderHome();
  }
  if (asProject || !proj()) return toast("اختار ملف ZIP");
  for (const f of list) proj().files[f.name] = await readAny(f);
  persist(); renderTree(); toast(`اتضاف ${list.length} ملف`); refreshAll();
}
async function exportZip(p) {
  const zip = new JSZip();
  for (const [n, c] of Object.entries(p.files)) { const bin = dataUrlToBin(c); if (bin) zip.file(n, bin); else zip.file(n, c); }
  const b64 = await zip.generateAsync({type: "base64"}), name = p.name.replace(/[^\w\u0600-\u06FF-]+/g, "_") + ".zip";
  if (window.Android && Android.saveFile) { const r = Android.saveFile(name, "application/zip", b64); toast(r || "اتحفظ في التنزيلات"); }
  else { const a = document.createElement("a"); a.href = "data:application/zip;base64," + b64; a.download = name; a.click(); toast("جاري التحميل"); }
}

/* ---------- preview ---------- */
const BRIDGE = `(function(){var P=function(t,a){parent.postMessage({__ms:1,t:t,a:a},'*')};var D=__INIT__;
var st={getItem:function(k){return k in D?D[k]:null},setItem:function(k,v){D[k]=String(v);P('ls',JSON.stringify(D))},removeItem:function(k){delete D[k];P('ls',JSON.stringify(D))},clear:function(){D={};P('ls','{}')},key:function(i){return Object.keys(D)[i]||null},get length(){return Object.keys(D).length}};
try{Object.defineProperty(window,'localStorage',{value:st,configurable:true})}catch(e){}
['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){var a=[].slice.call(arguments).map(function(x){try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}});P(k,a.join(' '));try{o.apply(console,arguments)}catch(e){}}});
window.addEventListener('error',function(e){P('error',(e.message||'خطأ')+(e.lineno?' (سطر '+e.lineno+')':''))});
window.addEventListener('unhandledrejection',function(e){P('error','Promise: '+((e.reason&&e.reason.message)||e.reason))});
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a){var h=a.getAttribute('href');if(h&&!/^(https?:|#|mailto:|tel:|javascript:)/.test(h)){e.preventDefault();P('nav',h)}}},true);
})();`;
function bridge() { const p = proj(); return "<script>" + BRIDGE.replace("__INIT__", JSON.stringify((p && p.ls) || {}).replace(/</g, "\\u003c")) + "</" + "script>"; }
function resolve(from, href) {
  href = href.split(/[?#]/)[0]; if (href.startsWith("/")) return href.slice(1);
  const parts = from.split("/").slice(0, -1);
  for (const s of href.split("/")) { if (s === "..") parts.pop(); else if (s && s !== ".") parts.push(s); }
  return parts.join("/");
}
function buildPage(page) {
  const f = files(); let h = f[page]; if (h == null) return "<h3 style='font-family:sans-serif'>الصفحة مش موجودة: " + esc(page) + "</h3>";
  h = h.replace(/<link\b[^>]*>/gi, (tag) => { if (!/stylesheet/i.test(tag)) return tag; const m = /href=["']([^"']+)["']/i.exec(tag); if (m) { const n = resolve(page, m[1]); if (f[n] != null) return `<style>\n${f[n]}\n</style>`; } return tag; });
  h = h.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, a, src, b) => { const n = resolve(page, src); return f[n] != null ? `<script${a}${b}>\n${f[n].replace(/<\/script/gi, "<\\/script")}\n</` + `script>` : m; });
  h = h.replace(/(<(?:img|source|video|audio)\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (m, a, src, c) => { const n = resolve(page, src); return f[n] && f[n].startsWith("data:") ? a + f[n] + c : m; });
  const b = bridge();
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (x) => x + b) : b + h;
}
const clog = (k, t) => { const l = $("#c-list"), d = document.createElement("div"); d.className = k === "error" ? "e" : k === "warn" ? "w" : k === "info" ? "i" : ""; d.textContent = t; l.appendChild(d); while (l.children.length > 200) l.firstChild.remove(); l.scrollTop = l.scrollHeight; $("#c-count").textContent = l.children.length + " سطر"; };
function runPreview(page) {
  if (S.set.active && /\.py$/i.test(S.set.active) && !page) { if (!S.set.py) { toast("فعّل بايثون من المتجر > لغات"); ST.tab = "lang"; return show("ext"); } return runPython(files()[S.set.active]); }
  const f = files(), htmls = Object.keys(f).filter((n) => /\.html?$/i.test(n));
  page = page || (S.set.active && /\.html?$/i.test(S.set.active) ? S.set.active : htmls.find((n) => /^index\.html?$/i.test(n)) || htmls[0]);
  $("#c-list").innerHTML = ""; $("#c-count").textContent = "";
  if (!page) {
    if (S.set.active && /\.(js|mjs)$/i.test(S.set.active) && window.Android && Android.startNode && /\brequire\(|process\.(env|argv|exit)|from\s+['"]node:/.test(f[S.set.active])) { SR.tab = "node"; SR.entry = S.set.active; show("srv"); toast("ده كود Node. اضغط تشغيل في التبويب"); return; }
    if (S.set.active && /\.(js|mjs)$/i.test(S.set.active)) { S.pv.page = S.set.active; $("#p-page").textContent = S.set.active + " (تشغيل JS)"; $("#pv").srcdoc = "<!doctype html><body style='font:14px system-ui;padding:16px;color:#555'>الناتج في الكونسول تحت ⬇️" + bridge() + "<script>\n" + f[S.set.active].replace(/<\/script/gi, "<\\/script") + "\n</" + "script>"; return; }
    S.pv.page = "-"; $("#p-page").textContent = "—"; $("#pv").srcdoc = "<body style='font:15px system-ui;padding:24px;text-align:center;color:#555;direction:rtl'>مفيش صفحة HTML ولا ملف JS للتشغيل.<br>اللغة دي للتحرير وكشف الأخطاء فقط حالياً.</body>"; return;
  }
  S.pv.page = page; $("#p-page").textContent = page; $("#pv").srcdoc = buildPage(page);
}
window.addEventListener("message", (e) => {
  const d = e.data; if (!d || !d.__ms || e.source !== $("#pv").contentWindow) return;
  if (d.t === "nav") { const n = resolve(S.pv.page || "index.html", d.a); if (files()[n] != null) runPreview(n); else clog("warn", "رابط لملف مش موجود: " + d.a); }
  else if (d.t === "ls") { const p = proj(); if (p) { try { p.ls = JSON.parse(d.a); saveSoon(); } catch (_) {} } }
  else clog(d.t, d.a);
});
$("#b-run").onclick = () => { S.pv.page = null; if (S.set.active && /\.py$/i.test(S.set.active)) return runPreview(); show("prev"); runPreview(); };
$("#p-reload").onclick = () => runPreview(S.pv.page && S.pv.page !== "-" && !/ \(/.test(S.pv.page) ? S.pv.page : undefined);
$("#p-full").onclick = () => document.body.classList.toggle("full");
$("#c-clear").onclick = () => { $("#c-list").innerHTML = ""; $("#c-count").textContent = ""; };
$("#devseg").querySelectorAll("button").forEach((b) => (b.onclick = () => { $("#devseg .on").classList.remove("on"); b.classList.add("on"); $("#frame").style.width = b.dataset.w; }));

/* ---------- problems & insights ---------- */
async function analyzeAll() {
  const f = files(), res = {};
  for (const [n, c] of Object.entries(f)) {
    if (c.startsWith("data:")) continue;
    const k = n + "\0" + c.length + "\0" + hash(c); let d = S.acache.get(k);
    if (!d) { d = await analyze(n, c, f); S.acache.set(k, d); if (S.acache.size > 400) S.acache.delete(S.acache.keys().next().value); }
    res[n] = d;
  }
  S.diag = res; return res;
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i += Math.max(1, s.length >> 10)) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function updateBadges() {
  const n = Object.values(S.diag).reduce((a, d) => a + d.filter((x) => x.severity === "error").length, 0), el = $("#n-prob");
  el.hidden = !n; el.textContent = n; if (S.screen === "code") renderTabs();
}
let rT; function refreshAll() { clearTimeout(rT); rT = setTimeout(async () => { await analyzeAll(); updateBadges(); if (S.screen === "prob") renderProblems(); }, 400); }
async function renderProblems(fresh) {
  const p = proj(), body = $("#prob-body");
  if (!p) { body.innerHTML = `<div class="empty">افتح مشروع الأول</div>`; return; }
  if (fresh) body.innerHTML = `<div class="empty">جاري التحليل…</div>`;
  const diag = await analyzeAll(); updateBadges();
  let e = 0, w = 0, i = 0; for (const d of Object.values(diag)) for (const x of d) x.severity === "error" ? e++ : x.severity === "warning" ? w++ : i++;
  let h = `<div class="stats"><div class="st e"><b>${e}</b><small>أخطاء</small></div><div class="st w"><b>${w}</b><small>تحذيرات</small></div><div class="st i"><b>${i}</b><small>ملاحظات</small></div></div>`;
  const ord = {error: 0, warning: 1, info: 2};
  const entries = Object.entries(diag).filter(([, d]) => d.length);
  if (!entries.length) h += `<div class="ok">✨ مفيش مشاكل في ${Object.keys(p.files).length} ملف</div>`;
  for (const [n, d] of entries) {
    const text = p.files[n]; h += `<div class="pf">${esc(n)}</div>`;
    for (const x of [...d].sort((a, b) => ord[a.severity] - ord[b.severity] || a.from - b.from).slice(0, 40)) {
      const line = text.slice(0, x.from).split("\n").length, tag = x.kind === "syntax" ? `<span class="tag">فعلي</span>` : x.kind === "approx" ? `<span class="tag h">تقريبي</span>` : `<span class="tag h">قاعدة</span>`;
      h += `<button class="pb" data-f="${esc(n)}" data-p="${x.from}"><i class="k ${x.severity}"></i><div><p>${esc(x.message)}${tag}</p><small>سطر ${line}</small></div></button>`;
    }
  }
  // insights
  const langs = {}; let tl = 0, tb = 0;
  for (const [n, c] of Object.entries(p.files)) { if (c.startsWith("data:")) { tb += c.length * .75; continue; } const ln = c.split("\n").length; langs[langName(n)] = (langs[langName(n)] || 0) + ln; tl += ln; tb += c.length; }
  const mx = Math.max(1, ...Object.values(langs));
  h += `<div class="sec" style="margin-top:20px">تحليل المشروع</div><div class="card"><div class="kv"><span>الملفات</span><b>${Object.keys(p.files).length}</b></div><div class="kv"><span>إجمالي الأسطر</span><b>${tl}</b></div><div class="kv"><span>الحجم</span><b>${(tb / 1024).toFixed(1)} KB</b></div></div>`;
  h += `<div class="card"><h3>اللغات (بالأسطر)</h3>${Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i style="width:${Math.max(4, v / mx * 60)}%"></i><b>${v}</b></div>`).join("")}</div>`;
  const a = S.set.active; if (a && p.files[a] != null && !p.files[a].startsWith("data:")) { const s = insights(a, p.files[a]); h += `<div class="card"><h3>الملف الحالي: <span dir="ltr">${esc(a)}</span></h3><div class="kv"><span>أسطر</span><b>${s.lines}</b></div><div class="kv"><span>كلمات</span><b>${s.words}</b></div><div class="kv"><span>دوال (تقدير)</span><b>${s.functions}</b></div><div class="kv"><span>أسطر تعليقات</span><b>${s.comments}</b></div><div class="kv"><span>أسطر فاضية</span><b>${s.blank}</b></div></div>`; }
  body.innerHTML = h;
  body.querySelectorAll(".pb").forEach((b) => (b.onclick = () => { show("code"); openFile(b.dataset.f, +b.dataset.p); }));
}
$("#pr-re").onclick = () => { S.acache.clear(); renderProblems(true); };

/* ---------- extensions & settings ---------- */
function renderLook() {
  const all = BUILTIN.map((t) => t).concat(S.exts.flatMap((e) => e.themes.map((t) => t.p)));
  const sw = (t) => `<i><s style="background:${t.bg};border:1px solid #fff2"></s><s style="background:${t.c.keyword}"></s><s style="background:${t.c.string}"></s><s style="background:${t.c.fn}"></s></i>`;
  $("#st-body").innerHTML = `
    <div class="sec">الثيم</div><div class="themes">${all.map((t) => `<button class="th ${t.id === S.set.theme ? "on" : ""}" data-t="${esc(t.id)}">${sw(t)}${esc(t.name)}</button>`).join("")}</div>
    <div class="sec" style="margin-top:18px">المحرر</div>
    <div class="card"><div class="row"><span>حجم الخط</span><input type="range" min="11" max="22" value="${S.set.font}" id="x-font"><b id="x-fv">${S.set.font}</b></div>
    <div class="row"><span style="flex:1">التفاف الأسطر</span><button class="sw ${S.set.wrap ? "on" : ""}" id="x-wrap"></button></div></div>
    <div class="sec" style="margin-top:18px">إضافات VS Code</div>
    <button class="btn" id="x-add">تثبيت إضافة من ملف (.vsix أو ثيم .json)</button>
    <p class="note">نزّل ملف <b>.vsix</b> من موقع open-vsx.org وارفعه هنا. بنقرأ منه <b>الثيمات</b> و<b>الـ Snippets</b> بس.</p>
    <div class="card" style="margin-top:12px">${S.exts.length ? S.exts.map((e) => `<div class="ext"><b>${esc(e.name)}</b> <span style="color:#8b8fb5">v${esc(e.version)}</span><small>${e.themes.length} ثيم · ${Object.values(e.snippets).reduce((a, b) => a + b.length, 0)} snippet${e.skipped.length ? " · غير مدعوم: " + esc(e.skipped.join("، ")) : ""}</small><button class="chip" data-del="${esc(e.id)}" style="margin-top:6px;color:#fb7185">حذف</button></div>`).join("") : `<div class="note" style="margin:0">مفيش إضافات متثبتة.</div>`}</div>
    <div class="card"><h3>إيه المدعوم وإيه لأ</h3><p class="note" style="margin-top:0">✅ ثيمات الألوان · ✅ Snippets · ✅ أكتر من 100 لغة بالتلوين<br>❌ تشغيل كود الإضافة نفسها (محتاج بيئة Node الخاصة بـ VS Code) · ❌ Language Servers · ❌ Debuggers · ❌ ملفات TextMate grammar الجديدة (بنستخدم محرك التلوين الداخلي)</p></div>`;
  $("#st-body").querySelectorAll(".th").forEach((b) => (b.onclick = () => { S.set.theme = b.dataset.t; persist(); applyTheme(); renderLook(); }));
  $("#x-font").oninput = (e) => { S.set.font = +e.target.value; $("#x-fv").textContent = S.set.font; };
  $("#x-font").onchange = () => { persist(); applyTheme(); };
  $("#x-wrap").onclick = () => { S.set.wrap = !S.set.wrap; persist(); applyTheme(); renderLook(); };
  $("#x-add").onclick = () => pickFiles(installExt, false, ".vsix,.zip,.json");
  $("#st-body").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { S.exts = S.exts.filter((e) => e.id !== b.dataset.del); if (!themeObj() || !BUILTIN.concat(S.exts.flatMap((e) => e.themes.map((t) => t.p))).some((t) => t.id === S.set.theme)) S.set.theme = "neon"; persist(); applyTheme(); renderLook(); }));
}
async function installExt(list) { if (list[0]) return installBlob(list[0], list[0].name); }
async function installBlob(f, fname) {
  if (!f) return;
  try {
    if (/\.json$/i.test(fname)) {
      const j = parseJsonc(await f.text()); if (!j.colors && !j.tokenColors) throw new Error("مش ملف ثيم VS Code");
      const label = j.name || fname.replace(/\.json$/i, ""), p = fromVSCode(j, label);
      S.exts.push({id: "t" + uid(), name: label, version: "1", themes: [{label, p}], snippets: {}, skipped: []});
      S.set.theme = p.id; persist(); applyTheme(); renderStore(); return toast(`ثيم "${label}" اتثبت (${p.mapped} لون)`);
    }
    const zip = await JSZip.loadAsync(f), pk = zip.file("extension/package.json") || zip.file("package.json");
    if (!pk) throw new Error("مفيش package.json، الملف مش إضافة VS Code");
    const base = pk.name.replace(/package\.json$/, ""), pj = JSON.parse(await pk.async("string")), c = pj.contributes || {};
    const ext = {id: (pj.publisher || "x") + "." + pj.name, name: pj.displayName && !pj.displayName.startsWith("%") ? pj.displayName : pj.name, version: pj.version || "?", themes: [], snippets: {}, skipped: []};
    for (const t of c.themes || []) { const fl = zip.file(base + t.path.replace(/^\.\//, "")); if (!fl) continue; try { const lab = (t.label && !t.label.startsWith("%")) ? t.label : (t.id || ext.name); ext.themes.push({label: lab, p: fromVSCode(parseJsonc(await fl.async("string")), lab)}); } catch (_) {} }
    for (const s of c.snippets || []) { const fl = zip.file(base + s.path.replace(/^\.\//, "")); if (!fl) continue; try { const j = parseJsonc(await fl.async("string")); (ext.snippets[s.language] = ext.snippets[s.language] || []).push(...Object.values(j).filter((x) => x && x.prefix && x.body)); } catch (_) {} }
    if (c.grammars) ext.skipped.push("تلوين TextMate"); if (c.commands || pj.main || pj.browser) ext.skipped.push("كود الإضافة"); if (c.debuggers) ext.skipped.push("Debuggers"); if (c.languages && !c.grammars) ext.skipped.push("تعريف لغات");
    if (!ext.themes.length && !Object.keys(ext.snippets).length) { actions("الإضافة دي مش مدعومة", [{i: "ℹ️", t: `"${ext.name}" ما فيهاش ثيمات ولا snippets. اللي فيها: ${ext.skipped.join("، ") || "غير معروف"}`, f() {}}]); return; }
    S.exts = S.exts.filter((e) => e.id !== ext.id).concat(ext);
    if (ext.themes[0]) S.set.theme = ext.themes[0].p.id;
    persist(); applyTheme(); renderStore(); toast(`اتثبتت "${ext.name}": ${ext.themes.length} ثيم`);
  } catch (e) { toast("فشل التثبيت: " + (e.message || e)); }
}

/* ---------- android back ---------- */
window.__back = () => {
  if ($("#sheet").classList.contains("open")) { closeSheet(); return true; }
  if ($("#drawer").classList.contains("open")) { closeDrawer(); return true; }
  if (document.body.classList.contains("full")) { document.body.classList.remove("full"); return true; }
  if (S.screen !== "home") { show("home"); return true; }
  return false;
};
window.addEventListener("error", (e) => toast("خطأ: " + e.message));
if (S.set.cur && !proj()) S.set.cur = null;
renderHome();
$("#glow").style.right = "0%";

/* ======================= v1.1: Store, Python pack, formatter, cookbook ======================= */
import {COOK, cookGroup} from "./cookbook.js";
const CDN = {py: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/", prettier: "https://cdn.jsdelivr.net/npm/prettier@3.3.3/"};
const dynImport = (u) => import(/* @vite-ignore */ u);
let pyP = null;
function getPy() {
  if (!pyP) pyP = dynImport(CDN.py + "pyodide.mjs").then((m) => m.loadPyodide({indexURL: CDN.py})).catch((e) => { pyP = null; throw e; });
  return pyP;
}
async function runPython(code) {
  S.pv.page = S.set.active; show("prev"); $("#c-list").innerHTML = ""; $("#p-page").textContent = S.set.active + " (Python)";
  $("#pv").srcdoc = "<body style='font:15px system-ui;padding:24px;text-align:center;color:#555;direction:rtl'>ناتج بايثون في الكونسول تحت ⬇️</body>";
  clog("info", "جاري تحميل بايثون (أول مرة بياخد وقت وبيحتاج إنترنت)…");
  try {
    const py = await getPy();
    py.setStdout({batched: (m) => clog("log", m)}); py.setStderr({batched: (m) => clog("error", m)});
    clog("info", "▶ تشغيل " + S.set.active);
    await py.runPythonAsync(code);
    clog("info", "✔ خلص");
  } catch (e) { clog("error", String(e.message || e).split("\n").slice(-6).join("\n")); }
}
const PRET = {js: ["babel", "babel"], mjs: ["babel", "babel"], jsx: ["babel", "babel"], ts: ["typescript", "typescript"], tsx: ["typescript", "typescript"], json: ["json", "babel"], html: ["html", "html"], htm: ["html", "html"], css: ["css", "postcss"], scss: ["scss", "postcss"], less: ["less", "postcss"], md: ["markdown", "markdown"], yml: ["yaml", "yaml"], yaml: ["yaml", "yaml"]};
async function formatCurrent() {
  const f = S.set.active; if (!f || !view) return toast("افتح ملف الأول");
  const e = f.split(".").pop().toLowerCase(), m = PRET[e];
  if (!m) return toast("التنسيق مش متاح للغة دي (JS, TS, HTML, CSS, JSON, MD, YAML)");
  toast("جاري تحميل أداة التنسيق…");
  try {
    const [pr, pl] = await Promise.all([dynImport(CDN.prettier + "standalone.mjs"), dynImport(CDN.prettier + "plugins/" + m[1] + ".mjs")]);
    const plugins = [pl.default || pl]; if (m[1] === "babel" || m[1] === "typescript") plugins.push((await dynImport(CDN.prettier + "plugins/estree.mjs")).default);
    const out = await (pr.format || pr.default.format)(view.state.doc.toString(), {parser: m[0], plugins, tabWidth: 2, singleQuote: false});
    view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: out}}); toast("✨ اتنسق");
  } catch (er) { toast("مش قادر ينسق: " + String(er.message || er).split("\n")[0].slice(0, 90)); }
}
function cookSheet() {
  const g = S.set.active ? cookGroup(S.set.active) : null;
  const groups = g ? [g] : Object.keys(COOK), names = {html: "HTML", css: "CSS", js: "JavaScript", py: "Python"};
  openSheet(`<h3>📚 مكتبة جاهزة ${g ? "(" + names[g] + ")" : ""}</h3><p class="note" style="margin:0 0 10px">اضغط على أي واحد يتحط عند المؤشر في الملف.</p>` + groups.map((k) => (g ? "" : `<div class="sec">${names[k]}</div>`) + COOK[k].map((x, i) => `<button class="act" data-g="${k}" data-i="${i}"><span>＋</span>${esc(x.t)}</button>`).join("")).join(""));
  $("#sheet").querySelectorAll(".act").forEach((b) => (b.onclick = () => { closeSheet(); insertCode(COOK[b.dataset.g][b.dataset.i].c); }));
}
function insertCode(c) {
  if (!S.set.active || !view) return toast("افتح ملف الأول");
  show("code"); const r = view.state.selection.main;
  view.dispatch({changes: {from: r.from, to: r.to, insert: c}, selection: {anchor: r.from + c.length}, scrollIntoView: true});
}
// special keys at the start of the key row
(() => {
  const kb = $("#keybar"), mk = (t, f, cls) => { const b = document.createElement("button"); b.textContent = t; b.className = "sp " + (cls || ""); b.onpointerdown = (e) => e.preventDefault(); b.onclick = f; return b; };
  kb.prepend(mk("✨ تنسيق", formatCurrent), mk("📚 جاهز", cookSheet), mk("⌨ كيبورد", () => view && view.focus()));
})();

const ST = {tab: "ext", q: "", cat: "Themes", res: null, busy: false};
function renderStore() {
  const tabs = [["ext", "إضافات"], ["lang", "لغات"], ["tool", "أدوات"], ["look", "مظهر"]];
  $("#ext-body").innerHTML = `<div class="seg2">${tabs.map(([k, n]) => `<button data-k="${k}" class="${ST.tab === k ? "on" : ""}">${n}</button>`).join("")}</div><div id="st-body"></div>`;
  $("#ext-body").querySelectorAll(".seg2 button").forEach((b) => (b.onclick = () => { ST.tab = b.dataset.k; renderStore(); }));
  ({ext: storeExt, lang: storeLang, tool: storeTool, look: renderLook})[ST.tab]();
}
async function openvsx(q, cat) {
  const u = `https://open-vsx.org/api/-/search?query=${encodeURIComponent(q)}${cat ? "&category=" + cat : ""}&size=20&sortBy=${q ? "relevance" : "downloadCount"}&sortOrder=desc`;
  const r = await fetch(u); if (!r.ok) throw new Error("HTTP " + r.status); return (await r.json()).extensions || [];
}
function storeExt() {
  const inst = new Set(S.exts.map((e) => e.id.toLowerCase()));
  $("#st-body").innerHTML = `
    <div class="card"><div class="row" style="padding:0"><input class="inp" id="q" style="margin:0;flex:1" placeholder="ابحث في Open VSX (مثال: dracula)" value="${esc(ST.q)}"><button class="chip" id="qgo">بحث</button></div>
    <div class="chips" style="margin-top:10px">${[["Themes", "ثيمات"], ["Snippets", "Snippets"], ["", "الكل"]].map(([k, n]) => `<button class="chip ${ST.cat === k ? "on" : ""}" data-c="${k}">${n}</button>`).join("")}</div>
    <p class="note">الإضافات بتتنزل من open-vsx.org (محتاج إنترنت). المطبّق عندنا: الثيمات والـ snippets بس. أي كود تاني جوه الإضافة بيتتجاهل.</p></div>
    <div id="res">${ST.busy ? '<div class="empty">جاري التحميل…</div>' : ""}</div>
    ${S.exts.length ? `<div class="sec" style="margin-top:16px">المتثبت</div><div class="card">${S.exts.map((e) => `<div class="ext"><b>${esc(e.name)}</b> <span style="color:#8b8fb5">v${esc(e.version)}</span><small>${e.themes.length} ثيم · ${Object.values(e.snippets).reduce((a, b) => a + b.length, 0)} snippet${e.skipped.length ? " · متجاهل: " + esc(e.skipped.join("، ")) : ""}</small><button class="chip" data-del="${esc(e.id)}" style="margin-top:6px;color:#fb7185">حذف</button></div>`).join("")}</div>` : ""}
    <button class="btn g" id="x-file" style="margin-top:12px">تثبيت من ملف (.vsix أو ثيم .json)</button>`;
  const go = async () => {
    ST.q = $("#q").value.trim(); ST.busy = true; $("#res").innerHTML = '<div class="empty">جاري البحث…</div>';
    try { ST.res = await openvsx(ST.q, ST.cat); } catch (e) { ST.res = null; $("#res").innerHTML = `<div class="empty">مفيش اتصال أو الموقع مش بيرد.<br><small>${esc(e.message)}</small></div>`; ST.busy = false; return; }
    ST.busy = false; drawRes();
  };
  const kind = (x) => { const t = ((x.displayName || "") + " " + x.name + " " + (x.description || "")).toLowerCase();
    if (ST.cat === "Themes" || /\b(theme|icon theme|color theme)\b/.test(t)) return ["w", "✔ ثيم: يشتغل"]; if (ST.cat === "Snippets" || /\bsnippets?\b/.test(t)) return ["w", "✔ Snippets: يشتغل"];
    return ["n", "✖ أداة لغة: مش بتشتغل هنا"]; };
  const drawRes = () => {
    $("#res").innerHTML = ST.res.length ? ST.res.map((x, i) => `<div class="rx"><img src="${esc((x.files || {}).icon || "")}" onerror="this.style.visibility='hidden'" alt=""><div class="rt"><b>${esc(x.displayName || x.name)}</b><small>${esc(x.namespace)} · v${esc(x.version)} · ⬇ ${(x.downloadCount || 0).toLocaleString("en")}</small><small>${esc((x.description || "").slice(0, 90))}</small><span class="xk ${kind(x)[0]}">${kind(x)[1]}</span></div><button class="chip ins" data-i="${i}">${inst.has((x.namespace + "." + x.name).toLowerCase()) ? "✔" : "تثبيت"}</button></div>`).join("") : '<div class="empty">مفيش نتائج</div>';
    $("#res").querySelectorAll(".ins").forEach((b) => (b.onclick = async () => {
      const x = ST.res[b.dataset.i]; b.textContent = "…";
      try { const r = await fetch(x.files.download); if (!r.ok) throw new Error("HTTP " + r.status); await installBlob(await r.blob(), "x.vsix"); ST.tab = "ext"; renderStore(); } catch (e) { b.textContent = "تثبيت"; toast("فشل التنزيل: " + (e.message || e)); }
    }));
  };
  $("#qgo").onclick = go; $("#q").onkeydown = (e) => { if (e.key === "Enter") go(); };
  $("#st-body").querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { ST.cat = b.dataset.c; ST.q = $("#q").value.trim(); go(); renderCatChips(); }));
  const renderCatChips = () => $("#st-body").querySelectorAll("[data-c]").forEach((b) => b.classList.toggle("on", b.dataset.c === ST.cat));
  $("#st-body").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { S.exts = S.exts.filter((e) => e.id !== b.dataset.del); if (!BUILTIN.concat(S.exts.flatMap((e) => e.themes.map((t) => t.p))).some((t) => t.id === S.set.theme)) S.set.theme = "neon"; persist(); applyTheme(); renderStore(); }));
  $("#x-file").onclick = () => pickFiles(installExt, false, ".vsix,.zip,.json");
  if (ST.res) drawRes(); else go();
}
function storeLang() {
  const n = (typeof Object !== "undefined") ? 100 : 0;
  $("#st-body").innerHTML = `
    <div class="card"><h3>تلوين وتحرير</h3><p class="note" style="margin-top:0">✔ جاهز جوه التطبيق: أكتر من ${n} لغة (JavaScript, TypeScript, Python, Java, C/C++, C#, PHP, Rust, Go, Kotlin, Swift, SQL, HTML, CSS, Markdown, YAML وغيرها). مفيش حاجة تنزلها للتلوين.</p></div>
    <div class="sec">تشغيل الكود</div>
    <div class="card"><div class="row" style="padding:0"><div style="flex:1"><b>HTML / CSS / JavaScript</b><div class="note" style="margin:2px 0 0">✔ جاهز، بيشتغل بدون نت</div></div><span class="tag">مدمج</span></div></div>
    <div class="card"><div class="row" style="padding:0"><div style="flex:1"><b>🐍 Python</b><div class="note" style="margin:2px 0 0">بيتنزل من الإنترنت (حوالي 10 ميجا) وبيشتغل جوه الجهاز. أول تشغيل بطيء. لو الكود فيه حلقة لا نهائية التطبيق هيهنج. مفيش input().</div></div><button class="chip" id="py-btn">${S.set.py ? "اختبار" : "تفعيل"}</button></div><div id="py-msg" class="note"></div></div>
    <div class="card"><div class="row" style="padding:0"><div style="flex:1"><b>Java · C++ · Rust · Go · غيرها</b><div class="note" style="margin:2px 0 0">تحرير وتلوين وكشف أخطاء بس. التشغيل محتاج مترجم مش ممكن جوه الموبايل حالياً.</div></div><span class="tag h">مش متاح</span></div></div>`;
  $("#py-btn").onclick = async () => {
    const m = $("#py-msg"); m.textContent = "جاري التنزيل…";
    try { const py = await getPy(); const v = await py.runPythonAsync("import sys; sys.version.split()[0]"); S.set.py = true; persist(); m.textContent = "✔ بايثون " + v + " شغال. افتح ملف .py واضغط تشغيل."; $("#py-btn").textContent = "اختبار"; }
    catch (e) { m.textContent = "فشل: محتاج إنترنت. " + String(e.message || e).slice(0, 80); }
  };
}
function storeTool() {
  $("#st-body").innerHTML = `
    <button class="act" id="t-cook"><span>📚</span><div style="flex:1;text-align:right"><b>مكتبة جاهزة</b><div class="note" style="margin:2px 0 0">أكواد جاهزة (زر، نموذج، حلقة، fetch...) بتتحط بضغطة. كمان في صف الأزرار تحت المحرر.</div></div></button>
    <button class="act" id="t-fmt"><span>✨</span><div style="flex:1;text-align:right"><b>تنسيق الكود (Prettier)</b><div class="note" style="margin:2px 0 0">بينظف الملف الحالي: JS, TS, HTML, CSS, JSON, Markdown, YAML. بيتنزل من النت أول مرة.</div></div></button>
    <button class="act" id="t-new"><span>🧪</span><div style="flex:1;text-align:right"><b>مشروع تعليمي</b><div class="note" style="margin:2px 0 0">ابدأ من مشروع جاهز وعدّل عليه (موقع، لعبة، مهام).</div></div></button>`;
  $("#t-cook").onclick = () => { if (!proj()) return toast("افتح مشروع الأول"); show("code"); cookSheet(); };
  $("#t-fmt").onclick = () => { if (!proj()) return toast("افتح مشروع الأول"); show("code"); formatCurrent(); };
  $("#t-new").onclick = () => { show("home"); newProjectSheet(); };
}


/* ======================= v2: server, Node, terminal ======================= */
const SR = {tab: "linux", entry: null, port: "8080", nport: "3000", poll: null, st: {}, termBuf: ""};
const hasNative = () => !!(window.Android && Android.startNode);
function pullBack(quiet) {
  const p = proj(); if (!p || !Android.pullProject) return 0;
  let r; try { r = JSON.parse(Android.pullProject(p.id)); } catch (_) { return 0; }
  if (!r.files) return 0; let n = 0;
  for (const [k, v] of Object.entries(r.files)) { if (p.files[k] !== v && !(p.files[k] || "").startsWith("data:")) { p.files[k] = v; n++; S.states.delete(k); } }
  if (n) { S.acache.clear(); persist(); if (S.set.active) { const a = S.set.active; S.set.active = null; openFile(a); } refreshAll(); }
  if (!quiet) toast(n ? `اترجع ${n} ملف للمشروع` + (r.skipped ? ` (اتخطى ${r.skipped} ملف ثنائي/كبير)` : "") : "مفيش تغييرات جديدة");
  return n;
}
function srvSync() { const p = proj(); if (!p) return null; pullBack(true); const r = Android.syncProject(p.id, JSON.stringify(p.files)); if (String(r).startsWith("ERR:")) { toast("فشل نسخ الملفات: " + r); return null; } return p.id; }
function stat() { try { return JSON.parse(Android.status()); } catch (_) { return {}; } }
function renderSrv() {
  clearInterval(SR.poll);
  const body = $("#srv-body");
  if (!proj()) { body.innerHTML = `<div class="empty">افتح مشروع الأول من تبويب مشاريع</div>`; return; }
  const tabs = [["linux", "VS Code"], ["host", "استضافة"], ["node", "Node"], ["term", "ترمنال"], ["info", "حدود"]];
  body.innerHTML = `<div class="seg2">${tabs.map(([k, n]) => `<button data-k="${k}" class="${SR.tab === k ? "on" : ""}">${n}</button>`).join("")}</div><div id="sr-body"></div>`;
  body.querySelectorAll(".seg2 button").forEach((b) => (b.onclick = () => { SR.tab = b.dataset.k; renderSrv(); }));
  if (!hasNative() && SR.tab !== "info") { $("#sr-body").innerHTML = `<div class="empty">السيرفر والترمنال بيشتغلوا جوه تطبيق الأندرويد بس، مش في المتصفح.</div>`; return; }
  ({linux: srvLinux, host: srvHost, node: srvNode, term: srvTerm, info: srvInfo})[SR.tab]();
}
const urls = (st, port) => (st.ips && st.ips.length ? st.ips : []).map((ip) => `http://${ip}:${port}/`);
const urlRows = (list) => list.map((u) => `<div class="url"><span>${esc(u)}</span><button class="chip" data-open="${esc(u)}">فتح</button><button class="chip" data-copy="${esc(u)}">نسخ</button></div>`).join("");
function wireUrls(root) {
  root.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => Android.openUrl(b.dataset.open)));
  root.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => { Android.copy(b.dataset.copy); toast("اتنسخ"); }));
}

function srvLinux() {
  const lx = () => { try { return JSON.parse(Android.linuxStatus()); } catch (_) { return {}; } };
  const draw = () => {
    const s = lx(), arm = s.abi === "arm64-v8a", [kind, msg] = String(s.state || "").split("|"), working = kind === "work" && s.svc, failed = kind === "error";
    let h = `<div class="card"><div class="row" style="padding:0"><b style="flex:1">VS Code حقيقي (code-server) جوه التطبيق</b><span class="badge ${s.up ? "on" : s.ready ? "off" : "bad"}">${s.up ? "شغال" : s.ready ? "واقف" : "مش متثبت"}</span></div>`;
    if (!arm) h += `<p class="note">الجهاز مش arm64 (${esc(s.abi || "؟")}). ده مش هيشتغل.</p>`;
    else if (!s.ready) {
      h += `<p class="note">أول مرة: هينزّل نظام Ubuntu صغير (~30MB) وVS Code بإضافاته (~270MB) ويفكهم. محتاج <b>~1.5GB</b> فاضيين (فاضل ${s.freeMB || "؟"}MB) ووقت وواي فاي. ممكن تقفل الشاشة والإشعار بيفضل شغال.</p>
      ${working ? `<div class="note" style="color:#22d3ee">${esc(msg || "")}</div>` : ""}${failed ? `<div class="note" style="color:#fb7185">فشل: ${esc(msg || "")}<br>اضغط تثبيت تاني، بيكمل من حيث وقف.</div>` : ""}
      ${working ? "" : `<button class="btn" id="lxi">${failed ? "إعادة المحاولة" : "تثبيت (تنزيل ~300MB)"}</button>`}`;
    } else {
      h += `<p class="note">RAM الجهاز: ${s.ramMB || "؟"}MB (متاح دلوقتي ${s.availMB || "؟"}MB). VS Code بياخد غالباً 500MB+ ومحتاج جهاز فيه 6GB رام تقريباً.</p>
      <button class="btn" id="lxs">${s.up ? "إيقاف" : "تشغيل VS Code على مشروعي"}</button>
      ${s.up ? `<button class="btn g" id="lxo" style="margin-top:8px">فتح المحرر</button>` : s.run ? `<div class="note">${esc(s.run)} · بيبدأ... أول تشغيل ممكن ياخد دقيقة. لو ما اشتغلش شوف السجل تحت.</div>` : ""}
      <button class="btn g" id="lxl" style="margin-top:8px">عرض السجل</button><pre class="term" id="lxlog" style="display:none;max-height:200px"></pre>
      <button class="btn g" id="lxp" style="margin-top:8px">⬇ رجّع الملفات المتعدلة للمشروع</button>
      <button class="chip" id="lxr" style="margin-top:10px;color:#fb7185">مسح لينكس وإعادة التثبيت</button>`;
    }
    h += `</div><p class="note">الإضافات اللي بتتثبت من جوه VS Code (من Open VSX) بتشتغل فعلاً لأنه VS Code حقيقي، بشرط تكون تدعم لينكس arm64. المحرر شغال على 127.0.0.1 بس (محدش على الواي فاي يشوفه) وبباسورد عشوائي خاص بالتطبيق. الملفات اللي بتعدلها هناك بترجع للمشروع بزر "رجّع الملفات" (وبتترجع تلقائياً قبل ما تشغله تاني، والملفات النصية بس، والمحذوف مش بيتحذف من المشروع). بعدها التصدير ZIP من تبويب مشاريع.</p>`;
    $("#sr-body").innerHTML = h;
    const q = (i) => $(i);
    if (q("#lxi")) q("#lxi").onclick = () => { Android.linuxInstall(); setTimeout(draw, 800); };
    if (q("#lxs")) q("#lxs").onclick = () => { if (s.up) { Android.linuxStop(); } else { pullBack(true); const id = srvSync(); if (!id) return; Android.linuxStart(id); } setTimeout(draw, 1200); };
    if (q("#lxp")) q("#lxp").onclick = () => pullBack(false);
    if (q("#lxo")) q("#lxo").onclick = () => Android.linuxOpen();
    if (q("#lxl")) q("#lxl").onclick = () => { const o = q("#lxlog"); o.style.display = "block"; o.textContent = Android.linuxLog() || "(فاضي)"; o.scrollTop = o.scrollHeight; };
    if (q("#lxr")) q("#lxr").onclick = () => { if (confirm("هيمسح كل بيانات لينكس وVS Code. متأكد؟")) { Android.linuxStop(); Android.linuxReset(); setTimeout(draw, 800); } };
  };
  draw(); clearInterval(SR.poll); SR.poll = setInterval(() => { if (S.screen !== "srv" || SR.tab !== "linux") return clearInterval(SR.poll); const l = $("#lxlog"); if (l && l.style.display === "block") return; draw(); }, 2500);
}
function srvHost() {
  const draw = () => {
    const st = stat(); SR.st = st; const on = !!st.static, l = urls(st, SR.port);
    $("#sr-body").innerHTML = `<div class="card"><div class="row" style="padding:0"><b style="flex:1">استضافة ملفات المشروع</b><span class="badge ${on ? "on" : "off"}">${on ? "شغال" : "واقف"}</span></div>
      <p class="note">بيقدّم ملفات المشروع (HTML/CSS/JS/صور) كموقع على شبكتك. تقدر تفتحه من أي جهاز على نفس الواي فاي.</p>
      <div class="row"><span>المنفذ</span><input class="inp" id="sp" style="margin:0;width:110px" value="${esc(SR.port)}" inputmode="numeric"></div>
      <button class="btn" id="sgo">${on ? "إيقاف الاستضافة" : "ابدأ الاستضافة"}</button>
      ${on ? `<div class="sec" style="margin-top:14px">الروابط</div>${l.length ? urlRows(l) : '<p class="note">مفيش شبكة واي فاي ظاهرة. الرابط المحلي: http://localhost:' + esc(SR.port) + "/</p>"}<div class="url"><span>http://localhost:${esc(SR.port)}/</span><button class="chip" data-open="http://localhost:${esc(SR.port)}/">فتح</button></div>` : ""}
      <div class="note" id="slog" dir="ltr" style="text-align:left;white-space:pre-wrap"></div></div>`;
    wireUrls($("#sr-body"));
    $("#sp").onchange = (e) => (SR.port = e.target.value.replace(/\D/g, "") || "8080");
    $("#sgo").onclick = () => { SR.port = $("#sp").value.replace(/\D/g, "") || "8080"; if (+SR.port < 1024 || +SR.port === 8081) return toast("استخدم منفذ 1024 أو أكبر (8081 محجوز لـ VS Code)"); if (on) Android.stopStatic(); else { const id = srvSync(); if (!id) return; Android.startStatic(id, SR.port); } setTimeout(draw, 1500); };
    $("#slog").textContent = Android.readLog("static").slice(-300);
  };
  draw();
}
function entries() { const f = Object.keys(files()).filter((n) => /\.(js|mjs|cjs)$/.test(n)); const pref = ["server.js", "bot.js", "index.js", "app.js", "main.js"]; return f.sort((a, b) => (pref.indexOf(a) + 99) % 99 - (pref.indexOf(b) + 99) % 99 || a.localeCompare(b)); }
function srvNode() {
  const list = entries(); if (!SR.entry || !list.includes(SR.entry)) SR.entry = list[0] || null;
  const build = () => {
    const st = stat(), on = !!st.node, ok = st.nodeSupported !== false, l = urls(st, SR.nport);
    $("#sr-body").innerHTML = `<div class="card"><div class="row" style="padding:0"><b style="flex:1">Node.js 18 على الجهاز</b><span class="badge ${on ? "on" : ok ? "off" : "bad"}">${on ? "شغال" : ok ? "واقف" : "غير مدعوم"}</span></div>
      <p class="note">${ok ? "بيشغل ملفات JavaScript (سيرفر أو بوت) جوه الجهاز. المكتبات المدمجة بس (http, https, fs, crypto...). مفيش npm install." : "الجهاز ده (" + esc(st.abi || "?") + ") مش معمول له Node في النسخة دي (arm64 بس)."}</p>
      ${list.length ? `<div class="row"><span>الملف</span><select class="inp" id="ne" style="margin:0;flex:1">${list.map((n) => `<option ${n === SR.entry ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
      <div class="row"><span>PORT</span><input class="inp" id="np" style="margin:0;width:110px" value="${esc(SR.nport)}" inputmode="numeric"></div>
      <button class="btn" id="ngo" ${ok ? "" : "disabled"}>${on ? "إيقاف" : "تشغيل"}</button>` : `<div class="empty">مفيش ملف .js في المشروع</div>`}
      ${on && l.length ? `<div class="sec" style="margin-top:14px">لو الملف سيرفر</div>${urlRows(l)}` : ""}</div>
      <div class="sec">المخرجات</div><div class="term" id="nlog" dir="ltr"></div>`;
    wireUrls($("#sr-body"));
    const sel = $("#ne"); if (sel) { sel.onchange = () => (SR.entry = sel.value); $("#np").onchange = (e) => (SR.nport = e.target.value.replace(/\D/g, "") || "3000"); }
    const go = $("#ngo"); if (go) go.onclick = () => { SR.entry = $("#ne").value; SR.nport = $("#np").value.replace(/\D/g, "") || "3000"; if (on) { Android.stopNode(); setTimeout(build, 1500); } else { const id = srvSync(); if (!id) return; Android.startNode(id, SR.entry, SR.nport); setTimeout(build, 1500); } };
    const lg = $("#nlog"); const upd = () => { const t = Android.readLog("node"); if (lg && lg.textContent !== t) { const bottom = lg.scrollTop + lg.clientHeight >= lg.scrollHeight - 30; lg.textContent = t; if (bottom) lg.scrollTop = lg.scrollHeight; } };
    upd(); lg.scrollTop = lg.scrollHeight;
    clearInterval(SR.poll); let last = on; SR.poll = setInterval(() => { if (S.screen !== "srv" || SR.tab !== "node") return clearInterval(SR.poll); upd(); const now = !!stat().node; if (now !== last) { last = now; build(); } }, 1200);
  };
  build();
}
function srvTerm() {
  $("#sr-body").innerHTML = `<div class="card" style="padding:12px"><p class="note" style="margin:0 0 8px">ترمنال أندرويد (sh) جوه فولدر المشروع. أوامر بسيطة زي ls, cat, cp, mkdir, ping, echo. مفيش صلاحيات روت، ومفيش npm/git/python هنا.<br><b>node ملف.js</b> بيشغل ملف Node.</p></div>
    <div class="term" id="tout" dir="ltr"></div>
    <div class="tin"><input class="inp" id="tcmd" placeholder="ls -la" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="chip" id="trun">تنفيذ</button><button class="chip" id="tstop">⏹</button></div>`;
  const out = $("#tout"); out.textContent = SR.termBuf;
  window.__term = (s) => { SR.termBuf = (SR.termBuf + s).slice(-20000); const o = $("#tout"); if (o) { o.textContent = SR.termBuf; o.scrollTop = o.scrollHeight; } };
  const run = () => {
    const c = $("#tcmd").value.trim(); if (!c) return; $("#tcmd").value = "";
    window.__term("$ " + c + "\n");
    const id = srvSync(); if (!id) return;
    const m = /^node\s+(\S+)/.exec(c);
    if (m) { SR.entry = m[1]; Android.startNode(id, m[1], SR.nport); window.__term("[تم تشغيل " + m[1] + " . شوف المخرجات في تبويب Node]\n"); return; }
    if (c === "clear") { SR.termBuf = ""; out.textContent = ""; return; }
    Android.shell(id, c);
  };
  $("#trun").onclick = run; $("#tcmd").onkeydown = (e) => { if (e.key === "Enter") run(); }; $("#tstop").onclick = () => Android.killShell();
  out.scrollTop = out.scrollHeight;
}
function srvInfo() {
  const st = hasNative() ? stat() : {};
  $("#sr-body").innerHTML = `<div class="card"><h3>إيه الحقيقي وإيه المحدود</h3><p class="note" style="margin-top:0">
    ✅ <b>الاستضافة</b>: سيرفر ملفات حقيقي على الجهاز، بيتفتح من أي جهاز على نفس الواي فاي.<br>
    ✅ <b>Node.js 18</b>: بيشتغل جوه الجهاز (سيرفر HTTP، بوت تيليجرام بالـ https، سكربتات). مكتبات Node المدمجة بس.<br>
    ✅ <b>ترمنال</b>: أوامر sh بتاعة أندرويد في فولدر المشروع.<br><br>
    ⚠️ <b>من برا الشبكة</b>: السيرفر مش بيتفتح من الإنترنت. الموبايل ورا شبكة الشركة ومفيش IP عام. للوصول من برا محتاج نفق خارجي (مش مجاني ومش مدمج هنا).<br>
    ⚠️ <b>الموبايل بيعمل سليب</b>: السيرفر بيشتغل كخدمة أمامية بإشعار وبيمسك الجهاز صاحي، فبيستهلك بطارية. أندرويد ممكن يوقفه (توفير الطاقة، وبعض الشركات زي شاومي وسامسونج بتقتله). استثنِ التطبيق من تحسين البطارية.<br>
    ⚠️ <b>Node</b>: بدون npm install. مفيش Express/ws/discord.js إلا لو نسخت كودهم يدوياً كملفات. تشغيل واحد في المرة. نسخة arm64 فقط.<br>
    ⚠️ <b>بايثون</b>: بتشتغل في المتصفح الداخلي (Pyodide) كسكربتات، مش كسيرفر.<br>
    ⚠️ <b>أندرويد 14+</b>: ممكن يطلب إذن الإشعارات، ونوع الخدمة الأمامية ليه حدود زمنية في أندرويد 15.</p>
    ${hasNative() ? `<div class="kv"><span>المعمارية</span><b>${esc(st.abi || "?")}</b></div><div class="kv"><span>أندرويد API</span><b>${esc(st.sdk || "?")}</b></div><button class="btn g" id="bat">إعدادات تحسين البطارية</button>` : ""}</div>`;
  const b = $("#bat"); if (b) b.onclick = () => Android.batterySettings();
}
