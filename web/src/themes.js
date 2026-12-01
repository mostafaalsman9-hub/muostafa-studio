import {EditorView} from "@codemirror/view";
import {HighlightStyle, syntaxHighlighting} from "@codemirror/language";
import {tags as t} from "@lezer/highlight";

export const BUILTIN = [
  {id: "neon", name: "Neon Night", dark: true, bg: "#0b0b1a", fg: "#e6e9ff", sel: "#4c3a9a88", cur: "#22d3ee", line: "#ffffff0a", gut: "#5b5f8a", c: {comment: "#5f658f", string: "#86efac", number: "#fdba74", keyword: "#c084fc", fn: "#67e8f9", type: "#f9a8d4", variable: "#e6e9ff", tag: "#fb7185", attr: "#fbbf24", op: "#94a3ff", atom: "#fda4af"}},
  {id: "aurora", name: "Aurora", dark: true, bg: "#06161c", fg: "#d7f5f0", sel: "#0e7490aa", cur: "#5eead4", line: "#ffffff0a", gut: "#4b8189", c: {comment: "#4f7f86", string: "#a7f3d0", number: "#fde68a", keyword: "#5eead4", fn: "#7dd3fc", type: "#c4b5fd", variable: "#d7f5f0", tag: "#5eead4", attr: "#fcd34d", op: "#67e8f9", atom: "#fca5a5"}},
  {id: "sunset", name: "Sunset", dark: true, bg: "#1a0b14", fg: "#ffe8ef", sel: "#be185d77", cur: "#fb923c", line: "#ffffff0a", gut: "#8a5a70", c: {comment: "#8d6275", string: "#fcd34d", number: "#fb923c", keyword: "#f472b6", fn: "#fdba74", type: "#c4b5fd", variable: "#ffe8ef", tag: "#fb7185", attr: "#fde68a", op: "#f9a8d4", atom: "#fda4af"}},
  {id: "midnight", name: "Midnight Blue", dark: true, bg: "#0a1024", fg: "#dbe4ff", sel: "#1d4ed888", cur: "#60a5fa", line: "#ffffff0a", gut: "#4d5f95", c: {comment: "#5a6a9e", string: "#93c5fd", number: "#fbbf24", keyword: "#818cf8", fn: "#38bdf8", type: "#a78bfa", variable: "#dbe4ff", tag: "#f87171", attr: "#fcd34d", op: "#7dd3fc", atom: "#fca5a5"}},
  {id: "paper", name: "Paper Light", dark: false, bg: "#fbfbff", fg: "#24263f", sel: "#c7d2fe", cur: "#6d28d9", line: "#00000008", gut: "#9a9cc0", c: {comment: "#8b8fb0", string: "#15803d", number: "#c2410c", keyword: "#7c3aed", fn: "#0369a1", type: "#be185d", variable: "#24263f", tag: "#dc2626", attr: "#b45309", op: "#4f46e5", atom: "#e11d48"}}
];

export function makeTheme(p) {
  const c = p.c;
  const ui = EditorView.theme({
    "&": {color: p.fg, backgroundColor: p.bg},
    ".cm-content": {caretColor: p.cur, padding: "10px 0"},
    ".cm-cursor, .cm-dropCursor": {borderLeftColor: p.cur, borderLeftWidth: "2.5px"},
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {backgroundColor: p.sel},
    ".cm-activeLine": {backgroundColor: p.line},
    ".cm-gutters": {backgroundColor: p.bg, color: p.gut, border: "none"},
    ".cm-activeLineGutter": {backgroundColor: p.line, color: p.fg},
    ".cm-lineNumbers .cm-gutterElement": {padding: "0 8px 0 12px"},
    ".cm-matchingBracket": {backgroundColor: "#8b5cf655", outline: "1px solid #8b5cf6"},
    ".cm-tooltip": {backgroundColor: p.dark ? "#16162e" : "#fff", color: p.fg},
    ".cm-diagnostic-error": {borderLeftColor: "#fb7185"}
  }, {dark: p.dark});
  const hl = HighlightStyle.define([
    {tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: c.comment, fontStyle: "italic"},
    {tag: [t.string, t.special(t.string), t.regexp, t.character], color: c.string},
    {tag: [t.number, t.integer, t.float], color: c.number},
    {tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword, t.modifier], color: c.keyword},
    {tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: c.fn},
    {tag: [t.typeName, t.className, t.namespace], color: c.type},
    {tag: [t.variableName, t.propertyName, t.name], color: c.variable},
    {tag: [t.tagName, t.heading], color: c.tag, fontWeight: "600"},
    {tag: [t.attributeName], color: c.attr},
    {tag: [t.operator, t.punctuation, t.separator, t.bracket, t.angleBracket], color: c.op},
    {tag: [t.bool, t.null, t.atom, t.self, t.constant(t.name)], color: c.atom},
    {tag: [t.link, t.url], color: c.fn, textDecoration: "underline"},
    {tag: t.strong, fontWeight: "bold"}, {tag: t.emphasis, fontStyle: "italic"},
    {tag: t.invalid, color: "#fb7185"}
  ]);
  return [ui, syntaxHighlighting(hl)];
}

const stripJsonc = (s) => s.replace(/^\uFEFF/, "").replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str || "").replace(/,(\s*[}\]])/g, "$1");
export const parseJsonc = (s) => JSON.parse(stripJsonc(s));

const MAP = [
  ["comment", "comment"], ["string", "string"], ["constant.numeric", "number"], ["constant.language", "atom"], ["constant", "atom"],
  ["keyword.operator", "op"], ["keyword", "keyword"], ["storage", "keyword"], ["entity.name.function", "fn"], ["support.function", "fn"], ["meta.function-call", "fn"],
  ["entity.name.type", "type"], ["entity.name.class", "type"], ["support.class", "type"], ["support.type", "type"], ["entity.other.inherited-class", "type"],
  ["entity.name.tag", "tag"], ["entity.other.attribute-name", "attr"], ["variable", "variable"], ["punctuation", "op"]
];
// Converts a VS Code color theme (JSON) into our palette. Only colors/tokenColors are used.
export function fromVSCode(json, label) {
  const col = json.colors || {}, rules = json.tokenColors || json.settings || [];
  const dark = (json.type || "dark") !== "light" && (json.type ? json.type !== "hc-light" : true);
  const p = {id: "vs:" + label, name: label, dark, bg: col["editor.background"] || (dark ? "#1e1e1e" : "#fff"), fg: col["editor.foreground"] || (dark ? "#d4d4d4" : "#222"),
    sel: col["editor.selectionBackground"] || "#264f78aa", cur: col["editorCursor.foreground"] || (dark ? "#aeafad" : "#000"), line: col["editor.lineHighlightBackground"] || "#ffffff0a",
    gut: col["editorLineNumber.foreground"] || "#858585", c: {}};
  const def = BUILTIN[dark ? 0 : 4].c;
  for (const k in def) p.c[k] = def[k];
  p.c.variable = p.fg;
  let used = 0;
  for (const r of rules) {
    const fg = r.settings && r.settings.foreground; if (!fg || !r.scope && used) continue;
    const scopes = Array.isArray(r.scope) ? r.scope : String(r.scope || "").split(",");
    for (let sc of scopes) { sc = sc.trim(); for (const [pre, key] of MAP) if (sc === pre || sc.startsWith(pre + ".")) { p.c[key] = fg; used++; break; } }
  }
  p.mapped = used;
  return p;
}
