const {chromium}=require('playwright'),{pathToFileURL}=require('url'),path=require('path'),assert=require('node:assert/strict');
process.chdir(path.resolve(__dirname,'..'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE_EXE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1024,height:695},timezoneId:'Asia/Shanghai',locale:'zh-CN',reducedMotion:'reduce'});
 const errors=[];page.setDefaultTimeout(3000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.clock.install({time:new Date('2026-12-31T23:59:00+08:00')});
 await page.clock.pauseAt(new Date('2026-12-31T23:59:50+08:00'));
 await page.goto(pathToFileURL(path.resolve('build/index.html')).href);
 await page.evaluate(()=>{
    db=M.blank();
    const a=M.makeTask('每日复习'),b=M.makeTask('寄邮件'),c=M.makeTask('下月计划','2027-01-01');
    a.repeat='daily';M.toggle(a,day,true);
    const h=M.makeHabit('拉伸');M.checkHabit(h,day);
    db.tasks.push(a,b,c);db.habits.push(h);
    db.timer=M.timer(60);db.timer.until=Date.now()+14000;
    commit();$('#quick-input').value='一条未提交的草稿';
 });
 assert.equal(await page.evaluate(()=>day),'2026-12-31');
 await page.clock.fastForward(12000);
 assert.equal(await page.evaluate(()=>day),'2027-01-01');
 assert.equal(await page.locator('#quick-input').inputValue(),'一条未提交的草稿');
 assert.equal(await page.locator('.late-group .task-row').count(),1);
 assert.equal(await page.locator('.task-row:not(.is-done)').count(),3);
 assert.equal(await page.locator('.habit-check').getAttribute('aria-pressed'),'false');
 assert.ok((await page.locator('.hero-date').innerText()).includes('2027年1月1日'));
 console.log('PASS Midnight and New Year rollover, repeat reset, overdue, habit and unsaved quick entry');
 await page.clock.fastForward(4000);
 assert.deepEqual(await page.evaluate(()=>[db.sessions.length,db.sessions[0].date,db.timer.until]),[1,'2027-01-01',0]);
 console.log('PASS Focus moving into next year gets one completion on the correct day');
 await page.evaluate(()=>{
    const p=M.makeProject('长项目名'.repeat(12),6);db.projects.push(p);
    const big=M.makeTask('一二三四五六七八九十'.repeat(18),day,p.id);
    big.note='备注'.repeat(2500);big.important=true;big.repeat='custom';big.week=[1,2,3,4,5,6,7];big.time='22:30';
    big.steps=Array.from({length:30},(_,i)=>({id:M.uid(),text:'第 '+i+' 步'}));
    db.tasks.push(big);db.habits.push(M.makeHabit('很长的习惯名称'.repeat(7)));
    db.prefs.nick='很长很长的名字测试一下呀';commit();
 });
 for(const size of [[1340,852],[1024,695],[814,550]]){
   await page.setViewportSize({width:size[0],height:size[1]});
   for(const view of ['day','calendar','habit','stats','projects','project','focus','all','edit']){
    const issues=await page.evaluate(name=>{
      if(modal.open)closeDialog();
      if(name==='project')chooseProject(db.projects[0].id);
      else if(name==='edit')taskEditor(M.ref(db.tasks.at(-1),day));
      else go(name);
      const el=modal.open?modal:main;
      const trouble=[];
      if(el.scrollWidth>el.clientWidth+2)trouble.push('scroll width '+el.scrollWidth+'/'+el.clientWidth);
      for(const node of el.querySelectorAll('input,select,button')) {
        const rect=node.getBoundingClientRect();
        if(rect.width&&rect.height&&(rect.left<-1||rect.right>innerWidth+1))trouble.push('overflow '+(node.dataset.a||node.id));
      }
      if(name==='edit'&&$('.dialog-bottom').getBoundingClientRect().bottom>innerHeight)trouble.push('save action clipped');
      return trouble;
    },view);
    assert.deepEqual(issues,[],size+' '+view+' '+issues.join(','));
   }
 }
 console.log('PASS 180-character task name, long notes, 30 subtasks, long project and habit names across window sizes');
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
