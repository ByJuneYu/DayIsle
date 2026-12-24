const fs=require('fs'),{marked}=require('marked');
process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const data=(f,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(f).toString('base64');
const [head,...parts]=read('README.md').split(/^## /m);
const title=head.split('\n')[0].slice(2),intro=marked.parse(head.split('\n').slice(1).join('\n'));
const chapters=parts.map((part,i)=>{
 const [label,...body]=part.trim().split('\n');
 let content=marked.parse(body.join('\n')).replace(/<p><img src="(images\/[\w-]+\.png)" alt="([^"]*)"><\/p>/g,(_,name,alt)=>{
    const src=data(name);return `<figure class="${name.includes('reminder')?'notify':''}"><button aria-label="放大图片 · ${alt}" class="open-image"><img alt="${alt}" src="${src}"></button><figcaption>${alt}</figcaption></figure>`;
 });
 return {label,content,id:'part-'+(i+1),n:String(i+1).padStart(2,'0')};
});
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>日屿 · 使用教程与设计手记</title><link rel="icon" href="${data('src/logo.svg','image/svg+xml')}">
<style>
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:26px}
body{margin:0;background:#f6f8f7;color:#30493e;font:16px/1.85 "Segoe UI Variable Text","Segoe UI","Noto Sans SC","Microsoft YaHei UI",sans-serif}
.wrap{max-width:1224px;margin:auto;padding:0 38px 60px}
header,header a,.brand,nav a,footer,section h2,.tool,a.top{display:flex;align-items:center}
a{color:#0c725e;text-decoration:none}
header{height:83px;justify-content:space-between;gap:18px}
.brand{font-size:14px;color:#587067;gap:13px;font-weight:500}
.brand b{font-size:23px;letter-spacing:1px;color:#183f32}
.brand img{width:38px;height:38px}
.brand span{padding-left:14px;border-left:1px solid #c8dad2;line-height:1.35}
button{font:inherit;cursor:pointer;color:inherit;border:0;background:none}
.tool{height:36px;gap:8px;font-size:14px;background:white;border:1px solid #dbe6df;border-radius:9px;color:#216953;padding:0 15px}
.tool:hover,nav a:hover{background:#e7f5ec;color:#075740}
.cover{position:relative;isolation:isolate;border-radius:23px;background-color:#e8f6ed;background-image:url("${data('assets/coast.png')}");--fog:linear-gradient(90deg,#e9f7f0 0%,#e9f7f0eb 29%,#e9f7f078 46%,transparent 68%);background-size:86% auto;background-position:right 40%;background-repeat:no-repeat;padding:33px 4%;min-height:234px;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.cover::before{content:'';position:absolute;inset:0;z-index:-1;background-image:var(--fog)}
h1{margin:0 0 10px;color:#173e31;font-size:clamp(30px,3vw,42px);line-height:1.35;letter-spacing:1px}
.cover p{max-width:55%;margin:4px 0;line-height:1.8;font-size:15px;color:#344e43}
.cover p:first-of-type{font-size:14px;color:#146650}
.frame{display:grid;grid-template-columns:206px minmax(0,1fr);gap:26px;margin-top:27px;align-items:start}
aside{position:sticky;top:18px;max-height:calc(100vh - 38px);overflow:auto;padding:14px 4px 10px 0;scrollbar-width:thin}
aside h2{font-size:14px;color:#577369;margin:0 14px 14px;font-weight:600}
nav{display:grid;gap:3px}
nav a{line-height:1.42;min-height:43px;gap:12px;padding:10px 14px;font-size:14.5px;border-radius:10px;color:#3e574d}
nav a small{font-size:12px;color:#62786b;font-weight:500;font-variant-numeric:tabular-nums}
nav a.active{background:#d9eee4;color:#115e4e;font-weight:650}
nav a.active small{color:#106b55}
aside p{font-size:13px;line-height:1.7;color:#526e61;margin:16px 12px 0;padding-top:16px;border-top:1px solid #dce7e1}
main{border-radius:20px;border:1px solid #e1ebe5;background:white;min-width:0;padding:2px clamp(20px,3.5vw,46px) 4px}
section{padding:31px 0;border-bottom:1px solid #e2ebe6}
section:last-child{border-bottom:0}
section h2{font-size:24px;font-weight:650;line-height:1.48;color:#17372c;gap:13px;margin:0 0 19px}
section h2 small{display:inline-grid;place-items:center;height:31px;width:34px;border-radius:10px;background:#e5f5ed;color:#166955;font-size:14px;font-weight:650}
strong{font-weight:600;color:#163e32}
p,li{margin:0 0 12px}
p:last-child,li:last-child,section>:last-child{margin-bottom:0}
ol,ul{padding-left:23px;margin:0 0 17px}
li{padding-left:5px}
li::marker{color:#107761;font-weight:600}
code,td:first-child strong{font:14.5px/1.7 Consolas,"Microsoft YaHei UI",monospace;border-radius:6px;padding:3px 6px;background:#edf6f0;color:#145a48;overflow-wrap:anywhere}
table{width:100%;border:1px solid #deebe4;border-radius:13px;border-spacing:0;overflow:hidden;margin:16px 0 18px;text-align:left;font-size:15px;line-height:1.67}
td,th{padding:12px 15px;overflow-wrap:anywhere}
td{border-top:1px solid #e5ede9}
th{background:#f0f7f3;font-weight:600;color:#345344}
td:first-child{width:39%}
figure{margin:22px 0 19px}
.open-image{display:block;width:100%;padding:0;margin:0;background:#f2f7f4;border:1px solid #dce8e2;overflow:hidden;border-radius:15px;cursor:zoom-in}
.open-image:hover{border-color:#83bfa9}
figure img{width:100%;height:auto;display:block}
figure.notify .open-image{max-width:424px;margin:0 auto;background:white;border:0}
figcaption{text-align:center;font-size:13px;color:#5e7468;margin-top:7px}
blockquote{border-left:4px solid #299477;margin:20px 0 10px;border-radius:0 12px 12px 0;background:#edf8f2;color:#294e3f;padding:16px 21px;font-size:15px}
footer{gap:14px;justify-content:space-between;color:#64776d;font-size:13px;margin:24px 0 0}
dialog{margin:auto;padding:0;border:0;background:transparent;max-width:97vw;max-height:96vh;outline:0;overflow:visible}
dialog::backdrop{background:#0b1e19c9}
dialog img{max-width:95vw;max-height:89vh;display:block;margin:auto;cursor:zoom-out;border-radius:10px}
dialog button{position:absolute;right:6px;top:6px;background:#19352ee6;color:white;border-radius:50%;font-size:24px;line-height:36px;width:36px;height:36px}
:focus-visible{outline:3px solid #479a84;outline-offset:2px}
@media(max-width:900px){
.wrap{padding-inline:20px}
.frame{grid-template-columns:1fr;gap:18px}
aside{position:static;max-height:none;padding:0}
aside h2,aside p{display:none}
nav{display:flex;flex-wrap:wrap;gap:6px}
nav a{font-size:14px;padding:6px 12px;min-height:33px;background:#eaf2ee}
nav small{display:none}
.cover p{max-width:66%}
.cover{padding:25px 24px;background-size:cover}
}
@media(max-width:600px){
body{font-size:15px}
.wrap{padding:0 11px 30px}
header{height:66px}.brand{gap:8px}.brand img{width:32px;height:32px}.brand b{font-size:19px}.brand span{font-size:12px;padding-left:8px}.tool{padding:0 9px;font-size:13px;height:32px}.tool svg{display:none}
.cover{padding:20px 19px 124px;min-height:0;background-size:auto 160px;--fog:linear-gradient(180deg,#e9f7f0 0%,#e9f7f0 46%,#e9f7f0bd 60%,transparent 75%);background-position:right bottom}
.cover p,.cover p:first-of-type{max-width:100%;font-size:13px}
h1{font-size:26px}
.frame{margin-top:17px}.frame main{padding-inline:17px}
nav a{font-size:12px;padding:6px 10px}
section{padding-block:23px}section h2{font-size:20px}
table{font-size:13px}th,td{padding:10px 8px}code,td:first-child strong{font-size:13px}
li{padding-left:0}blockquote{font-size:14px;padding:12px}
}
@media print{
@page{size:A4;margin:15mm}
body{background:white;font-size:11pt;line-height:1.62}.wrap{padding:0}header{height:42px}.tool,aside,footer,dialog{display:none!important}.frame{display:block;margin:0}.frame main{border:0;padding:0}.cover{padding:17px 0 0;min-height:0;background:none}.cover::before{display:none}.cover p{max-width:none}h1{font-size:24pt}section h2{font-size:17pt;break-after:avoid}section{padding:16px 0}figure,tr,li,blockquote{break-inside:avoid}.open-image{border:0}.open-image img{width:auto;max-width:100%;max-height:320px;margin:auto}td,th{padding:6px 10px}table{font-size:10pt}}
</style></head><body>
<div class="wrap" id="start">
<header><div class="brand"><img src="${data('src/logo.svg','image/svg+xml')}" alt=""><b>日屿</b><span>使用教程与设计手记</span></div><button class="tool" id="print"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6Z"/></svg>打印文档</button></header>
<div class="cover"><h1>${title}</h1>${intro}</div>
<div class="frame"><aside><h2>阅读目录</h2><nav aria-label="阅读目录">${chapters.map(s=>`<a href="#${s.id}"><small>${s.n}</small>${s.label}</a>`).join('')}</nav><p>在日屿主界面按 <strong>F1</strong> 可查阅教程。<br>点击文中的图片可放大。</p></aside>
<main>${chapters.map(s=>`<section id="${s.id}"><h2><small>${s.n}</small>${s.label}</h2>${s.content}</section>`).join('')}</main></div>
<footer><span>日屿 1.0 · Windows 桌面版</span><a href="#start">回到顶部 ↑</a></footer></div>
<dialog aria-label="放大查看截图"><img alt=""><button id="close" aria-label="关闭图片">×</button></dialog>
<script>
const sections=[...document.querySelectorAll('section')],tabs=[...document.querySelectorAll('nav a')];
function sync(){let selected=0;sections.forEach((s,i)=>{if(s.getBoundingClientRect().top<window.innerHeight*.31)selected=i;});
if(innerHeight+scrollY>=document.documentElement.scrollHeight-3)selected=sections.length-1;
tabs.forEach((a,i)=>{a.classList.toggle('active',selected===i);if(i===selected)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});}
addEventListener('scroll',sync,{passive:true});addEventListener('load',sync);sync();
const dialog=document.querySelector('dialog'),full=document.querySelector('dialog img');
document.querySelectorAll('figure button').forEach(b=>b.addEventListener('click',()=>{const img=b.querySelector('img');full.src=img.src;full.alt=img.alt;dialog.showModal();}));
dialog.addEventListener('click',()=>dialog.close());
document.getElementById('print').addEventListener('click',()=>window.print());
</script></body></html>`;
fs.mkdirSync('build',{recursive:true});
fs.writeFileSync('build/README.html',html);console.log('Manual generated:',chapters.length,'sections,',html.length,'chars.');
