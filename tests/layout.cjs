const {chromium}=require('playwright'),{pathToFileURL}=require('url'),path=require('path'),fs=require('fs');
process.chdir(path.resolve(__dirname,'..'));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE_EXE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const page=await b.newPage({viewport:{width:1340,height:852},locale:'zh-CN',reducedMotion:'reduce'});
 page.setDefaultTimeout(3000);
 const axe=require.resolve('axe-core/axe.min.js',{paths:[path.resolve('vendor/checks'),path.resolve('.')]});
 await page.addInitScript({path:axe});
 const violations={},errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('build/index.html')).href);
 const scenarios=['day','all','calendar','habit','stats','focus','projects','project','task','settings','new-habit','search','repeat','smart','help','tutorial','shortcuts','design'];
 const show=async name=>await page.evaluate(s=>{
   if(modal.open)closeDialog();
   if(s==='project')chooseProject(db.projects[0].id);
   else if(s==='task'){go('day');taskEditor(M.ref(db.tasks[0],day));}
   else if(s==='settings')settingsEditor();
   else if(s==='new-habit')habitEditor();
   else if(s==='search')searchEditor();
   else if(['help','tutorial','shortcuts','design'].includes(s)){openHelp();helpSection(({help:0,tutorial:1,shortcuts:5,design:7})[s]);}
   else if(s==='repeat')taskEditor(M.ref(db.tasks[1],day),day,'','',true);
   else if(s==='smart'){go('day');$('#quick-input').value='明天 9:30 开组会 #工作计划';previewQuick();}
   else go(s);
 },name);
 try{
 for(const name of scenarios) {
   await show(name);
   if(['day','smart','repeat','help','tutorial','design'].includes(name))await page.screenshot({path:'build/layout-'+name+'.png'});
   if(process.argv.includes('--fast'))continue;
   const out=await page.evaluate(async()=>{
     const data=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
     return data.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>[n.html.slice(0,170),n.target.join(','),n.failureSummary.slice(0,170)])}));
   });
   for(const v of out)for(const [html,target,msg] of v.nodes) {
     const key=v.id+'|'+msg.replace(/Actual[^.]+/,'');
     if(!violations[key])violations[key]={msg,id:v.id,names:new Set(),cases:new Set()};
     violations[key].names.add(name);if(violations[key].cases.size<4)violations[key].cases.add(html);
   }
 }
 for(const size of [[1920,900],[1440,910],[1280,768],[1170,722],[1024,660],[915,641],[820,553]]) {
   await page.setViewportSize({width:size[0],height:size[1]});
   for(const name of scenarios) {
     await show(name);
     if(name==='day'&&[820,1024,1440].includes(size[0]))await page.screenshot({path:'build/size-'+size[0]+'.png'});
     const issues=await page.evaluate(()=>{
       const issues=[];
       for(const use of document.querySelectorAll('svg use'))if(!document.getElementById(use.getAttribute('href').slice(1)))issues.push('Missing icon '+use.getAttribute('href'));
       for(const selector of ['#layout','#sidebar','#view','#main','#modal','.month-grid','.dialog-body','.dialog-top','.dialog-bottom','.task-panel','.glance','.hero','.project-card','.habit-table','.task-name','.habit-info','.tab','.target-field','.week-bar','.report-grid'])for(const el of document.querySelectorAll(selector)){
         if(el.clientWidth&&el.scrollWidth>el.clientWidth+3)issues.push(selector+' overflow '+(el.scrollWidth-el.clientWidth));
       }
       for(const el of document.querySelectorAll('button,input,select')) {
         const r=el.getBoundingClientRect();
         if(!r.width||!r.height)continue;
         if(r.left<-1||r.right>innerWidth+1)issues.push((el.dataset.a||el.id)+' button outside x');
         if(!el.getAttribute('aria-label')&&!el.textContent.trim()&&!el.title&&!el.labels?.length&&el.tagName==='BUTTON')issues.push(el.dataset.a+' unlabeled');
       }
       const foot=document.querySelector('.dialog-bottom');
       if(foot&&foot.getBoundingClientRect().bottom>innerHeight+2)issues.push('Save not visible');
       return issues;
     });
     for(const i of issues)errors.push(size.join('x')+' '+name+' '+i);
   }
 }
 console.log('Layout:',errors.length,'issues',errors.slice(0,15));
 const records=Object.values(violations).map(v=>({...v,names:[...v.names],cases:[...v.cases]}));
 fs.writeFileSync('build/accessibility.json',JSON.stringify(records,null,2));
 console.log('Accessibility:',records.length,'unique issues');
 for(const r of records)console.log(r.id,r.names[0],r.msg.replace(/\n/g,' ').slice(0,170),r.cases[0].slice(0,92));
 if(errors.length||records.length)process.exitCode=1;
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
