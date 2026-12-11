import fs from "node:fs";
const file="index.html";
let html=fs.readFileSync(file,"utf8");
if(!html.includes('src="/weekend-verdict.js"')){
  html=html.replace("</body>",'<script defer src="/weekend-verdict.js"></script>\n</body>');
}
fs.writeFileSync(file,html);
const css=`
.weekend-verdict{max-width:1120px;margin:28px auto;padding:22px;border:1px solid #c6dad7;border-radius:18px;background:#fff;color:#102322;font:15px/1.5 system-ui,sans-serif}
.weekend-verdict h2{margin:0 0 12px;font-size:clamp(22px,3vw,30px)}
.weekend-verdict .verdict-status{display:inline-block;padding:6px 12px;border-radius:99px;background:#f4e8c9;color:#5b4212;font-weight:800}
.weekend-verdict .verdict-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}
.weekend-verdict .verdict-card{padding:14px;border:1px solid #d7e2df;border-radius:12px}
.weekend-verdict a{color:#075e51;font-weight:700}
.weekend-verdict small{display:block;color:#4c6663;margin-top:6px}
@media(max-width:600px){.weekend-verdict{margin:16px 12px;padding:16px}.weekend-verdict .verdict-grid{grid-template-columns:1fr}}
`;
fs.writeFileSync("weekend-verdict.css",css);
