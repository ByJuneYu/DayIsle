const {chromium}=require('playwright');
const path=require('path'),{pathToFileURL}=require('url');
process.chdir(path.join(__dirname,'..'));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE_EXE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1340,height:840},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
 page.on('pageerror',err=>console.log('ERR',err.message,err.stack));
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('CONSOLE',m.text().slice(0,500))});
 await page.goto(pathToFileURL(path.resolve('build/index.html')).href);
 await page.waitForSelector('.task-row',{timeout:3000});
 const shot=async name=>{await page.waitForTimeout(150);await page.screenshot({path:'build/'+name+'.png',animations:'disabled'});};
 for(const name of process.argv.slice(2)){
   if(name.includes('x')&&/^\d+x\d+$/.test(name)){const [width,height]=name.split('x').map(Number);await page.setViewportSize({width,height});}
   else if(name==='task')await page.locator('.task-name').first().click();
   else if(name==='new')await page.locator('[data-a="new-task"]').first().click();
   else if(name==='new-habit')await page.locator('[data-a="new-habit"]').first().click();
   else if(name==='settings')await page.locator('[data-a="settings"]').click();
   else if(name==='empty'){await page.locator('[data-a="clear-demo"]').first().click();await page.locator('[data-a="confirm"]').click();}
   else if(name==='close'){await page.keyboard.press('Escape');continue;}
   else if(name==='collapse'){await page.locator('[data-a="collapse"]').click();}
   else if(name==='project')await page.locator('.project-link').first().click();
   else if(name!=='home') await page.locator(`[data-a="page"][data-v="${name}"]`).first().click();
   await shot(name);
   console.log(name,await page.evaluate(()=>[document.querySelector('#main').scrollHeight,document.querySelector('#main').clientHeight,document.querySelector('#view').scrollWidth,document.querySelector('.task-panel')?.offsetHeight]));
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
