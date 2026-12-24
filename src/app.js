'use strict';
const post=obj=>{if(native)window.chrome.webview.postMessage(obj);};
const storeKey='dayisle-data-v1';
let alarms=[],lastHour=new Date().getHours(),dragKey='',revision=0;
function toast(txt,undo=null) {
  if(!txt)return;
  const e=$('#toast');clearTimeout(to);undoAction=undo;
  e.innerHTML=ic('CircleCheck',18)+`<span>${esc(txt)}</span>`+(undo?btn('undo','撤销','','undo'):'');
  e.classList.add('visible');
  if(modal.open)modal.append(e);
  else if(e.parentElement!==document.body)document.body.append(e);
  to=setTimeout(()=>{e.classList.remove('visible');undoAction=null;},undo?6500:2800);
}
function reportError(message) {
  const box=$('#error');box.innerHTML=`<span>${esc(message)}</span>${btn('export','导出备份','','text-link')}${ib('hide-error','X','关闭提示',undefined,'mini')}`;box.hidden=false;
}
function sendSchedule() {
  alarms=M.schedule(db);if(native)post({type:'schedule',items:alarms,sound:db.prefs.sound,tray:db.prefs.tray});
}
function loadViewPrefs() {
  ui.sort=db.prefs.sort||'time';ui.showDone=db.prefs.showDone!==false;ui.collapsed=!!db.prefs.collapsed;
}
function storeViewPrefs() {
  Object.assign(db.prefs,{sort:ui.sort,showDone:ui.showDone,collapsed:ui.collapsed});
  try{save();}catch(e){reportError('偏好设置未能保存。'+e.message);}
  render();
}
function save(isImport=false) {
  M.prune(db,day);M.validate(db);
  const payload=JSON.stringify(db);
  if(native)post({type:'save',payload,revision:++revision,restore:isImport});
  else localStorage.setItem(storeKey,payload);
  sendSchedule();
}
function commit(message='',undo=null,isImport=false) {
  if(!undo){undoAction=null;$('#toast')?.classList.remove('visible');}
  try{save(isImport);if(!native)$('#error').hidden=true;}
  catch(e){reportError('保存失败，请先导出备份。'+e.message);console.error(e);message='';}
  render();toast(message,undo);
}
function boot(raw,warning='') {
  try{
    db=raw?M.validate(JSON.parse(raw.replace(/^\uFEFF/,''))):M.sample();
    day=M.today();loadViewPrefs();render(false);
    if(!raw)save();else sendSchedule();
    if(warning)reportError(warning);
    post({type:'loaded'});
  }catch(error){
    console.error(error);
    if(native)post({type:'invalid'});
    else showRecovery();
  }
}
function showRecovery() {
  db=null;view.innerHTML=`<section class="card recovery">${empty('FileWarning','暂时无法打开数据','原文件已保留。请从备份恢复，或检查本机数据目录。',btn('import','恢复备份','Upload','primary')+(native?btn('data-folder','数据目录','FolderOpen','secondary'):''))}</section>`;
}
function go(page) {
  if(modal.open)closeDialog();
  ui.page=page;
  if(page==='day')day=M.today();
  if(page==='calendar'){ui.selected=day;ui.calMonth=M.monthStart(day);}
  if(page==='habit')ui.week=M.monday(day);
  if(page==='stats')ui.report=M.monday(day);
  if(page==='all')ui.allFilter='pending';
  if(page==='project')ui.projectFilter='pending';
  render(false);
}
function chooseProject(pid) {ui.pid=pid;go('project');}
function toggleTask(k) {
  const x=M.find(db,k);if(!x)return;
  const before=structuredClone(M.result(x.t,x.d)),on=M.toggle(x.t,x.d);
  commit(on?'任务已完成':'已恢复为待办',()=>{x.t.records[M.idxKey(x.t,x.d)]=before;});
}
function shiftTask(v) {
  const [key,by]=v.split('|'),x=M.find(db,key);if(!x)return;
  const target=M.add(day,Number(by));
  if(M.repeating(x.t)) {
    const old=structuredClone(x.t.records),t=M.detach(db,x.t,x.d,target);
    t.demo=false;
    commit('这一次已移到'+M.relative(target,day),()=>{x.t.records=old;db.tasks=db.tasks.filter(a=>a!==t);});
  }else{
    const prev=x.t.date;x.t.date=target;
    commit('已移到'+M.relative(target,day),()=>{x.t.date=prev;});
  }
}
function updateTimer(fn) {
  const f=db.timer;
  if(f.until||f.duration!==f.remaining)confirmBox('结束当前计时？','这段未完成的时间不会计入专注记录。','结束并继续',fn);
  else fn();
}
function setDuration(n) {updateTimer(()=>{db.timer=M.timer(n*60,db.timer.target,db.timer.rest);commit();});}
function startFor(key) {
  updateTimer(()=>{db.timer=M.timer(db.timer.rest?1500:db.timer.duration,key,false);ui.page='focus';commit();});
}
function toggleFocus() {
  const f=db.timer;
  if(f.until){const left=timerLeft();if(!left)M.finishFocus(db);else{f.remaining=left;f.until=0;}}
  else f.until=Date.now()+f.remaining*1000;
  commit();
}
function parseQuick() {
  const f=$('#quick');
  return M.quickTask($('#quick-input').value,db,f.dataset.day,f.dataset.project,f.dataset.literal==='1');
}
function previewQuick() {
  const f=$('#quick'),input=$('#quick-input'),preview=$('#quick-preview');
  if(!f||!preview)return;
  if(!input.value.trim())f.dataset.literal='';
  const literal=f.dataset.literal==='1',t=parseQuick();
  preview.hidden=!literal&&t.title===input.value.trim();
  if(preview.hidden){preview.innerHTML='';return;}
  let tags=[];
  const next=M.next(t,day,false);
  if(M.repeating(t))tags.push(esc(M.rule(t)));
  if(next)tags.push(esc(M.relative(next.d,day)));
  if(t.time)tags.push(esc(t.time));
  if(t.project)tags.push(esc(project(t.project)?.title));
  preview.innerHTML=`<span>${ic(literal?'Text':'CalendarClock',15)}${literal?'按原文保存':tags.join(' · ')}</span>${btn('quick-literal',literal?'重新识别':'保留原文','','text-link')}`;
}
function quick() {
  const form=$('#quick');if(!form)return;
  const title=$('#quick-input').value.trim();if(!title){$('#quick-input').focus();return;}
  const t=parseQuick();db.tasks.push(t);
  const d=M.next(t,day,false)?.d;
  $('#quick-input').value='';commit(d?'已添加到'+M.relative(d,day):'任务已添加',()=>{db.tasks=db.tasks.filter(x=>x.id!==t.id);});
  $('#quick-input')?.focus();
}
function clearProject(v) {
  const p=project(v);if(!p)return;
  confirmBox('删除项目「'+p.title+'」？','项目里的任务会保留，并移到「未分项目」。','删除项目',()=>{
    const i=db.projects.indexOf(p),ts=db.tasks.filter(t=>t.project===v);
    db.projects.splice(i,1);ts.forEach(t=>t.project='');
    commit('已删除项目，任务已保留',()=>{db.projects.splice(i,0,p);ts.forEach(t=>t.project=v);});
  },true);
}
function clearHabit(v) {
  const h=habit(v);if(!h)return;
  confirmBox('删除这个习惯？','「'+h.title+'」及对应的打卡记录都会被删除。','删除',()=>{
    const i=db.habits.indexOf(h);db.habits.splice(i,1);commit('习惯已删除',()=>db.habits.splice(i,0,h));
  },true);
}
function changeWeek(which,step) {
  const date=step?M.add(ui[which],step*7):M.monday(day);
  if(date<'1900-01-01'||date>'2199-12-24')return;
  ui[which]=date;render();
}
function handle(action,v,anchor) {
  const a=action;
  switch(a) {
    case 'close':closeDialog(true);break;
    case 'confirm':{const fn=acceptDialog;closeDialog();fn?.();break;}
    case 'del-one':case 'del-all':{const fn=acceptDialog;closeDialog();fn?.(a==='del-one');break;}
    case 'page':go(v);break;
    case 'project':chooseProject(v);break;
    case 'collapse':ui.collapsed=!ui.collapsed;storeViewPrefs();break;
    case 'new-task':taskEditor('',v||day);break;
    case 'edit-task':taskEditor(v,day,'','',!modal.open&&((ui.page==='all'&&ui.allFilter==='repeat')||(ui.page==='project'&&ui.projectFilter==='repeat')));break;
    case 'edit-series':taskEditor(v,day,'','',true);break;
    case 'expand-quick':{const t=parseQuick();taskEditor('',t.date,t.title,t.project,false,t);editing.fromQuick=true;break;}
    case 'quick-literal':{const f=$('#quick');f.dataset.literal=f.dataset.literal==='1'?'':'1';previewQuick();$('#quick-input').focus();break;}
    case 'from-search':taskEditor('',day,getVal('#search-input'));break;
    case 'toggle-task':toggleTask(v);break;
    case 'task-menu':editMenu(v,anchor);break;
    case 'delete-task':removeTask(v);break;
    case 'reschedule':shiftTask(v);break;
    case 'star':{const x=M.find(db,v);if(!x)break;x.t.important=!x.t.important;commit(x.t.important?'已标为重要':'已取消重要');break;}
    case 'duplicate':{
      const x=M.find(db,v);if(!x)break;const t={...structuredClone(x.t),demo:false,records:{},id:M.uid(),title:(x.t.title.slice(0,174)+'（副本）'),reminder:-1};
      db.tasks.push(t);commit('已复制任务，提醒默认关闭',()=>db.tasks=db.tasks.filter(a=>a!==t));break;
    }
    case 'move-today':{
      const late=M.overdue(db,day);late.forEach(x=>x.t.date=day);commit('已将逾期任务移到今天',()=>late.forEach(x=>x.t.date=x.d));break;
    }
    case 'show-done':ui.showDone=!ui.showDone;storeViewPrefs();break;
    case 'sort':menu(anchor,[['time','按时间排序','Clock3'],['priority','重要优先','Flag'],['manual','手动拖动排序','GripVertical']].map(([s,n,icn])=>btn('set-sort',n,ui.sort===s?'Check':icn,ui.sort===s?'chosen':'',s)));break;
    case 'set-sort':ui.sort=v;storeViewPrefs();if(v==='manual')toast('拖动任务左侧的手柄调整顺序');break;
    case 'task-filter':if(ui.page==='project')ui.projectFilter=v;else ui.allFilter=v;render();break;
    case 'important':anchor.setAttribute('aria-pressed',String(anchor.getAttribute('aria-pressed')!=='true'));break;
    case 'unset-date':$('#date').value='';$('#time').value='';$('#reminder').value='-1';taskFields();break;
    case 'unset-time':$('#time').value='';if($('#reminder')){$('#reminder').value='-1';taskFields();}break;
    case 'add-step':$('#steps').insertAdjacentHTML('beforeend',stepHtml({id:M.uid(),text:''}));$$('.step-name').at(-1)?.focus();break;
    case 'remove-step':anchor.closest('.step')?.remove();break;
    case 'week-preset':$$('input[name=week]',modal).forEach(x=>x.checked=v==='daily'||(v==='work'?+x.value<=5:+x.value>5));break;
    case 'new-project':projectEditor();break;
    case 'edit-project':projectEditor(v);break;
    case 'delete-project':clearProject(v);break;
    case 'new-habit':habitEditor();break;
    case 'edit-habit':habitEditor(v);break;
    case 'delete-habit':clearHabit(v);break;
    case 'check-habit':{
      const [id,d]=v.split('@'),h=habit(id);if(!h||d>day)break;
      const yes=M.checkHabit(h,d);commit(yes?'打卡成功 · '+h.title:'已取消打卡',()=>M.checkHabit(h,d,!yes));break;
    }
    case 'cal-pick':case 'open-day':if(!M.validDate(v))break;ui.page='calendar';ui.selected=v;ui.calMonth=M.monthStart(v);render(a!=='open-day');break;
    case 'cal-step':{
      const m=v==='0'?M.monthStart(day):M.shiftMonth(ui.calMonth,+v);if(!M.validDate(m))break;
      ui.calMonth=m;ui.selected=v==='0'?day:M.ym(m)+'-'+M.pad(Math.min(+ui.selected.slice(8),M.lastDay(m)));render();break;
    }
    case 'habit-step':changeWeek('week',+v);break;
    case 'report-step':changeWeek('report',+v);break;
    case 'duration':setDuration(+v);break;
    case 'custom-duration':durationEditor();break;
    case 'focus-type':if(db.timer.rest!==(v==='rest'))updateTimer(()=>{db.timer=M.timer(v==='rest'?300:1500,db.timer.target,v==='rest');commit();});break;
    case 'focus-toggle':toggleFocus();break;
    case 'focus-reset':updateTimer(()=>{db.timer=M.timer(db.timer.duration,db.timer.target,db.timer.rest);commit();});break;
    case 'start-for':startFor(v);break;
    case 'search':searchEditor();break;
    case 'settings':settingsEditor();break;
    case 'clear-demo':clearSamples();break;
    case 'data-folder':post({type:'folder'});break;
    case 'export':exportData();break;
    case 'import':importData();break;
    case 'notices':openNotices();break;
    case 'help':openHelp();break;
    case 'help-part':helpSection(+v);break;
    case 'hide-error':$('#error').hidden=true;break;
    case 'test-alert':if(native)post({type:'test',sound:$('#sound')?.checked??true});else toast('提醒测试成功');break;
    case 'exit':confirmBox('退出日屿？','数据已在本机保存。退出后将无法收到桌面提醒。','退出',()=>{if(native)post({type:'exit'});else window.close();});break;
    case 'undo':if(undoAction){const fn=undoAction;undoAction=null;fn();commit('已撤销');}break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-a]');
  if(!b||b.disabled)return;
  const a=b.dataset.a,v=b.dataset.v;
  if(pop.matches(':popover-open'))hidePop();
  handle(a,v,b);
});
document.addEventListener('pointerdown',e=>{if(pop.matches(':popover-open')&&!pop.contains(e.target))hidePop();});
main.addEventListener('scroll',()=>{if(pop.matches(':popover-open'))hidePop();});
window.addEventListener('resize',hidePop);
document.addEventListener('contextmenu',e=>{
  const row=e.target.closest('.task-row');if(row&&!modal.open){e.preventDefault();editMenu(row.dataset.key,row,{x:e.clientX,y:e.clientY});}
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  switch(e.target.id){
    case 'quick':quick();break;
    case 'task-form':saveTask();break;
    case 'habit-form':saveHabit();break;
    case 'project-form':saveProject();break;
    case 'settings-form':saveSettings();break;
    case 'duration-form':{const n=+getVal('#minutes');closeDialog();setDuration(n);break;}
  }
});
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog(true);});
document.addEventListener('focusin',e=>{if(e.target.id==='quick-input')e.target.placeholder='试试「明天 9:30 开组会」';});
document.addEventListener('focusout',e=>{if(e.target.id==='quick-input')e.target.placeholder='快速添加任务，按回车保存';});
document.addEventListener('input',e=>{if(e.target.id==='quick-input'&&!e.isComposing)previewQuick();});
document.addEventListener('compositionend',e=>{if(e.target.id==='quick-input')previewQuick();});
modal.addEventListener('input',e=>{if(e.target.id==='search-input')searchList();if($('.warn',modal))$('.warn',modal).hidden=true;});
document.addEventListener('change',e=>{
  const id=e.target.id;
  if(id==='focus-target'){db.timer.target=e.target.value;commit();return;}
  if(!$('#task-form'))return;
  if(id==='scope')$('#date').value=e.target.value==='single'?editing.d:editing.t.date;
  if(id==='time'&&getVal('#time')&&!getVal('#date'))$('#date').value=day;
  if(id==='time'&&!getVal('#time'))$('#reminder').value='-1';
  if(id==='repeat'&&getVal('#repeat')!=='none'&&!getVal('#date'))$('#date').value=day;
  if(id==='reminder'&&+getVal('#reminder')>=0&&!getVal('#date'))$('#date').value=day;
  taskFields();
});
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
  if(key==='escape'&&pop.matches(':popover-open')){hidePop();e.preventDefault();return;}
  if(modal.open) {
    if(e.target.id==='search-input'&&['arrowdown','arrowup','enter'].includes(key)) {
      e.preventDefault();
      if(key==='enter')return (currentSearch[searchActive]||$('[data-a="from-search"]'))?.click();
      if(!currentSearch.length)return;
      currentSearch[searchActive].classList.remove('selected');
      searchActive=(searchActive+(key==='arrowdown'?1:-1)+currentSearch.length)%currentSearch.length;
      currentSearch[searchActive].classList.add('selected');currentSearch[searchActive].scrollIntoView({block:'nearest'});
    }
    if(key==='enter'&&e.target.classList.contains('step-name')&&!ctrl) {e.preventDefault();if(e.target.value.trim())handle('add-step');return;}
    if(key==='enter'&&ctrl&&$('form',modal)){e.preventDefault();$('form',modal).requestSubmit();}
    return;
  }
  if(!db)return;
  if(key==='f1'){e.preventDefault();openHelp();return;}
  if(ctrl&&key==='enter'&&e.target.id==='quick-input'){e.preventDefault();handle('expand-quick');return;}
  if(ctrl&&['n','k','f'].includes(key)){e.preventDefault();if(key==='n')taskEditor('',ui.page==='calendar'?ui.selected:day);else searchEditor();return;}
  if(e.target.matches('input,textarea,select,[contenteditable]'))return;
  if(ctrl&&key==='z'&&undoAction){e.preventDefault();handle('undo');}
  if(!e.altKey&&!ctrl&&key==='q'){e.preventDefault();if(!$('#quick-input'))go('day');$('#quick-input')?.focus();}
});
document.addEventListener('dragstart',e=>{
  const r=e.target.closest('.task-row[draggable=true]');if(!r)return;
  dragKey=r.dataset.key;e.dataTransfer.setData('text/plain',dragKey);e.dataTransfer.effectAllowed='move';r.classList.add('dragging');
});
document.addEventListener('dragover',e=>{
  if(!dragKey)return;
  const row=e.target.closest('.task-row[draggable=true]');if(!row||row.dataset.key===dragKey)return;
  e.preventDefault();$$('.drag-over').forEach(x=>x.classList.remove('drag-over'));row.classList.add('drag-over');
});
document.addEventListener('drop',e=>{
  if(!dragKey)return;e.preventDefault();const r=e.target.closest('.task-row[draggable=true]');if(!r)return;
  const x=M.find(db,dragKey),y=M.find(db,r.dataset.key);if(!x||!y||x.t===y.t)return;
  const a=db.tasks.indexOf(x.t),b=db.tasks.indexOf(y.t);db.tasks.splice(a,1);db.tasks.splice(b,0,x.t);dragKey='';commit('已调整顺序');
});
document.addEventListener('dragend',()=>{dragKey='';$$('.dragging,.drag-over').forEach(el=>el.classList.remove('dragging','drag-over'));});
function tick() {
  if(!db)return;
  const d=M.today(),h=new Date().getHours();
  if(day!==d||lastHour!==h) {
    if(ui.selected===day){ui.selected=d;ui.calMonth=M.monthStart(d);}
    if(ui.week===M.monday(day))ui.week=M.monday(d);
    if(ui.report===M.monday(day))ui.report=M.monday(d);
    day=d;lastHour=h;sendSchedule();render();
  }
  if(db.timer.until){
    const left=timerLeft();$$('[data-clock]').forEach(el=>el.textContent=clockText(left));
    $('#clock-ring')?.style.setProperty('--done',((1-left/db.timer.duration)*360)+'deg');
    if(!native&&left===0&&M.finishFocus(db))commit('计时结束');
  }
  if(!native) {
    const due=alarms.find(a=>a.when<=Date.now()&&a.kind!=='focus');
    if(due){alertAction(due,'dismiss');toast('提醒 · '+due.title);}
  }
}
window.addEventListener('focus',tick);
document.addEventListener('visibilitychange',tick);
window.addEventListener('error',e=>{if(native)post({type:'error',message:e.message,line:e.lineno});});
if(native) {
  window.chrome.webview.addEventListener('message',e=>{
    const m=e.data;
    switch(m.type) {
      case 'init':boot(m.payload,m.warning);break;
      case 'recovery':showRecovery();break;
      case 'saved':if(m.revision===revision)$('#error').hidden=true;break;
      case 'error':reportError(m.message);break;
      case 'toast':toast(m.message);break;
      case 'tick':tick();break;
      case 'alert':alertAction(m.item,m.action);break;
      case 'page':if(db)go(m.page);break;
      case 'quick':if(db){if(modal.open)closeDialog();taskEditor('',day);}break;
      case 'import':previewImport(m.payload);break;
      case 'exported':toast('备份已导出');break;
    }
  });
  post({type:'ready'});
} else {
  try{boot(localStorage.getItem(storeKey));}catch(e){boot(null);reportError('当前模式无法持久保存，请使用桌面版。');}
}
setInterval(tick,500);
