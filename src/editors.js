'use strict';
let editing=null, acceptDialog=null, cancelDialog=null, currentSearch=[], focusBack=null;
function hidePop(){if(pop.matches(':popover-open'))pop.hidePopover();pop.innerHTML='';}
function menu(anchor,buttons,xy) {
  hidePop();pop.innerHTML=buttons.join('');pop.showPopover();
  const a=anchor.getBoundingClientRect(),b=pop.getBoundingClientRect();
  const x=xy?.x??(a.right-b.width),y=xy?.y??(a.bottom+5);
  pop.style.left=Math.max(8,Math.min(innerWidth-b.width-8,x))+'px';
  pop.style.top=(y+b.height>innerHeight-10?Math.max(8,(xy?.y??a.top)-b.height-6):y)+'px';
  $('button',pop)?.focus({preventScroll:true});
}
const option=(value,label,sel)=>`<option value="${esc(value)}" ${value===sel?'selected':''}>${esc(label)}</option>`;
const formHead=(label,extra='')=>`<div class="dialog-top"><h2 id="dialog-heading">${label}</h2>${extra}${ib('close','X','关闭')}</div>`;
const formBottom=(label,extra='')=>`<div class="dialog-bottom">${extra}<span class="spacer"></span>${btn('close','取消','','secondary')}<button type="submit" class="primary">${label}</button></div>`;
const field=(name,content,cls='')=>`<label class="field ${cls}"><span>${name}</span>${content}</label>`;
const dateIn=(id,d,req=false)=>`<input id="${id}" type="date" min="1900-01-01" max="2199-12-31" value="${esc(d)}" ${req?'required':''}>`;
const timeIn=(id,v)=>`<input id="${id}" type="time" value="${esc(v)}">`;
const inTitle=(val,placeholder,max=180)=>`<input autocomplete="off" type="text" id="title" class="edit-title" maxlength="${max}" value="${esc(val)}" aria-label="名称" placeholder="${esc(placeholder)}" required>`;
const textarea=(s,placeholder='添加备注…')=>`<textarea id="note" aria-label="备注" rows="2" maxlength="5000" placeholder="${esc(placeholder)}">${esc(s)}</textarea>`;
const deleteBtn=(action,key)=>btn(action,'删除','Trash2','danger-link',key,'删除',16);
const getVal=id=>$(id,modal)?.value||'';
const trouble=(txt,sel='')=>{
  const warn=$('.warn',modal);
  if(warn){warn.hidden=false;warn.textContent=txt;warn.scrollIntoView({block:'nearest'});}else toast(txt);
  if(sel)$(sel,modal)?.focus();
  return false;
};
function dialog(content,cls='',focus='') {
  hidePop();
  if(!modal.open)focusBack=document.activeElement;
  if($('#toast',modal))document.body.append($('#toast'));
  modal.className=cls;modal.innerHTML=content;cancelDialog=null;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  if(focus) {
    const el=$(focus,modal);if(el) {el.focus({preventScroll:true});if(el.tagName==='INPUT'&&el.type==='text')el.setSelectionRange(el.value.length,el.value.length);}
  }
}
function closeDialog(back=false) {
  hidePop();
  const cancel=cancelDialog;
  if($('#toast',modal))document.body.append($('#toast'));
  if(modal.open)modal.close();
  modal.innerHTML='';editing=null;acceptDialog=null;cancelDialog=null;
  if(back&&cancel)cancel();
  else if(focusBack?.isConnected)focusBack.focus({preventScroll:true});
}
function confirmBox(title,message,label,fn,danger=false,onCancel=null) {
  dialog(`${formHead(esc(title))}<p class="confirm-text">${esc(message)}</p><div class="dialog-bottom">${btn('close','取消','','secondary')}${btn('confirm',esc(label),'',danger?'primary danger':'primary')}</div>`,'confirm-box','[data-a="close"]');
  acceptDialog=fn;cancelDialog=onCancel;
}
function colorPicker(value) {
  return `<fieldset class="choice-block"><legend>颜色</legend><div class="swatches">${M.colors.map((c,i)=>`<label style="${colorStyle(i)}" title="${c[2]}色"><input type="radio" name="color" value="${i}" ${i===value?'checked':''}><span>${ic('Check',17)}</span></label>`).join('')}</div></fieldset>`;
}
function weekPicker(a) {
  return `<fieldset class="choice-block week-picker"><legend>重复日</legend><div class="day-options">${M.days.map((x,i)=>`<label><input type="checkbox" name="week" value="${i+1}" ${a.includes(i+1)?'checked':''}><span>周${x}</span></label>`).join('')}</div><div class="presets">${btn('week-preset','每天','','text-link','daily')}${btn('week-preset','周一至周五','','text-link','work')}${btn('week-preset','周末','','text-link','weekend')}</div></fieldset>`;
}
const getWeek=()=>$$('[name=week]:checked',modal).map(x=>Number(x.value));
const getColor=()=>Number(getVal('input[name=color]:checked'));
const warnHtml='<div class="warn" role="alert" hidden></div>';
const formWrap=(name,head,content,footer)=>`<form id="${name}" autocomplete="off">${head}<div class="dialog-body">${content}${warnHtml}</div>${footer}</form>`;
function stepHtml(s,checks=[]) {
  return `<div class="step" data-id="${s.id}"><input class="step-tick" type="checkbox" aria-label="子任务已完成" ${checks.includes(s.id)?'checked':''}><input class="step-name" type="text" maxlength="180" aria-label="子任务名称" placeholder="子任务内容" value="${esc(s.text)}">${ib('remove-step','X','删除子任务',undefined,'mini',15)}</div>`;
}
function taskEditor(key='',d=day,title='',pid=ui.page==='project'?ui.pid:'',repeatMode=false,draft=null) {
  const x=key?M.find(db,key):null;
  if(key&&!x)return;
  const t=x?.t||draft||M.makeTask(title,d,pid);
  const series=!!x&&M.repeating(t),r=M.result(t,x?.d??d);
  editing={type:'task',key,t,d:x?.d??d};
  const toggle=`<button type="button" id="flag" data-a="important" class="iconbtn" title="标为重要" aria-label="标为重要" aria-pressed="${t.important}">${ic('Flag',19)}</button>`;
  const scope=series?`<div class="scope">${ic('Repeat2',17)}<span>${esc(M.rule(t))}</span><select aria-label="修改范围" id="scope">${option('single','仅修改这一天',repeatMode?'series':'single')}${option('series','修改整个重复任务',repeatMode?'series':'single')}</select></div>`:'';
  const projectSel=`<select id="project">${option('','未分项目',t.project)}${db.projects.map(p=>option(p.id,p.title,t.project)).join('')}</select>`;
  const freq=`<select id="repeat">${Object.entries(M.repeatLabels).map(([k,l])=>option(k,l,t.repeat)).join('')}</select>`;
  const alarm=`<select id="reminder">${M.reminders.map(n=>option(n,alarmText(n),t.reminder)).join('')}</select>`;
  const content=`${inTitle(t.title,'准备做什么？')}${textarea(t.note)}
    ${scope}
    <div class="field-row date-row">
      ${field('<span id="date-label">日期</span>'+btn('unset-date','待安排','','text-link'),dateIn('date',series&&!repeatMode?x.d:t.date))}
      ${field('时间'+btn('unset-time','清除','','text-link'),timeIn('time',t.time))}
      ${field('提醒',alarm)}
    </div>
    <div class="field-row" id="repeat-row">${field('所属项目',projectSel)}${field('重复',freq,'freq-field')}${field('重复至（可选）',dateIn('until',t.until),'until-field')}</div>
    ${weekPicker(t.week)}
    <p class="hint rule-hint" hidden></p>
    <div class="steps-box"><div class="steps-title"><b>子任务</b>${btn('add-step','添加','Plus','text-link',undefined,'添加子任务',15)}</div><div id="steps">${t.steps.map(s=>stepHtml(s,r.checks)).join('')}</div></div>`;
  dialog(formWrap('task-form',formHead(x?'编辑任务':'新建任务',toggle),content,formBottom(x?'保存修改':'添加任务',x?deleteBtn('delete-task',key):'')),'task-editor','#title');
  taskFields();
}
function taskFields() {
  const one=getVal('#scope')==='single',freq=getVal('#repeat'),repeat=!one&&freq!=='none';
  $('.freq-field').hidden=one;$('.week-picker').hidden=!repeat||freq!=='custom';$('.until-field').hidden=!repeat;
  $('#date-label').textContent=repeat?'开始日期':'日期';
  $('[data-a="unset-date"]').hidden=repeat||!getVal('#date');
  $('[data-a="unset-time"]').hidden=!getVal('#time');
  let hint='';
  if(repeat)hint=freq==='monthly'||freq==='yearly'?'遇到没有这一天的月份，会安排在当月最后一天。':freq==='weekly'?'每周按开始日期所在的星期重复。':'每次完成单独记录，过往未完成的重复任务留在日历中。';
  if(getVal('#scope')==='series')hint='将更新整组任务。已完成的记录仍可在「全部任务」的已完成页查看。';
  if(one)hint='保存后，这一天会成为单独的任务，其他日期照常重复。';
  if(getVal('#reminder')!=='-1'&&!getVal('#time'))hint='设置提醒时请同时指定日期和时间。';
  const el=$('.rule-hint');el.textContent=hint;el.hidden=!hint;
}
function saveTask() {
  const ed=editing,{t,d,key}=ed,title=getVal('#title').trim(),date=getVal('#date'),time=getVal('#time');
  if(!title)return trouble('写下一个任务名称吧。','#title');
  const one=getVal('#scope')==='single',freq=one?'none':getVal('#repeat'),repeat=freq!=='none';
  const week=getWeek(),until=repeat?getVal('#until'):'',reminder=+getVal('#reminder');
  if((repeat||time||reminder>=0)&&!M.validDate(date))return trouble('请选择日期。','#date');
  if(reminder>=0&&!M.validTime(time))return trouble('请填写任务时间，或选择不提醒。','#time');
  if(freq==='custom'&&!week.length)return trouble('至少选择一个重复日。');
  if(until&&until<date)return trouble('结束日期不能早于开始日期。','#until');
  const checks=[],steps=[];
  $$('.step',modal).forEach(row=>{
    const text=$('.step-name',row).value.trim();if(!text)return;
    steps.push({text,id:row.dataset.id});if($('.step-tick',row).checked)checks.push(row.dataset.id);
  });
  const values={title,date,time,note:getVal('#note').trim(),project:getVal('#project'),important:$('#flag').getAttribute('aria-pressed')==='true',repeat:freq,until,week:week.length?week:t.week,reminder,steps,demo:false};
  if(repeat&&!M.next({...t,...values,records:{}},date,false))return trouble('这个日期范围内没有选中的重复日，请调整日期或星期。');
  const changedAlarm=!key||time!==t.time||date!==(one?d:t.date)||reminder!==t.reminder;
  if(reminder>=0&&changedAlarm&&!repeat&&!M.completed(t,d)) {
    const alarmMs=new Date(date+'T'+time).getTime()-reminder*60000;
    if(alarmMs<Date.now()-60000)return trouble('提醒时间已过，请选择之后的时间或改为不提醒。','#time');
  }
  if(one&&date===d&&time===t.time&&title===t.title&&reminder===t.reminder&&values.note===t.note&&values.important===t.important&&values.project===t.project&&JSON.stringify(t.steps)===JSON.stringify(steps)) {
    M.savedResult(t,d).checks=checks;
    closeDialog();commit('这一天的记录已保存');return;
  }
  const run=()=>{
    const oldRepeat=M.repeating(t),orig=structuredClone(M.result(t,d)),wasTarget=key&&key===db.timer.target;
    let v=one?M.detach(db,t,d,date):t;
    if(oldRepeat&&!repeat&&!one) {
      for(const [oldD,record] of Object.entries(t.records))if(oldD!==d&&record.done) {
        db.tasks.push({...structuredClone(t),id:M.uid(),date:oldD,repeat:'none',until:'',reminder:-1,records:{once:structuredClone(record)},demo:false});
      }
      v.records={once:orig};
    }
    if(!oldRepeat&&repeat) {
      const first=M.next({...t,...values,records:{}},date,false);
      v.records={[first.d]:orig};
    }
    Object.assign(v,values);
    for(const record of Object.values(v.records))record.checks=record.checks.filter(id=>steps.some(st=>st.id===id));
    const when=repeat?(oldRepeat?d:M.next({...v,records:{}},date,false)?.d||date):date;
    const data=M.savedResult(v,when);
    data.checks=checks;
    if(!key)db.tasks.push(v);
    if(wasTarget)db.timer.target=M.ref(v,when);
    if(!key&&ui.page==='all')ui.allFilter='pending';
    if(!key&&ui.page==='project')ui.projectFilter='pending';
    if(!key&&ui.page==='calendar'&&date){ui.selected=date;ui.calMonth=M.monthStart(date);}
    if(ed.fromQuick&&$('#quick-input'))$('#quick-input').value='';
    const missed=repeat&&reminder>=0&&changedAlarm&&M.suppressPast(db,v.id);
    closeDialog();
    const nextD=repeat?M.next(v,date,false)?.d:date;
    commit(missed?'已保存，已过时的提醒会自动跳过':key?'任务已更新':nextD?'已添加到'+M.relative(nextD,day):'已添加到「全部任务」');
  };
  if(M.repeating(t)&&!one&&!repeat)confirmBox('停止重复？','将保留以往的完成记录，并把这条计划改为单次任务。','确认修改',run,false,()=>taskEditor(key,day,'','',true));
  else run();
}
function removeTask(k) {
  const x=M.find(db,k);if(!x)return;
  const {t,d}=x,repeat=M.repeating(t);
  const del=single=>{
    closeDialog();
    const saved=structuredClone(t),i=db.tasks.indexOf(t);
    if(single)t.records[d]={done:'',checks:[],skip:true};
    else db.tasks.splice(i,1);
    const prev=db.timer.target;
    if(prev===k||(!single&&prev.split('@')[0]===t.id))db.timer.target='';
    commit(single?'已删除这一次':'任务已删除',()=>{
      if(single)t.records=saved.records;else db.tasks.splice(i,0,saved);
      db.timer.target=prev;
    });
  };
  if(!repeat)confirmBox('删除这项任务？',t.title,'删除',()=>del(false),true);
  else{
    dialog(`${formHead('删除重复任务')}<p class="confirm-text">${esc(t.title)}<br>整组删除会同时移除过往的完成记录。</p><div class="dialog-bottom">${btn('close','取消','','secondary')}${btn('del-one','仅 '+M.fmt(d),'','secondary')}${btn('del-all','删除整组','','primary danger')}</div>`,'confirm-box');
    acceptDialog=del;
  }
}
function habitEditor(id='') {
  const h=habit(id)||M.makeHabit('');
  editing={type:'habit',id,h};
  const habitLabels=['饮水','阅读','拉伸','睡眠','早起','锻炼','树叶','咖啡','骑行','音乐','写作','语言','步行','饮食','健康','休息','心情','学习','花朵','闹钟'];
  const picks=`<fieldset class="choice-block"><legend>图标</legend><div class="icon-choices">${M.habitIcons.map((icon,i)=>`<label title="${habitLabels[i]}"><input type="radio" aria-label="${habitLabels[i]}" name="habit-icon" value="${icon}" ${h.icon===icon?'checked':''}><span>${ic(icon,19)}</span></label>`).join('')}</div></fieldset>`;
  const content=`${inTitle(h.title,'例如，每晚读书 20 分钟',60)}${picks}${colorPicker(h.color)}${weekPicker(h.week)}<div class="field-row">${field('开始日期',dateIn('date',h.start,true))}${field('打卡提醒（可选）'+btn('unset-time','清除','','text-link'),timeIn('time',h.time))}</div><p class="hint">留空则不提醒。连续天数只计算安排了打卡的日期。</p>`;
  dialog(formWrap('habit-form',formHead(id?'编辑习惯':'新建习惯'),content,formBottom(id?'保存修改':'添加习惯',id?deleteBtn('delete-habit',id):'')),'habit-editor','#title');
}
function saveHabit() {
  const {h,id}=editing,week=getWeek(),title=getVal('#title').trim();
  if(!title)return trouble('请输入习惯名称。','#title');
  if(!week.length)return trouble('至少选择一个打卡日。');
  const changed=!id||h.time!==getVal('#time')||h.start!==getVal('#date')||h.week.join()!==week.join();
  Object.assign(h,{title,week,start:getVal('#date'),time:getVal('#time'),color:getColor(),icon:getVal('[name=habit-icon]:checked'),demo:false});
  if(!id)db.habits.push(h);
  const missed=changed&&h.time&&M.suppressPast(db,h.id);
  closeDialog();commit(missed?'已保存，下次打卡日开始提醒':id?'习惯已更新':'习惯已添加');
}
function projectEditor(id='') {
  const p=project(id)||M.makeProject('',db.projects.length%M.colors.length);
  editing={type:'project',p,id};
  dialog(formWrap('project-form',formHead(id?'编辑项目':'新建项目'),inTitle(p.title,'项目名称',50)+textarea(p.note,'这个项目要完成什么？')+colorPicker(p.color)+field('截止日期（可选）',dateIn('date',p.due)),formBottom(id?'保存修改':'创建项目',id?deleteBtn('delete-project',id):'')),'project-editor','#title');
}
function saveProject() {
  const {p,id}=editing,title=getVal('#title').trim();
  if(!title)return trouble('请输入项目名称。','#title');
  Object.assign(p,{title,note:getVal('#note').trim(),color:getColor(),due:getVal('#date'),demo:false});
  if(!id) {db.projects.push(p);ui.pid=p.id;ui.page='project';ui.projectFilter='pending';}
  closeDialog();commit(id?'项目已更新':'项目已创建');
}

function searchEditor() {
  dialog(`<h2 id="dialog-heading" class="sr-only">搜索日屿</h2><div class="search-head">${ic('Search',21)}<input id="search-input" type="search" placeholder="搜索任务、备注、项目或习惯" autocomplete="off" aria-label="搜索内容">${ib('close','X','关闭')}</div><div id="search-list"></div><div class="search-foot"><span>↑ ↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span></div>`,'search-dialog','#search-input');
  searchList();
}
let searchActive=0;
function searchList() {
  const q=getVal('#search-input').trim().toLowerCase();
  const matches=(...args)=>args.join(' ').toLowerCase().includes(q);
  const tasks=db.tasks.filter(t=>matches(t.title,t.note,project(t.project)?.title,...t.steps.map(s=>s.text))).map(t=>M.next(t,day)||M.next(t,day,false)||M.next(t,t.date,false)||M.item(t));
  const ps=db.projects.filter(p=>matches(p.title,p.note)),hs=db.habits.filter(h=>matches(h.title));
  const entry=(icon,title,type,value,action)=>`<button type="button" class="search-result" data-a="${action}" data-v="${esc(value)}">${ic(icon,18)}<b>${esc(title)}</b><span>${esc(type)}</span></button>`;
  const results=[
    ...sorted(tasks).sort((a,b)=>Number(a.done)-Number(b.done)).map(x=>entry(x.done?'CircleCheck':'Circle',x.t.title,(x.done?'已完成 · ':'')+M.relative(x.d,day),M.ref(x.t,x.d),'edit-task')),
    ...ps.map(p=>entry('Folder',p.title,'项目',p.id,'project')),
    ...hs.map(h=>entry(h.icon,h.title,'习惯',h.id,'edit-habit'))
  ];
  $('#search-list').innerHTML=results.length?`<h3 class="group-title">${q?'搜索结果':'所有内容'}<span>${results.length}</span></h3>${results.join('')}`:empty('SearchX',q?'没有找到相关内容':'暂无内容','',btn('from-search',q?'添加为任务':'新建任务','Plus','secondary small'));
  currentSearch=$$('.search-result',modal);
  searchActive=0;currentSearch[0]?.classList.add('selected');
}
function durationEditor() {
  dialog(formWrap('duration-form',formHead('自定义时长'),field('时长（1 – 180 分钟）',`<input id="minutes" type="number" required min="1" max="180" value="${Math.round(db.timer.duration/60)}">`),formBottom('确定')),'confirm-box','#minutes');
  $('#minutes').select();
}
function settingsEditor() {
  const p=db.prefs;
  const switchRow=(id,title,note,checked)=>`<label class="setting-row"><span><strong>${title}</strong><small>${note}</small></span><input type="checkbox" class="switch" id="${id}" ${checked?'checked':''}></label>`;
  const contents=`${field('首页称呼（可选）',`<input type="text" id="nick" maxlength="12" placeholder="怎么称呼你？" value="${esc(p.nick)}">`)}
    ${switchRow('tray','关闭窗口后留在系统托盘','程序运行时才能提醒。右键托盘图标可彻底退出。',p.tray)}
    ${switchRow('sound','提醒声音','任务、习惯和专注结束时播放提示音。',p.sound)}
    <div class="setting-row"><span><strong>桌面提醒</strong><small>测试时会立即显示一条示例提醒。</small></span>${btn('test-alert','测试提醒','BellRing','secondary small',undefined,'测试提醒',15)}</div>
    <div class="settings-section"><h3>数据与备份</h3>
    <p class="hint">数据自动保存在这台电脑。可导出 JSON 文件，在另一台电脑的日屿中恢复。</p>
    <div class="setting-buttons">${btn('export','导出备份','Download','secondary small',undefined,'导出备份',16)}${btn('import','恢复备份','Upload','secondary small',undefined,'恢复备份',16)}${native?btn('data-folder','复制数据目录','FolderOpen','secondary small',undefined,'复制数据目录路径',16):''}</div>
    ${M.hasDemo(db)?btn('clear-demo','移除示例内容','Eraser','text-link',undefined,'移除示例内容',15):''}
    </div>
    <div class="key-tips"><span>新建任务 <kbd>Ctrl N</kbd></span><span>搜索 <kbd>Ctrl K</kbd></span><span>快速输入 <kbd>Q</kbd></span></div>
    <div class="about">日屿 1.0 · Windows 版 <button type="button" data-a="notices" class="text-link">第三方许可</button></div>`;
  dialog(formWrap('settings-form',formHead('设置'),contents,formBottom('保存设置',btn('exit','退出日屿','Power','danger-link',undefined,'完全退出日屿',16))),'settings-editor');
}
function saveSettings(){
  Object.assign(db.prefs,{nick:getVal('#nick').trim(),tray:$('#tray').checked,sound:$('#sound').checked});
  closeDialog();commit('设置已保存');
}
function clearSamples() {
  confirmBox('移除示例内容？','只移除自带的示例任务、习惯与项目。你新建的内容、编辑并保存过的示例，以及你正在使用的项目都会保留。','移除示例',()=>{
    const old=structuredClone(db);M.clearDemo(db);ui.page='day';
    commit('已移除示例内容',()=>{db=old;});
  },true);
}
function previewImport(text) {
  try {
    const s=M.validate(JSON.parse(text.replace(/^\uFEFF/,'')));
    const msg=`这份备份包含 ${s.tasks.length} 条任务、${s.projects.length} 个项目和 ${s.habits.length} 个习惯。恢复会替换当前内容，并重置正在进行的计时。${native?'原数据会自动备份到本机。':'请先导出当前数据。'}`;
    confirmBox('恢复这份备份？',msg,'确认恢复',()=>{
      s.timer=M.timer(s.timer.duration,'',s.timer.rest);
      const previous=db?structuredClone(db):null;db=s;ui.page='day';loadViewPrefs();
      commit('备份已恢复',previous?()=>{db=previous;loadViewPrefs();}:null,true);
    },true);
  } catch(e) {confirmBox('无法恢复','请检查这是不是日屿导出的完整 JSON 备份。当前数据没有改变。','返回设置',settingsEditor);}
}
function exportData(){
  if(native)post({type:'export',payload:JSON.stringify(db,null,2)});
  else{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));a.download='日屿备份-'+day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
}
function importData(){
  if(native)post({type:'import'});
  else {
    const el=document.createElement('input');el.type='file';el.accept='.json,application/json';
    el.onchange=async()=>{if(el.files[0])previewImport(await el.files[0].text());};el.click();
  }
}
function openNotices() {
  dialog(`${formHead('第三方许可')}<pre class="notices">${esc(licenses)}</pre><div class="dialog-bottom">${btn('settings','返回设置','','secondary')}</div>`,'notices-box');
}
function openHelp() {
  dialog(`${formHead('使用教程与设计手记')}<div class="help-shell"><nav class="help-nav" aria-label="教程目录">${manual.map((part,i)=>btn('help-part',esc(part.title),'','',i)).join('')}</nav><article class="reading" tabindex="0"></article></div>`,'help-dialog');
  helpSection(0);
}
function helpSection(i) {
  const part=manual[i];if(!part)return;
  $$('.help-nav button',modal).forEach((button,n)=>button.setAttribute('aria-current',n===i?'page':'false'));
  const el=$('.reading',modal);
  el.innerHTML=`<h3>${esc(part.title)}</h3>${part.html}<footer>${i>0?btn('help-part','上一节','ChevronLeft','text-link',i-1):''}<span class="spacer"></span>${i<manual.length-1?btn('help-part','下一节 · '+esc(manual[i+1].title),'','text-link',i+1):btn('close','完成阅读','Check','text-link')}</footer>`;
  el.scrollTop=0;
}
function editMenu(k,anchor,xy) {
  const x=M.find(db,k);if(!x)return;
  const {t,d}=x;
  menu(anchor,[
    btn('edit-task','编辑任务','Pencil','',k),
    btn('star',t.important?'取消重要':'标为重要','Flag','',k),
    ...(!x.done?[btn('start-for','专注这项任务','Timer','',k),
    d!==day?btn('reschedule','移到今天','Sun','',k+'|0'):btn('reschedule','移到明天','CalendarArrowUp','',k+'|1')]:[]),
    ...(M.repeating(t)?[btn('edit-series','修改重复规则','Repeat2','',k)]:[]),
    btn('duplicate','复制任务','Copy','',k),
    btn('delete-task','删除任务','Trash2','danger-link',k)
  ],xy);
}
function alertAction(a,action) {
  if(!db||a.kind==='test')return;
  if(a.kind==='focus') {
    if(db.timer.until&&'f:'+db.timer.until===a.token&&M.finishFocus(db,Date.now()+200))commit('计时结束');
    if(action==='open')go('focus');
    return;
  }
  const [id,d]=a.key.split('@');
  if(action==='snooze')db.alerts[a.token]=Date.now()+600000;
  else db.alerts[a.token]=0;
  if(action==='done') {
    const t=M.find(db,a.key),h=habit(id);
    if(a.kind==='task'&&t)M.toggle(t.t,t.d,true);
    else if(a.kind==='habit'&&h)M.checkHabit(h,d,true);
  }
  commit(action==='snooze'?'10 分钟后再次提醒':'');
  if(action==='open') {
    if(a.kind==='task'&&M.find(db,a.key))taskEditor(a.key);
    else if(a.kind==='habit')go('habit');
  }
}
