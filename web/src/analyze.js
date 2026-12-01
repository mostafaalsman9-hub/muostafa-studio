import {languages} from "@codemirror/language-data";
import {LanguageDescription} from "@codemirror/language";
import * as acorn from "acorn";

export const langOf = (name) => LanguageDescription.matchFilename(languages, name);
const ext = (n) => (n.split(".").pop() || "").toLowerCase();
const cache = new Map();
export async function loadLang(name) {
  const d = langOf(name); if (!d) return null;
  if (!cache.has(d.name)) cache.set(d.name, d.load().catch(() => null));
  return cache.get(d.name);
}
export const langName = (n) => { const d = langOf(n); return d ? d.name : "نص"; };

function lineCol(text, pos) { let l = 1, c = 1; for (let i = 0; i < pos && i < text.length; i++) { if (text[i] === "\n") { l++; c = 1; } else c++; } return {l, c}; }
function fix(text, from, to) {
  from = Math.max(0, Math.min(from, text.length));
  if (to <= from) { to = from + 1; if (text[from] === "\n" || from >= text.length) { from = Math.max(0, from - 1); to = from + 1; } }
  return [from, Math.min(to, text.length)];
}
const D = (text, from, to, severity, message, kind) => { [from, to] = fix(text, from, to); return {from, to, severity, message, kind}; };

const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
function checkHtml(text, files, out) {
  const re = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  const stack = []; let m;
  while ((m = re.exec(text))) {
    if (m[0].startsWith("<!--")) continue;
    const tag = (m[1] || m[2] || "").toLowerCase();
    if (m[1]) { // script/style block: check refs on open tag only
      refs(m[0].slice(0, m[0].indexOf(">") + 1), m.index); continue;
    }
    const closing = m[0][1] === "/", self = /\/\s*>$/.test(m[0]);
    if (closing) {
      const i = stack.map(s => s.tag).lastIndexOf(tag);
      if (i < 0) out.push(D(text, m.index, m.index + m[0].length, "error", `وسم إغلاق </${tag}> بدون وسم فتح`, "syntax"));
      else { for (let j = stack.length - 1; j > i; j--) out.push(D(text, stack[j].pos, stack[j].pos + stack[j].len, "error", `الوسم <${stack[j].tag}> مش مقفول`, "syntax")); stack.length = i; }
    } else {
      if (tag === "img" && !/\balt\s*=/.test(m[3])) out.push(D(text, m.index, m.index + m[0].length, "warning", "الصورة من غير alt (مهم لإمكانية الوصول)", "rule"));
      refs(m[0], m.index);
      if (!VOID.has(tag) && !self) stack.push({tag, pos: m.index, len: m[0].length});
    }
  }
  for (const s of stack) if (!["html", "body", "head", "p", "li"].includes(s.tag)) out.push(D(text, s.pos, s.pos + s.len, "error", `الوسم <${s.tag}> مش مقفول`, "syntax"));
  if (/<html/i.test(text)) {
    if (!/<meta[^>]+viewport/i.test(text)) out.push(D(text, 0, 5, "warning", "ناقص meta viewport، الصفحة مش هتظهر صح على الموبايل", "rule"));
    if (!/<title/i.test(text)) out.push(D(text, 0, 5, "info", "الصفحة من غير <title>", "rule"));
  }
  function refs(tagText, base) {
    const r = /\b(?:src|href)\s*=\s*("([^"]*)"|'([^']*)')/gi; let a;
    while ((a = r.exec(tagText))) {
      const v = (a[2] ?? a[3] ?? "").split(/[?#]/)[0];
      if (!v || /^([a-z]+:|\/\/|#|data:|mailto:|tel:)/i.test(v)) continue;
      const p = v.replace(/^\.?\//, "");
      if (files && !(p in files) && !/^(a|area)$/i.test("") ) {
        if (/^<a\b/i.test(tagText) && !/\.html?$/i.test(p)) continue;
        out.push(D(text, base + a.index, base + a.index + a[0].length, "warning", `الملف "${p}" مش موجود في المشروع`, "rule"));
      }
    }
  }
}

function balance(text, out) {
  const pairs = {")": "(", "]": "[", "}": "{"}, st = []; let i = 0, n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "#") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'" || c === "`") { const q = c; i++; while (i < n && text[i] !== q && !(q !== "`" && text[i] === "\n")) { if (text[i] === "\\") i++; i++; } i++; continue; }
    if ("([{".includes(c)) st.push({c, i});
    else if (pairs[c]) { const t = st.pop(); if (!t || t.c !== pairs[c]) { out.push(D(text, i, i + 1, "warning", `قوس "${c}" زيادة أو في غير مكانه`, "approx")); if (t) st.push(t); } }
    i++;
  }
  for (const s of st.slice(-5)) out.push(D(text, s.i, s.i + 1, "warning", `القوس "${s.c}" مفتوح ومش متقفل`, "approx"));
}

function hints(path, text, out) {
  const e = ext(path), lines = text.split("\n"); let off = 0;
  const js = /^(js|mjs|jsx|ts|tsx)$/.test(e);
  lines.forEach((ln, i) => {
    if (/\b(TODO|FIXME|HACK)\b/.test(ln)) { const k = ln.search(/\b(TODO|FIXME|HACK)\b/); out.push(D(text, off + k, off + ln.length, "info", "ملاحظة: " + ln.slice(k).trim().slice(0, 70), "rule")); }
    if (js && /\bdebugger\b/.test(ln)) out.push(D(text, off + ln.indexOf("debugger"), off + ln.indexOf("debugger") + 8, "warning", "نسيت debugger", "rule"));
    if (js && /\bconsole\.log\(/.test(ln)) { const k = ln.indexOf("console.log"); out.push(D(text, off + k, off + k + 11, "info", "console.log متسابة (شيلها قبل النشر)", "rule")); }
    if (js && /[^=!]==[^=]/.test(ln) && !/^\s*(\/\/|\*)/.test(ln)) { const k = ln.search(/[^=!]==[^=]/) + 1; out.push(D(text, off + k, off + k + 2, "info", "الأفضل === بدل ==", "rule")); }
    if (ln.length > 220) out.push(D(text, off, off + 40, "info", `السطر طويل (${ln.length} حرف)`, "rule"));
    off += ln.length + 1;
  });
}

export async function analyze(path, text, files) {
  const out = [], e = ext(path);
  if (text.length > 400000) return [D(text, 0, 1, "info", "الملف كبير، تم تخطي التحليل", "rule")];
  let hard = false;
  if (/^(js|mjs|cjs)$/.test(e)) {
    try { acorn.parse(text, {ecmaVersion: "latest", sourceType: e === "cjs" ? "script" : "module", allowHashBang: true, allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true}); }
    catch (er) {
      if (er instanceof SyntaxError && er.pos != null) { const msg = er.message.replace(/\s*\(\d+:\d+\)$/, ""); out.push(D(text, er.pos, er.raisedAt || er.pos + 1, "error", "خطأ صياغة JavaScript: " + msg, "syntax")); hard = true; }
    }
  } else if (e === "json") {
    try { JSON.parse(text); } catch (er) {
      let pos = (/position (\d+)/.exec(er.message) || [])[1], lc = /line (\d+) column (\d+)/.exec(er.message);
      if (pos == null && lc) { let l = +lc[1], p = 0; while (--l > 0) p = text.indexOf("\n", p) + 1; pos = p + (+lc[2]) - 1; }
      out.push(D(text, +(pos ?? 0), +(pos ?? 0) + 1, "error", "JSON غير صالح: " + er.message.slice(0, 80), "syntax")); hard = true;
    }
  } else if (/^html?$/.test(e)) checkHtml(text, files, out);
  if (!hard && !/^html?$/.test(e)) {
    const sup = await loadLang(path);
    if (sup && sup.language && sup.language.parser) {
      let tree; try { tree = sup.language.parser.parse(text); } catch (_) {}
      const lezer = tree && !sup.language.streamParser;
      if (tree && lezer) {
        let c = 0, last = -9;
        tree.iterate({enter(n) { if (n.type.isError && c < 40) { if (n.from - last > 1) { out.push(D(text, n.from, n.to, "error", "خطأ صياغة هنا (الكود مش متوافق مع قواعد اللغة)", "syntax")); c++; } last = n.to; } }});
        if (c === 0) { /* parsed clean */ }
      } else if (e !== "md" && e !== "txt" && e !== "py") balance(text, out);
      else if (e === "py") balance(text, out);
    } else if (!/^(txt|md|csv|log)$/.test(e)) balance(text, out);
  }
  hints(path, text, out);
  out.sort((a, b) => a.from - b.from);
  return out.slice(0, 200);
}

export function insights(path, text) {
  const lines = text.split("\n").length, words = (text.match(/\S+/g) || []).length;
  const fn = (text.match(/\bfunction\b|=>|\bdef\s+\w+|\bfn\s+\w+|\bfunc\s+\w+/g) || []).length;
  const cm = (text.match(/^\s*(\/\/|#|\/\*|\*|<!--)/gm) || []).length;
  return {lines, words, chars: text.length, functions: fn, comments: cm, blank: (text.match(/^\s*$/gm) || []).length};
}
export {lineCol};
