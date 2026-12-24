'use strict';
const $ = (selector,root=document)=>root.querySelector(selector);
const $$ = (selector,root=document)=>[...root.querySelectorAll(selector)];
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic = (name,size=18,cls='')=>`<svg class="ic ${cls}" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-${name}"/></svg>`;
const logo = `<img class="brandmark" width="40" height="40" src="data:image/svg+xml;base64,%%LOGO%%" alt="">`;
const attr = (key,value)=>value===undefined?'':` ${key}="${esc(value)}"`;
const btn = (action,label,icon='',cls='',data=undefined,tip='',size=18)=>`<button type="button" class="${cls}" data-a="${action}"${attr('data-v',data)}${tip?attr('title',tip)+(label?'':attr('aria-label',tip)):''}>${icon?ic(icon,size):''}${label}</button>`;
const ib = (action,icon,tip,data,cls='',size=18)=>btn(action,'',icon,'iconbtn '+cls,data,tip,size);
const badge = (n,cls='')=>`<span class="badge ${cls}">${n}</span>`;
const colorStyle = i=>`--c:${M.colors[i][0]};--soft:${M.colors[i][1]}`;
const meter = (value,color='var(--pine)')=>`<span class="meter"><i style="width:${value}%;background:${color}"></i></span>`;
const names = {day:'我的一天',all:'全部任务',calendar:'计划日历',habit:'习惯打卡',stats:'数据回顾',projects:'我的项目',focus:'专注计时'};
const navList = [['day','Sun'],['all','ListChecks'],['calendar','CalendarDays'],['habit','Sprout'],['stats','ChartNoAxesColumn']];
const main=$('#main'), view=$('#view'), modal=$('#modal'), pop=$('#popover');
const native=!!window.chrome?.webview;
const project=id=>db.projects.find(p=>p.id===id);
const habit=id=>db.habits.find(h=>h.id===id);
let db, day=M.today(), undoAction=null, to=null;
const ui={page:'day',pid:'',collapsed:false,showDone:true,allFilter:'pending',projectFilter:'pending',sort:'time',selected:day,week:M.monday(day),report:M.monday(day),calMonth:M.monthStart(day)};
const timerLeft=()=>db.timer.until?Math.max(0,Math.ceil((db.timer.until-Date.now())/1000)):db.timer.remaining;
const clockText=n=>M.pad(Math.floor(n/60))+':'+M.pad(n%60);
const navItem=(name,icon,count)=>`<button type="button" data-a="page" data-v="${name}" class="nav-item ${ui.page===name?'active':''}" title="${names[name]}" ${ui.page===name?'aria-current="page"':''}>${ic(icon,20)}<span>${names[name]}</span>${count?badge(count):''}</button>`;
function side() {
  const count=M.due(db,day).filter(x=>!x.done).length;
  const tasks=M.pending(db,day);
  const hasSample=M.hasDemo(db);
  return `<div class="side-top">
    <div class="brand"><button class="brand-home" data-a="page" data-v="day" title="日屿 · 我的一天">${logo}<b>日屿</b></button>${ib('collapse',ui.collapsed?'PanelLeftOpen':'PanelLeftClose',ui.collapsed?'展开侧栏':'收起侧栏',undefined,'collapse',17)}</div>
    <button class="searchbox" data-a="search" title="搜索任务 (Ctrl+K)">${ic('Search',17)}<span>搜索</span><kbd>Ctrl K</kbd></button>
    <nav>${navList.map(([name,icon])=>navItem(name,icon,name==='day'?count:name==='all'?tasks.length:0)).join('')}</nav>
    </div>
    <div class="side-projects">
      <div class="project-heading">${btn('page','我的项目','','projects-home','projects','查看全部项目')}${ib('new-project','Plus','新建项目',undefined,'mini',17)}</div>
      <div class="project-links">
      ${db.projects.map(p=>`<button type="button" data-a="project" data-v="${p.id}" title="${esc(p.title)}" class="nav-item project-link ${ui.page==='project'&&p.id===ui.pid?'active':''}" style="${colorStyle(p.color)}"><i class="nav-dot"></i><span>${esc(p.title)}</span><small>${tasks.filter(x=>x.t.project===p.id).length||''}</small></button>`).join('')}
      ${!db.projects.length?btn('new-project','新建项目','FolderPlus','nav-item empty-project'):''}
      </div>
      ${ib('page','Folders','我的项目','projects','collapsed-project')}
    </div>
    <div class="side-bottom">
      ${hasSample?`<div class="demo-hint"><span>${ic('Lightbulb',15)}含示例数据</span>${btn('clear-demo','移除','','text-link',undefined,'只移除示例内容')}</div>`:''}
      <button type="button" class="nav-item focus-nav ${ui.page==='focus'?'active':''}" data-a="page" data-v="focus" title="专注计时">${ic('Timer',20)}<span>专注计时</span>${db.timer.until||db.timer.remaining<db.timer.duration?`<strong data-clock>${clockText(timerLeft())}</strong>`:''}</button>
      <div class="sidebar-tools">${btn('settings','<span>设置</span>','Settings','nav-item',undefined,'设置与备份',20)}${ib('help','CircleHelp','使用教程 (F1)',undefined,'help-button',18)}</div>
    </div>`;
}
const titleRow=(title,sub='',right='')=>`<header class="page-title"><div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="actions">${right}</div></header>`;
const empty=(icon,title,note='',action='')=>`<div class="empty"><span class="empty-mark">${ic(icon,30)}</span><strong>${esc(title)}</strong>${note?`<p>${esc(note)}</p>`:''}${action}</div>`;
const actionAdd=(value,txt='新建任务')=>btn('new-task',txt,'Plus','primary',value,'新建任务 (Ctrl+N)');
const sortButton=()=>ib('sort','ArrowDownUp','任务排序',undefined,'',17);
function sorted(items,mode=ui.sort) {
  const important=(a,b)=>Number(b.t.important)-Number(a.t.important);
  const chronological=(a,b)=>(a.d||'z').localeCompare(b.d||'z')||(a.t.time||'z').localeCompare(b.t.time||'z');
  const order=new Map(db.tasks.map((t,i)=>[t.id,i]));
  return [...items].sort((a,b)=>mode==='manual'?order.get(a.t.id)-order.get(b.t.id):mode==='priority'?important(a,b)||chronological(a,b):chronological(a,b)||important(a,b));
}
function projectTag(p) {
  return p?`<span class="tag" style="${colorStyle(p.color)}" title="${esc(p.title)}"><i></i>${esc(p.title)}</span>`:'';
}
function row(x,opts={}) {
  const {t,d,done}=x,k=M.ref(t,d),p=project(t.project),r=M.result(t,d);
  const late=!done&&d&&d<day;
  const showDay=opts.date||late;
  const details=[];
  if(showDay || t.time)details.push(`<span class="${late?'danger-text':''}">${ic(late?'CalendarClock':showDay?'CalendarDays':'Clock3',14)}${late?'逾期 '+M.delta(day,d)+' 天':showDay?esc(M.relative(d,day)):''}${showDay&&t.time?' ':''}${esc(t.time)}</span>`);
  if(t.reminder>=0)details.push(`<span title="${esc(alarmText(t.reminder))}">${ic('Bell',14)}</span>`);
  if(M.repeating(t))details.push(`<span title="${esc(M.rule(t))}">${ic('Repeat2',15)}${opts.compact?'':esc(M.rule(t))}</span>`);
  if(t.steps.length)details.push(`<span title="子任务">${ic('ListChecks',15)}${r.checks.length}/${t.steps.length}</span>`);
  if(t.note&&!t.steps.length)details.push(`<span title="有备注">${ic('AlignLeft',14)}</span>`);
  if(opts.history&&r.done)details.push(`<span>完成于 ${M.relative(r.done.slice(0,10),day)} ${r.done.slice(11,16)}</span>`);
  return `<div class="task-row ${done?'is-done':''} ${opts.compact?'compact':''}" data-key="${k}" ${ui.sort==='manual'&&!done?'draggable="true"':''}>
    ${ui.sort==='manual'&&!done?`<span class="grip" title="拖动排序">${ic('GripVertical',14)}</span>`:''}
    <button class="check" data-a="toggle-task" data-v="${k}" aria-pressed="${done}" aria-label="${done?'取消完成':'完成'} ${esc(t.title)}">${ic('Check',14)}</button>
    <button type="button" class="task-body" data-a="edit-task" data-v="${k}" title="${esc(t.title)}"><span class="task-name"><span>${esc(t.title)}</span>${t.important?ic('Flag',15,'flag'):''}</span>${details.length?`<span class="task-meta">${details.join('')}</span>`:''}</button>
    ${!opts.hideProject&&!opts.compact&&p?`<button type="button" class="tag-button" data-a="project" data-v="${p.id}">${projectTag(p)}</button>`:''}
    ${ib('task-menu','Ellipsis','更多操作',k,'dots',18)}
  </div>`;
}
const rows=(xs,opts)=>`<div class="task-rows">${xs.map(x=>row(x,opts)).join('')}</div>`;
const groupTitle=(txt,count,cls='')=>`<h3 class="group-title ${cls}">${txt} <span>${count}</span></h3>`;
function quickAdd(d,pid='') {
  return `<form id="quick" class="quick" data-day="${d}" data-project="${pid}">${ic('Plus',18)}<input id="quick-input" maxlength="180" placeholder="快速添加任务，按回车保存" aria-label="快速添加任务" autocomplete="off" aria-describedby="quick-preview">${btn('expand-quick','','Maximize2','iconbtn mini',undefined,'补充时间、提醒或重复规则 (Ctrl+Enter)',15)}<button class="quick-submit" type="submit" title="保存任务">${ic('CornerDownLeft',16)}</button></form><div id="quick-preview" aria-live="polite" hidden></div>`;
}
function habitIcon(h,size=21) {return `<span class="habit-icon" style="${colorStyle(h.color)}">${ic(h.icon,size)}</span>`;}
function habitCheck(h,d,small=false) {
  const done=h.log.includes(d),future=d>day,active=M.isHabitDay(h,d);
  return `<button type="button" class="habit-check ${small?'small':''} ${done?'checked':''} ${!active&&!done?'not-scheduled':''}" data-a="check-habit" data-v="${h.id}@${d}" aria-pressed="${done}" aria-label="${esc(h.title)} ${M.fmt(d)} ${done?'取消打卡':'打卡'}" title="${M.fmt(d)} · ${done?'已打卡':!active?'未安排':future?'还没到这一天':'点击打卡'}" ${future||!active&&!done?'disabled':''}>${done?ic('Check',small?16:17):!active?'<i></i>':small?'':ic('Check',17)}</button>`;
}
function habitInfo(h) {
  const n=M.streak(h,day);
  return `<div class="habit-info"><strong>${esc(h.title)}</strong><span>${n?`${ic('Flame',14,'flame')}连续 ${n} 天`:esc(M.daySchedule(h.week))}${h.time?' · '+h.time:''}</span></div>`;
}
function habitPanel() {
  const hs=M.dayHabits(db,day),n=hs.filter(h=>h.log.includes(day)).length;
  return `<section class="card glance"><div class="panel-head"><h2>习惯打卡</h2><span class="ratio">${n} / ${hs.length}</span>${ib('page','ChevronRight','查看全部习惯','habit','to-page')}</div>
    ${hs.length?`<div class="glance-habits">${hs.slice(0,5).map(h=>`<div class="habit-home"><button class="habit-summary" data-a="edit-habit" data-v="${h.id}">${habitIcon(h)}${habitInfo(h)}</button>${habitCheck(h,day)}</div>`).join('')}</div>${hs.length>5?btn('page','查看另外 '+(hs.length-5)+' 个习惯','','text-link','habit'):''}`:empty('Sprout',db.habits.length?'今天没有打卡安排':'从一个小习惯开始','',btn('new-habit','新建习惯','Plus','secondary small'))}
  </section>`;
}
function projectPanel() {
  return `<section class="card glance projects-panel"><div class="panel-head"><h2>项目进度</h2>${ib('page','ChevronRight','查看全部项目','projects','to-page')}</div>
    ${db.projects.length?`<div class="project-summaries">${db.projects.slice(0,4).map(p=>{
      const a=M.progress(db,p.id,day);return `<button class="progress-item" data-a="project" data-v="${p.id}" style="${colorStyle(p.color)}"><span class="progress-title"><i></i><b>${esc(p.title)}</b><span>${a.done} / ${a.total}</span></span>${meter(a.percent,'var(--c)')}</button>`;
    }).join('')}</div>`:empty('FolderOpen','把相关任务放进一个项目','',btn('new-project','新建项目','Plus','secondary small'))}
  </section>`;
}
function home() {
  const list=M.due(db,day),done=list.filter(x=>x.done),todo=sorted(list.filter(x=>!x.done)),late=sorted(M.overdue(db,day));
  const hour=new Date().getHours();
  const greeting=hour<5?'夜深了':hour<11?'早上好':hour<13?'中午好':hour<18?'下午好':'晚上好';
  const name=db.prefs.nick.trim();
  const percent=M.pct(done.length,list.length);
  return `<header class="hero">
    <div class="hero-copy"><button class="hero-date" data-a="page" data-v="calendar" title="打开计划日历">${ic('CalendarDays',16)}${M.fmt(day,true)}<span>${M.dayName(day)}</span></button>
    <h1><span>${greeting}${name?'，'+esc(name):''}</span>${ic(hour>=18||hour<5?'MoonStar':'Sun',28,'hello-icon')}</h1>
    <div class="day-progress">${list.length?`${meter(percent)}<span>今日已完成 <b>${done.length}</b> / ${list.length}</span>`:`<span>${late.length?'有 '+late.length+' 项逾期待处理':'今天想先做什么？'}</span>`}</div></div>
  </header>
  <div class="home-grid">
    <section class="card task-panel">
      <div class="panel-head"><h2>今日任务</h2>${badge(todo.length)}<div class="actions">${sortButton()}${actionAdd(day)}</div></div>
      ${quickAdd(day)}
      ${late.length?`<div class="late-group"><div class="subhead">${groupTitle('已逾期',late.length,'danger-text')}${btn('move-today','全部移到今天','','text-link')}</div>${rows(late)}</div>${todo.length?groupTitle('今天',todo.length):''}`:''}
      ${todo.length?rows(todo):!late.length?empty(done.length?'CircleCheckBig':'ListPlus',done.length?'今天的任务都完成了':'今天还没有任务',done.length?'留点时间给自己吧。':'在上方输入今天想做的第一件事。'):''}
      ${done.length?`<div class="completed-block"><button class="completed-heading" data-a="show-done" aria-expanded="${ui.showDone}">${ic(ui.showDone?'ChevronDown':'ChevronRight',16)} 已完成 <span>${done.length}</span></button>${ui.showDone?rows(sorted(done)):''}</div>`:''}
    </section>
    <div class="right-column">${habitPanel()}${projectPanel()}</div>
  </div>`;
}

const alarmText=n=>n<0?'不提醒':n===0?'准时提醒':n===1440?'提前 1 天':n>=60?'提前 '+(n/60)+' 小时':'提前 '+n+' 分钟';
function tabs(action,options,value,cls='') {
  return `<div class="tabs ${cls}">${options.map(([id,label,count])=>`<button type="button" class="tab ${value===id?'selected':''}" data-a="${action}" data-v="${id}" aria-pressed="${value===id}">${esc(label)}${count!=null?`<small>${count}</small>`:''}</button>`).join('')}</div>`;
}
function allTasks(p=null) {
  const filter=p?ui.projectFilter:ui.allFilter,within=x=>!p||x.t.project===p.id;
  const active=M.pending(db,day).filter(within);
  const done=M.history(db).filter(within);
  const important=active.filter(x=>x.t.important);
  const series=db.tasks.filter(t=>M.repeating(t)&&(!p||t.project===p.id)).map(t=>M.next(t,day,false)||M.next(t,t.date,false)||M.item(t));
  let items=filter==='done'?done:filter==='priority'?important:filter==='repeat'?series:active;
  let sub=`共 ${active.length} 项待办${important.length?'，其中 '+important.length+' 项重要':''}`;
  let overview='';
  if(p){
    const a=M.progress(db,p.id,day);
    sub=`${esc(p.note)||'项目任务'}${p.due?'　·　截止 '+M.fmt(p.due,true):''}`;
    overview=`<div class="project-overview card" style="${colorStyle(p.color)}">
      <span class="project-icon">${ic('FolderOpen',26)}</span>
      <div class="flex-fill"><div class="progress-title"><b>已完成 ${a.done} / ${a.total} 项</b><strong>${a.percent}%</strong></div>${meter(a.percent,'var(--c)')}<small>重复任务只计入今天应做的次数</small></div></div>`;
  }
  let content='';
  if(filter==='done')content=rows(items,{date:true,history:true,hideProject:!!p});
  else if(filter==='repeat'){
    content=`<p class="note">展示每条重复计划，点任务可修改单次安排或整组规则。</p>`+items.map(x=>`<div class="series-row">${row(x,{date:true,hideProject:!!p})}${!M.next(x.t,day,false)?'<span class="ended">已结束</span>':''}</div>`).join('');
  } else if(ui.sort==='manual'||ui.sort==='priority')content=rows(sorted(items),{date:true,hideProject:!!p});
  else{
    const groups=[['已逾期',x=>x.d&&x.d<day],['今天',x=>x.d===day],['明天',x=>x.d===M.add(day,1)],['接下来',x=>x.d>M.add(day,1)],['待安排',x=>!x.d]];
    for(const [label,test] of groups) {
      const part=sorted(items.filter(test));
      if(part.length)content+=groupTitle(label,part.length,label==='已逾期'?'danger-text':'')+rows(part,{date:!['今天','明天','待安排'].includes(label),hideProject:!!p});
    }
  }
  const header=titleRow(p?esc(p.title):'全部任务',sub,(p?ib('edit-project','Pencil','编辑项目',p.id,'bordered'):'')+actionAdd(day));
  return `${p?btn('page','我的项目','ChevronLeft','back','projects'):''}${header}${overview}
    <section class="card list-page">
      <div class="list-tools">${tabs('task-filter',[['pending','待完成',active.length],['priority','重要',important.length],['repeat','重复',series.length],['done','已完成',done.length]],filter)}${['pending','priority'].includes(filter)?sortButton():''}</div>
      ${filter==='pending'?quickAdd(day,p?.id||''):''}
      ${items.length?content:empty(filter==='done'?'CircleCheck':'ListChecks',({pending:'没有待办任务',priority:'没有标为重要的任务',repeat:'还没有重复任务',done:'还没有完成记录'})[filter],filter==='pending'?'添加任务后，它们会按日期排列在这里。':'',filter==='pending'||filter==='repeat'?actionAdd(day):'')}
    </section>`;
}
function projects() {
  return titleRow('我的项目','重复任务只计入今天应做的次数',btn('new-project','新建项目','Plus','primary'))+
  (db.projects.length?`<div class="projects-grid">${db.projects.map(p=>{
    const a=M.progress(db,p.id,day), count=M.pending(db,day).filter(x=>x.t.project===p.id).length;
    return `<article class="card project-card" style="${colorStyle(p.color)}">
      <div class="project-card-head"><span class="project-icon">${ic('Folder',24)}</span>${ib('edit-project','Pencil','编辑项目',p.id)}</div>
      <button type="button" class="project-open" data-a="project" data-v="${p.id}"><h2>${esc(p.title)}</h2><p>${esc(p.note)||'暂无项目说明'}</p>
        <div class="progress-title"><b>已完成 ${a.done} / ${a.total}</b><strong>${a.percent}%</strong></div>${meter(a.percent,'var(--c)')}
        <footer>${ic('ListTodo',15)} ${count} 项待办 ${a.late?`<span class="danger-text">${a.late} 项逾期</span>`:''}${p.due?`<span>${M.fmt(p.due)}截止</span>`:''}</footer>
      </button></article>`;
  }).join('')}</div>`:`<section class="card">${empty('Folders','给工作和学习各建一个项目','把相关任务放在一起，随时查看完成进度。',btn('new-project','新建项目','Plus','primary'))}</section>`);
}
function periodBar(action,label,back='回到本周',disableNext=false) {
  return `<div class="period-bar">${ib(action,'ChevronLeft','上一段时间','-1','bordered',17)}<strong>${label}</strong><button type="button" class="iconbtn bordered" data-a="${action}" data-v="1" title="下一段时间" ${disableNext?'disabled':''}>${ic('ChevronRight',17)}</button>${btn(action,back,'','secondary small','0')}</div>`;
}
const rangeLabel=first=>M.fmt(first,first.slice(0,4)!==day.slice(0,4))+' – '+M.fmt(M.add(first,6),M.add(first,6).slice(0,4)!==first.slice(0,4));
const seriesDays=(first,n=7)=>Array.from({length:n},(_,i)=>M.add(first,i));
function calendar() {
  const month=ui.calMonth,chosen=ui.selected;
  const label=month.slice(0,4)+'年'+Number(month.slice(5,7))+'月';
  const days=seriesDays(M.monday(month),Math.ceil((M.weekday(month)-1+M.lastDay(month))/7)*7);
  const all=M.due(db,chosen),forDay=sorted(all.filter(x=>!x.done)).concat(sorted(all.filter(x=>x.done)));
  const hs=M.dayHabits(db,chosen);
  return `${titleRow('计划日历','',actionAdd(chosen))}
    <div class="cal-layout"><section class="card calendar">
      ${periodBar('cal-step',label,'今天')}
      <div class="cal-weekdays">${M.days.map(x=>`<span>${x}</span>`).join('')}</div>
      <div class="month-grid">${days.map(d=>{
        const events=sorted(M.due(db,d)).sort((a,b)=>Number(a.done)-Number(b.done));
        return `<button type="button" data-a="cal-pick" data-v="${d}" title="${M.fmt(d)}，${events.length} 项任务" aria-pressed="${d===chosen}" class="cal-cell ${d===day?'today':''} ${d===chosen?'chosen':''} ${M.ym(d)!==M.ym(month)?'outside':''}">
          <span class="date-number"><span class="sr-only">${M.fmt(d,true).split("月")[0]}月</span>${+d.slice(8)}<span class="sr-only">日，共${events.length}项任务</span></span>
          ${events.slice(0,2).map(x=>`<span class="cal-line ${x.done?'cal-done':''}" style="${colorStyle(project(x.t.project)?.color??3)}">${esc(x.t.title)}</span>`).join('')}
          ${events.length>2?`<small>+${events.length-2} 项</small>`:''}
        </button>`;
      }).join('')}</div></section>
      <section class="card day-agenda"><div class="panel-head"><h2>${M.fmt(chosen)} <span>${M.dayName(chosen)}</span></h2>${ib('new-task','Plus','在这天添加任务',chosen,'to-page')}</div>
        ${forDay.length?rows(forDay,{compact:true}):empty('CalendarPlus','这一天没有任务','',btn('new-task','添加任务','Plus','secondary small',chosen))}
        ${hs.length?`<div class="cal-habits">${groupTitle('习惯',hs.length)}${hs.map(h=>`<div class="habit-home">${habitIcon(h,17)}<b>${esc(h.title)}</b>${habitCheck(h,chosen,true)}</div>`).join('')}</div>`:''}
      </section>
    </div>`;
}
function habits() {
  const dates=seriesDays(ui.week),hs=db.habits;
  const todayItems=M.dayHabits(db,day), doneCount=todayItems.filter(h=>h.log.includes(day)).length;
  return `${titleRow('习惯打卡',`今天已打卡 ${doneCount} / ${todayItems.length} 项`,btn('new-habit','新建习惯','Plus','primary'))}
    <section class="card habits-card"><div class="week-bar">${periodBar('habit-step',rangeLabel(ui.week))}<span class="muted">可补打过去的习惯</span></div>
    ${hs.length?`<div class="habit-table"><div class="habit-grid week-names"><span>习惯</span>${dates.map(d=>`<div class="${d===day?'week-today':''}"><small>周${M.days[M.weekday(d)-1]}</small><span>${+d.slice(8)}</span></div>`).join('')}<span></span></div>
    ${hs.map(h=>`<div class="habit-grid"><button type="button" class="habit-summary" data-a="edit-habit" data-v="${h.id}">${habitIcon(h)}${habitInfo(h)}</button>${dates.map(d=>`<div class="habit-cell ${d===day?'week-today':''}">${habitCheck(h,d,true)}</div>`).join('')}${ib('edit-habit','Pencil','编辑习惯',h.id,'',16)}</div>`).join('')}</div>
    <div class="legend"><span><i class="green-square"></i>已打卡</span><span><i class="gray-square"></i>待打卡</span><span><i class="gray-dot"></i>未安排</span></div>`:empty('Sprout','想养成什么习惯？','可以从每天散步、喝水或阅读开始。',btn('new-habit','新建习惯','Plus','primary'))}</section>
    ${hs.length?`<section class="card habits-review"><h2>近 30 天</h2><div class="habit-review-grid">${hs.map(h=>{
        const ds=seriesDays(M.add(day,-29),30),n=ds.filter(d=>h.log.includes(d)).length;
        return `<button class="habit-history" data-a="edit-habit" data-v="${h.id}" style="${colorStyle(h.color)}"><div class="progress-title"><b>${esc(h.title)}</b><span>${n} 天</span></div>
        <div class="heatmap">${ds.map(d=>`<i class="${h.log.includes(d)?'hit':M.isHabitDay(h,d)?'scheduled':''}" title="${M.fmt(d)} · ${h.log.includes(d)?'已打卡':M.isHabitDay(h,d)?'未打卡':'未安排'}"></i>`).join('')}</div></button>`;
    }).join('')}</div></section>`:''}`;
}
function stats() {
  const week=seriesDays(ui.report),history=M.history(db),data=week.map(d=>{
    const tasks=history.filter(x=>M.result(x.t,x.d).done.slice(0,10)===d);
    const habits=db.habits.filter(h=>h.log.includes(d));
    const minutes=Math.round(db.sessions.filter(x=>x.date===d).reduce((n,x)=>n+x.seconds,0)/60);
    return {d,tasks,habits,minutes};
  });
  const all=data.flatMap(x=>x.tasks);
  const totals=[all.length,data.reduce((n,x)=>n+x.habits.length,0),data.reduce((n,x)=>n+x.minutes,0)],max=Math.max(4,...data.map(x=>x.tasks.length));
  const ps=[...db.projects,{id:'',title:'未分项目',color:7}].map(p=>({...p,count:all.filter(x=>x.t.project===p.id).length})).filter(p=>p.count).sort((a,b)=>b.count-a.count);
  const sessions=db.sessions.filter(x=>week.includes(x.date)).reverse();
  return `${titleRow('数据回顾','按实际完成日期统计',periodBar('report-step',rangeLabel(ui.report),'回到本周',ui.report>=M.monday(day)))}
  <div class="metrics">${[['CircleCheckBig','完成任务','项',3],['Sprout','习惯打卡','次',2],['Timer','专注时长','分钟',1]].map(([icon,txt,unit,c],i)=>`<article class="card metric" style="${colorStyle(c)}"><span class="habit-icon">${ic(icon,23)}</span><div><span>${txt}</span><b>${totals[i]} <small>${unit}</small></b></div></article>`).join('')}</div>
  <div class="report-grid">
   <section class="card report-card"><h2>每日完成任务</h2><div class="bars">${data.map(({tasks,d})=>`<button data-a="open-day" data-v="${d}" title="${M.fmt(d)} 完成 ${tasks.length} 项"><span>${tasks.length}</span><i style="height:${Math.max(2,tasks.length/max*78)}%" class="${d===day?'bar-today':''}"></i><small>周${M.days[M.weekday(d)-1]}</small></button>`).join('')}</div></section>
   <section class="card report-card"><h2>按项目统计</h2>${ps.length?`<div class="project-summaries">${ps.map(p=>`<div class="progress-item" style="${colorStyle(p.color)}"><div class="progress-title"><i></i><b>${esc(p.title)}</b><span>${p.count} 项</span></div>${meter(M.pct(p.count,all.length),'var(--c)')}</div>`).join('')}</div>`:empty('ChartColumn','这周还没有完成记录')}</section>
   </div>
   <section class="card report-card report-log"><h2>专注记录</h2>${sessions.length?sessions.map(x=>`<div class="log-row">${ic('Timer',16)}<span>${esc(x.title)}</span><small>${M.fmt(x.date)}</small><b>${Math.round(x.seconds/60)} 分钟</b></div>`).join(''):empty('Timer','这周还没有专注记录','',btn('page','去专注','ArrowRight','secondary small','focus'))}</section>`;
}
function focusView() {
  const f=db.timer,left=timerLeft(),active=f.until||f.remaining!==f.duration;
  const things=sorted(M.pending(db,day));
  const chosen=M.find(db,f.target);
  if(chosen&&!things.some(x=>M.ref(x.t,x.d)===f.target))things.unshift(chosen);
  const sessions=db.sessions.filter(s=>s.date===day).reverse();
  const minutes=Math.round(sessions.reduce((a,b)=>a+b.seconds,0)/60);
  return `${titleRow('专注计时',`今天已专注 ${minutes} 分钟`)}
    <section class="card focus-card"><div class="focus-content">
    ${tabs('focus-type',[['work','专注'],['rest','休息']],f.rest?'rest':'work','segmented')}
    <div id="clock-ring" style="--done:${(1-left/f.duration)*360}deg"><div><strong data-clock>${clockText(left)}</strong><span>${f.until?f.rest?'休息中':'专注中':active?'已暂停':f.rest?'放松一下':'准备开始'}</span></div></div>
    <div class="durations">${(f.rest?[5,10,15]:[15,25,45,60]).map(n=>btn('duration',n+' 分钟','',n*60===f.duration?'selected':'',String(n))).join('')}${btn('custom-duration','自定义','','',undefined,'自定义时长')}</div>
    ${!f.rest?`<label class="target-field">关联任务<select id="focus-target" ${active?'disabled':''}><option value="">自由专注</option>${things.map(x=>`<option value="${M.ref(x.t,x.d)}" ${M.ref(x.t,x.d)===f.target?'selected':''}>${esc(x.t.title)} · ${M.relative(x.d,day)}</option>`).join('')}</select></label>`:''}
    <div class="actions">${btn('focus-toggle',f.until?'暂停':active?'继续计时':f.rest?'开始休息':'开始专注',f.until?'Pause':'Play','primary big')}${ib('focus-reset','RotateCcw','重置计时',undefined,'bordered big')}</div>
    <p class="muted">计时期间可以切换页面，结束时会在桌面提醒。</p>
    </div></section>
    ${sessions.length?`<section class="card report-card report-log"><h2>今日专注</h2>${sessions.map(x=>`<div class="log-row">${ic('Timer',16)}<span>${esc(x.title)}</span><b>${Math.round(x.seconds/60)} 分钟</b></div>`).join('')}</section>`:''}`;
}
function render(keep=true) {
  if(!db)return;
  const y=keep?main.scrollTop:0,sideY=$('.project-links')?.scrollTop||0;
  const active=document.activeElement;
  const focusId=active?.id||'';
  const quick=keep?$('#quick-input')?.value||'':'',literal=$('#quick')?.dataset.literal;
  if(ui.page==='project'&&!project(ui.pid))ui.page='projects';
  document.body.classList.toggle('is-collapsed',ui.collapsed);
  $('#sidebar').innerHTML=side();
  $('.project-links').scrollTop=sideY;
  view.className='page-'+ui.page;
  view.innerHTML=({day:home,all:()=>allTasks(),project:()=>allTasks(project(ui.pid)),calendar,projects,habit:habits,stats,focus:focusView})[ui.page]();
  if(quick&&$('#quick-input')){$('#quick-input').value=quick;$('#quick').dataset.literal=literal||'';previewQuick();}
  if(keep&&focusId==='quick-input')$('#quick-input')?.focus({preventScroll:true});
  main.scrollTop=y;
}

