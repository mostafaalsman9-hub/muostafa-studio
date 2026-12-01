// Ready-made code blocks, grouped by language. "t" = Arabic title, "c" = code.
export const COOK = {
  html: [
    {t: "هيكل صفحة كامل", c: '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>عنوان الصفحة</title>\n</head>\n<body>\n  \n</body>\n</html>\n'},
    {t: "زر", c: '<button id="btn">اضغط</button>\n'},
    {t: "نموذج تسجيل", c: '<form id="f">\n  <input type="text" id="name" placeholder="الاسم" required>\n  <input type="email" id="mail" placeholder="الإيميل" required>\n  <button type="submit">إرسال</button>\n</form>\n'},
    {t: "صورة", c: '<img src="image.png" alt="وصف الصورة" width="200">\n'},
    {t: "قائمة", c: '<ul>\n  <li>الأول</li>\n  <li>الثاني</li>\n  <li>الثالث</li>\n</ul>\n'},
    {t: "كارت", c: '<div class="card">\n  <h3>العنوان</h3>\n  <p>الوصف هنا</p>\n</div>\n'},
    {t: "شريط تنقل", c: '<nav>\n  <a href="index.html">الرئيسية</a>\n  <a href="about.html">من نحن</a>\n</nav>\n'}
  ],
  css: [
    {t: "توسيط عنصر", c: "display: grid;\nplace-items: center;\n"},
    {t: "شبكة 3 أعمدة", c: "display: grid;\ngrid-template-columns: repeat(3, 1fr);\ngap: 12px;\n"},
    {t: "زر متدرج", c: ".btn {\n  padding: 12px 24px;\n  border: 0;\n  border-radius: 14px;\n  color: #fff;\n  background: linear-gradient(135deg, #22d3ee, #8b5cf6);\n}\n"},
    {t: "كارت بزجاج", c: ".glass {\n  background: rgba(255,255,255,.08);\n  backdrop-filter: blur(14px);\n  border: 1px solid rgba(255,255,255,.15);\n  border-radius: 20px;\n  padding: 16px;\n}\n"},
    {t: "حركة نبض", c: "@keyframes pulse {\n  50% { transform: scale(1.08); }\n}\n.pulse { animation: pulse 1.6s infinite; }\n"},
    {t: "موبايل فقط", c: "@media (max-width: 600px) {\n  \n}\n"}
  ],
  js: [
    {t: "عند الضغط على زر", c: 'document.getElementById("btn").addEventListener("click", () => {\n  console.log("اتضغط");\n});\n'},
    {t: "حلقة تكرار", c: "for (let i = 0; i < 5; i++) {\n  console.log(i);\n}\n"},
    {t: "دالة", c: "function add(a, b) {\n  return a + b;\n}\nconsole.log(add(2, 3));\n"},
    {t: "جلب بيانات من الإنترنت", c: 'async function load() {\n  const res = await fetch("https://api.github.com/users/octocat");\n  const data = await res.json();\n  console.log(data.name);\n}\nload();\n'},
    {t: "حفظ واسترجاع", c: 'localStorage.setItem("name", "مصطفى");\nconsole.log(localStorage.getItem("name"));\n'},
    {t: "مؤقت", c: 'setTimeout(() => console.log("بعد ثانيتين"), 2000);\n'},
    {t: "مصفوفة وفلتر", c: "const nums = [1, 2, 3, 4, 5];\nconst even = nums.filter((n) => n % 2 === 0);\nconsole.log(even);\n"}
  ],
  py: [
    {t: "طباعة", c: 'print("مرحبا")\n'},
    {t: "حلقة for", c: "for i in range(5):\n    print(i)\n"},
    {t: "دالة", c: "def add(a, b):\n    return a + b\n\nprint(add(2, 3))\n"},
    {t: "شرط", c: "x = 10\nif x > 5:\n    print('كبير')\nelse:\n    print('صغير')\n"},
    {t: "قائمة وقاموس", c: "items = [1, 2, 3]\nperson = {'name': 'Mostafa', 'age': 30}\nprint(items, person['name'])\n"},
    {t: "كلاس", c: "class Dog:\n    def __init__(self, name):\n        self.name = name\n\n    def bark(self):\n        print(self.name, 'بيهوهو')\n\nDog('Rex').bark()\n"}
  ]
};
export const cookGroup = (path) => { const e = (path.split(".").pop() || "").toLowerCase(); return /^html?$/.test(e) ? "html" : /^(css|scss|less)$/.test(e) ? "css" : /^(js|mjs|jsx|ts|tsx)$/.test(e) ? "js" : e === "py" ? "py" : null; };
