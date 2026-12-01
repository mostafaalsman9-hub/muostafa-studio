const site = {
"index.html": `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>موقعي</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="hero">
    <span class="badge">جديد</span>
    <h1>أهلاً، أنا <b>مصطفى</b></h1>
    <p>أبني تطبيقات ومواقع من الموبايل.</p>
    <button id="btn">اضغط هنا</button>
    <p id="out"></p>
  </main>
  <script src="script.js"></script>
</body>
</html>
`,
"style.css": `* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; display: grid; place-items: center;
  font-family: system-ui, sans-serif; color: #fff; text-align: center;
  background: radial-gradient(circle at 20% 10%, #6d28d9, #0b0b1a 60%);
}
.hero { padding: 28px; }
.badge { padding: 6px 14px; border-radius: 99px; background: #ffffff22; font-size: 13px; }
h1 { font-size: 34px; margin: 18px 0 6px; }
h1 b { background: linear-gradient(90deg, #22d3ee, #ec4899); -webkit-background-clip: text; color: transparent; }
button { margin-top: 18px; padding: 14px 28px; border: 0; border-radius: 16px; color: #fff; font-size: 16px;
  background: linear-gradient(135deg, #22d3ee, #8b5cf6, #ec4899); box-shadow: 0 10px 30px #8b5cf688; }
`,
"script.js": `const out = document.getElementById("out");
let n = 0;
document.getElementById("btn").addEventListener("click", () => {
  n++;
  out.textContent = "ضغطت " + n + " مرة";
  console.log("clicked", n);
});
`};

const game = {
"index.html": `<!DOCTYPE html>
<html lang="ar">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Neon Dots</title>
<style>html,body{margin:0;height:100%;background:#07070f;overflow:hidden}canvas{display:block;width:100%;height:100%}
#s{position:fixed;top:12px;left:0;right:0;text-align:center;color:#fff;font:700 22px system-ui}</style></head>
<body><div id="s">0</div><canvas id="c"></canvas><script src="game.js"></script></body>
</html>
`,
"game.js": `const c = document.getElementById("c"), x = c.getContext("2d"), s = document.getElementById("s");
let W, H, dots = [], score = 0;
function fit() { W = c.width = innerWidth; H = c.height = innerHeight; }
addEventListener("resize", fit); fit();
function spawn() { dots.push({x: Math.random() * W, y: -20, r: 14 + Math.random() * 22, v: 1.5 + Math.random() * 3, h: Math.random() * 360}); }
c.addEventListener("pointerdown", (e) => {
  for (const d of dots) if (Math.hypot(d.x - e.clientX, d.y - e.clientY) < d.r + 10) { d.dead = true; score++; s.textContent = score; }
});
function loop() {
  x.fillStyle = "rgba(7,7,15,.25)"; x.fillRect(0, 0, W, H);
  if (Math.random() < 0.06) spawn();
  for (const d of dots) {
    d.y += d.v; x.beginPath(); x.arc(d.x, d.y, d.r, 0, 7);
    x.shadowBlur = 25; x.shadowColor = x.fillStyle = "hsl(" + d.h + ",90%,60%)"; x.fill();
  }
  dots = dots.filter((d) => !d.dead && d.y < H + 40);
  requestAnimationFrame(loop);
}
loop();
`};

const todo = {
"index.html": `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>مهامي</title><link rel="stylesheet" href="app.css"></head>
<body><div class="box"><h2>مهامي</h2>
<form id="f"><input id="i" placeholder="اكتب مهمة..." autocomplete="off"><button>＋</button></form>
<ul id="l"></ul></div><script src="app.js"></script></body></html>
`,
"app.css": `body{margin:0;min-height:100vh;display:grid;place-items:start center;padding:24px;font-family:system-ui;background:#0b0b1a;color:#fff}
.box{width:100%;max-width:440px}h2{background:linear-gradient(90deg,#22d3ee,#ec4899);-webkit-background-clip:text;color:transparent;font-size:30px}
form{display:flex;gap:8px}input{flex:1;padding:14px;border-radius:14px;border:1px solid #ffffff22;background:#ffffff0d;color:#fff;font-size:16px}
button{padding:0 20px;border:0;border-radius:14px;background:#8b5cf6;color:#fff;font-size:20px}
li{display:flex;justify-content:space-between;padding:14px;margin-top:10px;border-radius:14px;background:#ffffff0d}
li.d span{text-decoration:line-through;opacity:.5}
`,
"app.js": `const KEY = "todos";
let items = JSON.parse(localStorage.getItem(KEY) || "[]");
const list = document.getElementById("l");
function save() { localStorage.setItem(KEY, JSON.stringify(items)); render(); }
function render() {
  list.innerHTML = "";
  items.forEach((t, i) => {
    const li = document.createElement("li");
    li.className = t.done ? "d" : "";
    li.innerHTML = "<span></span><b>✕</b>";
    li.firstChild.textContent = t.text;
    li.firstChild.onclick = () => { t.done = !t.done; save(); };
    li.lastChild.onclick = () => { items.splice(i, 1); save(); };
    list.appendChild(li);
  });
}
document.getElementById("f").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = document.getElementById("i").value.trim();
  if (v) { items.push({text: v, done: false}); document.getElementById("i").value = ""; save(); }
});
render();
`};

const sampler = {
"README.md": `# عينة لغات

الملفات هنا للتجربة: كل ملف بلغة مختلفة.
افتح **broken.js** و **broken.html** عشان تشوف تحديد الأخطاء.
`,
"main.py": `def fib(n):
    a, b = 0, 1
    for _ in range(n):
        yield a
        a, b = b, a + b

print(list(fib(10)))
`,
"Main.java": `public class Main {
    public static void main(String[] args) {
        for (int i = 1; i <= 3; i++) {
            System.out.println("Hello " + i);
        }
    }
}
`,
"main.cpp": `#include <iostream>
int main() {
    std::cout << "Hello from C++" << std::endl;
    return 0;
}
`,
"main.rs": `fn main() {
    let v: Vec<u32> = (1..=5).collect();
    println!("{:?}", v.iter().sum::<u32>());
}
`,
"main.go": `package main

import "fmt"

func main() {
	fmt.Println("hello go")
}
`,
"query.sql": `SELECT name, COUNT(*) AS total
FROM orders
WHERE created_at > '2026-01-01'
GROUP BY name
ORDER BY total DESC;
`,
"broken.js": `function greet(name) {
  console.log("hi " + name;
  return name == "x"
}

const a = [1, 2, 3
`,
"broken.html": `<!DOCTYPE html>
<html>
<body>
  <div class="a">
    <p>نص مش مقفول
    <img src="missing.png">
  </div>
  </span>
  <script src="nothing.js"></script>
</body>
</html>
`,
"config.json": `{
  "name": "demo",
  "version": 1,
}
`};

const nodeSrv = {
"server.js": `// سيرفر Node.js بسيط: صفحة + API. بيشتغل على الموبايل نفسه.
const http = require("http");
const PORT = process.env.PORT || 3000;
let hits = 0;

const server = http.createServer((req, res) => {
  hits++;
  if (req.url === "/api/time") {
    res.writeHead(200, {"content-type": "application/json; charset=utf-8"});
    return res.end(JSON.stringify({time: new Date().toISOString(), hits}));
  }
  res.writeHead(200, {"content-type": "text/html; charset=utf-8"});
  res.end("<meta name=viewport content='width=device-width'><body style='font-family:sans-serif;text-align:center;padding:40px'>" +
    "<h1>🚀 السيرفر شغال</h1><p>عدد الزيارات: " + hits + "</p><p><a href='/api/time'>/api/time</a></p>");
});

server.listen(PORT, "0.0.0.0", () => console.log("السيرفر شغال على المنفذ " + PORT));
`,
"README.md": `# سيرفر Node
افتح تبويب "سيرفر" ثم Node ثم تشغيل. الرابط بيظهر هناك (نفس شبكة الواي فاي).
`};

const tgBot = {
"bot.js": `// بوت تيليجرام بدون مكتبات (https فقط).
// حط التوكن في config.json (من @BotFather). التوكن بيفضل على جهازك.
const https = require("https");
const fs = require("fs");

let token = "";
try { token = JSON.parse(fs.readFileSync("config.json", "utf8")).token; } catch (e) {}
if (!token || token.startsWith("PUT_")) {
  console.log("حط التوكن في config.json الأول");
  process.exit(1);
}

function api(method, params) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(params || {});
    const req = https.request({
      hostname: "api.telegram.org", path: "/bot" + token + "/" + method, method: "POST",
      headers: {"content-type": "application/json", "content-length": Buffer.byteLength(body)}
    }, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.on("error", reject);
    req.setTimeout(40000, () => req.destroy(new Error("timeout")));
    req.end(body);
  });
}

function reply(msg) {
  const t = (msg.text || "").trim();
  if (t === "/start") return "أهلاً! أنا بوت شغال من موبايل 📱";
  if (t === "/time") return new Date().toLocaleString("ar-EG");
  return "قلت: " + t;
}

async function loop() {
  let offset = 0;
  console.log("البوت شغال...");
  for (;;) {
    try {
      const r = await api("getUpdates", {offset, timeout: 25});
      if (!r.ok) { console.log("خطأ من تيليجرام:", r.description); await new Promise((x) => setTimeout(x, 5000)); continue; }
      for (const u of r.result) {
        offset = u.update_id + 1;
        if (u.message && u.message.text) {
          await api("sendMessage", {chat_id: u.message.chat.id, text: reply(u.message)});
          console.log("رد على", u.message.chat.id);
        }
      }
    } catch (e) {
      console.log("خطأ شبكة:", e.message);
      await new Promise((x) => setTimeout(x, 5000));
    }
  }
}
loop();
`,
"config.json": `{
  "token": "PUT_YOUR_BOT_TOKEN_HERE"
}
`};

export const TEMPLATES = [
  {id: "nodesrv", icon: "🖥", name: "سيرفر Node.js", desc: "سيرفر وAPI يشتغل على الموبايل", files: nodeSrv, open: "server.js"},
  {id: "tgbot", icon: "🤖", name: "بوت تيليجرام", desc: "Node بدون مكتبات، بتحط التوكن بتاعك", files: tgBot, open: "bot.js"},
  {id: "site", icon: "🌐", name: "موقع بسيط", desc: "HTML وCSS وJS مع معاينة", files: site, open: "index.html"},
  {id: "game", icon: "🎮", name: "لعبة Canvas", desc: "لعبة نقاط نيون بالمس", files: game, open: "game.js"},
  {id: "todo", icon: "✅", name: "تطبيق مهام", desc: "يحفظ في المتصفح", files: todo, open: "app.js"},
  {id: "lang", icon: "🧪", name: "عينة لغات وأخطاء", desc: "Python وJava وC++ وRust وغيرها + ملفات فيها أخطاء", files: sampler, open: "broken.js"},
  {id: "empty", icon: "📄", name: "مشروع فاضي", desc: "ملف واحد وتبدأ منه", files: {"main.js": "// ابدأ هنا\nconsole.log('hello');\n"}, open: "main.js"}
];
