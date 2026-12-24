const fs=require('fs'), path=require('path'), crypto=require('crypto'), sharp=require('sharp');
const {icons}=require('lucide');
const {marked}=require('marked');
process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const put=(f,body)=>fs.writeFileSync(f,body);
const b64=f=>fs.readFileSync(f).toString('base64');
const out='build/';
fs.mkdirSync(out,{recursive:true});
const licenses='Lucide icons\n\n'+read(path.join(path.dirname(require.resolve('lucide')),'../../LICENSE'))+'\n\nMicrosoft WebView2 SDK\n\n'+read('vendor/WebView2/LICENSE.txt');
const js=['model','views','editors','app'].map(n=>read('src/'+n+'.js')).join('\n');
const names=[...new Set([...js.matchAll(/['"]([A-Z][a-zA-Z0-9]*)['"]/g)].map(r=>r[1]))].filter(n=>icons[n]);
const symbols=names.map(name=>`<symbol id="i-${name}" viewBox="0 0 24 24">${icons[name].map(([el,attrs])=>`<${el} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</symbol>`).join('\n');
const manual=read('README.md').split(/^## /m).slice(1).map(part=>{
  const [title,...body]=part.trim().split('\n');
  const text=body.join('\n').replace(/^!\[.*?\]\(.*?\)\s*$/gm,'');
  return {title,html:marked.parse(text)};
});
const bundle=("const licenses="+JSON.stringify(licenses)+";\nconst manual="+JSON.stringify(manual).replace(/</g,'\\u003c')+";\n"+js).replace('%%LOGO%%',b64('src/logo.svg'));
const hash=crypto.createHash('sha256').update(bundle).digest('base64');
const style=read('src/style.css').replace('%%COAST%%',b64('assets/coast.png'));
const html=read('src/index.html').replace('%%HASH%%',hash).replace('%%SYMBOLS%%',()=>symbols).replace('%%STYLE%%',()=>style).replace('%%BUNDLE%%',()=>bundle);
put(out+'index.html',html);
console.log(html.length+' characters, '+names.length+' icons.');
async function icon() {
  const sizes=[16,20,24,32,40,48,64,96,128,256];
  const png=await Promise.all(sizes.map(n=>sharp('src/logo.svg',{density:600}).resize(n,n).png().toBuffer()));
  const info=Buffer.alloc(6+16*sizes.length);info.writeUInt16LE(1,2);info.writeUInt16LE(sizes.length,4);
  let offset=info.length;
  sizes.forEach((n,i)=>{const at=6+i*16;info[at]=info[at+1]=n%256;info.writeUInt16LE(1,at+4);info.writeUInt16LE(32,at+6);info.writeUInt32LE(png[i].length,at+8);info.writeUInt32LE(offset,at+12);offset+=png[i].length;});
  put(out+'app.ico',Buffer.concat([info,...png]));
}
icon().catch(e=>{console.error(e);process.exit(1)});
