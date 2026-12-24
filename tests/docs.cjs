const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),{chromium}=require('playwright'),assert=require('node:assert/strict');
process.chdir(path.resolve(__dirname,'..'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE_EXE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:950},locale:'zh-CN'});
 const errors=[];page.setDefaultTimeout(3500);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))errors.push(r.url())});
 await page.goto(pathToFileURL(path.resolve('build/README.html')).href);
 await page.waitForLoadState('load');
 const md=fs.readFileSync('README.md','utf8');
 const shots=[...md.matchAll(/^!\[.*\]\((images\/[a-z]+\.png)\)$/gm)].map(x=>x[1]);assert.equal(shots.length,5);
 for(const shot of shots)assert.ok(fs.existsSync(shot));
 const state=await page.evaluate(()=>[document.images.length,[...document.querySelectorAll('figure img')].every(i=>i.complete&&i.naturalWidth>0),document.querySelectorAll('section').length, document.querySelectorAll('nav a').length,getComputedStyle(document.querySelector('.cover')).backgroundImage.includes('data:image')]);
 assert.deepEqual(state,[7,true,9,9,true]);console.log('PASS 9 chapters, 5 screenshots, local cover image, valid Markdown image paths');
 await page.screenshot({path:'build/guide-view.png'});
 await page.locator('figure button').first().click();assert.ok(await page.locator('dialog').isVisible());
 await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').isVisible(),false);
 await page.locator('nav a').nth(6).click();await page.waitForTimeout(1100);assert.equal(await page.locator('nav a.active').getAttribute('href'),'#part-7');
 console.log('PASS image zoom, Esc, chapter links and scroll highlighting');
 for(const [w,h] of [[1024,740],[800,680],[390,844],[340,710]]) {
  await page.setViewportSize({width:w,height:h});
  await page.evaluate(()=>{scrollTo({top:0,behavior:'instant'})});
  await page.waitForTimeout(80);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.equal(overflow,0,'Horizontal overflow: '+w);
  if(w===390)await page.screenshot({path:'build/guide-phone.png'});
 }
 assert.deepEqual(errors,[]);console.log('PASS standalone guide offline and 4 narrower sizes');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
