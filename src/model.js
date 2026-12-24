'use strict';
// DayIsle. Calendar days use local noon to avoid DST boundaries.
const M = (() => {
  const colors = [
    ['#4380d5','#eaf2ff','蓝'], ['#9063cb','#f3edff','紫'], ['#db8535','#fff1df','橘'],
    ['#229873','#e4f6ef','绿'], ['#d35d77','#ffeaf0','粉'], ['#208fa2','#e0f5f7','青'],
    ['#c65d43','#fff0ea','红'], ['#6a8090','#edf2f5','灰']
  ];
  const habitIcons = ['Droplets','BookOpen','PersonStanding','Moon','Sun','Dumbbell','Leaf','Coffee','Bike','Music','PencilLine','Languages','Footprints','Apple','Heart','BedDouble','Smile','Laptop','Flower2','AlarmClock'];
  const allWeek = [1,2,3,4,5,6,7];
  const days = ['一','二','三','四','五','六','日'];
  const repeatLabels = {none:'不重复', daily:'每天', work:'每周一至周五', weekend:'每周末', weekly:'每周', monthly:'每月', yearly:'每年', custom:'自选星期'};
  const reminders = [-1,0,5,10,15,30,60,120,1440];
  const pad = n => String(n).padStart(2,'0');
  const date = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const today = () => date(new Date());
  const dt = s => new Date(s+'T12:00:00');
  const add = (s,n) => { const x=dt(s); x.setDate(x.getDate()+n); return date(x); };
  const delta = (a,b) => Math.round((dt(a)-dt(b))/86400000);
  const weekday = s => dt(s).getDay() || 7;
  const monday = s => add(s,1-weekday(s));
  const ym = s => s.slice(0,7);
  const monthStart = s => ym(s)+'-01';
  const shiftMonth = (s,n) => {const x=dt(monthStart(s)); x.setMonth(x.getMonth()+n);return date(x);};
  const lastDay = s => Number(add(shiftMonth(s,1),-1).slice(8));
  const fmt = (s,y=false) => !s ? '待安排' : `${y?s.slice(0,4)+'年':''}${+s.slice(5,7)}月${+s.slice(8)}日`;
  function relative(s,d=today()) {
    if(!s) return '待安排';
    const n=delta(s,d);
    return n===0?'今天':n===-1?'昨天':n===1?'明天':n===2?'后天':fmt(s,s.slice(0,4)!==d.slice(0,4));
  }
  const dayName = s => '星期'+days[weekday(s)-1];
  const pct = (v,total) => total ? Math.min(100,Math.round(v*100/total)) : 0;
  const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const repeating = t => t.repeat!=='none';
  const idxKey = (t,d) => repeating(t)?d:'once';
  const result = (t,d) => t.records[idxKey(t,d)] || {done:'',checks:[],skip:false};
  const savedResult = (t,d) => t.records[idxKey(t,d)] ||= {done:'',checks:[],skip:false};
  const completed = (t,d) => !!result(t,d).done;
  const stamp = (x=new Date()) => date(x)+'T'+pad(x.getHours())+':'+pad(x.getMinutes())+':'+pad(x.getSeconds());
  const daySchedule = a => a.length===7?'每天':a.join()==='1,2,3,4,5'?'周一至周五':a.join()==='6,7'?'每周末':'每周'+a.map(n=>days[n-1]).join('、');
  const rule = t => t.repeat==='custom'?daySchedule(t.week):t.repeat==='weekly'?'每周'+days[weekday(t.date)-1]:t.repeat==='monthly'?'每月'+Number(t.date.slice(8))+'日':t.repeat==='yearly'?'每年'+fmt(t.date):repeatLabels[t.repeat];
  function occurs(t,d,skip=true) {
    if (!repeating(t)) return t.date===d;
    if (!d || d<t.date || (t.until && d>t.until) || (skip && result(t,d).skip)) return false;
    switch (t.repeat) {
      case 'daily':return true;
      case 'work':return weekday(d)<=5;
      case 'weekend':return weekday(d)>=6;
      case 'weekly':return weekday(t.date)===weekday(d);
      case 'custom':return t.week.includes(weekday(d));
      case 'monthly':return +d.slice(8)===Math.min(+t.date.slice(8),lastDay(d));
      case 'yearly':return d.slice(5,7)===t.date.slice(5,7) && +d.slice(8)===Math.min(+t.date.slice(8),lastDay(d));
      default:return false;
    }
  }
  const item = (t,d=t.date) => ({t,d,done:completed(t,d)});
  function next(t,from=today(),pending=true) {
    if (!repeating(t)) return pending && completed(t,t.date)?null:item(t);
    let d=from<t.date?t.date:from;
    const max=Object.keys(t.records).length+2;
    for(let n=0;n<max;n++) {
      if(t.until&&d>t.until)return null;
      if(t.repeat==='monthly'||t.repeat==='yearly') {
        const annual=t.repeat==='yearly';
        let target=annual?d.slice(0,4)+t.date.slice(4,7)+'-01':monthStart(d);
        let candidate=ym(target)+'-'+pad(Math.min(+t.date.slice(8),lastDay(target)));
        if(candidate<d) {
          target=shiftMonth(target,annual?12:1);
          candidate=ym(target)+'-'+pad(Math.min(+t.date.slice(8),lastDay(target)));
        }
        d=candidate;
      } else {
        for(let i=0;i<7&&!occurs(t,d,false);i++)d=add(d,1);
      }
      if(t.until && d>t.until) return null;
      if(occurs(t,d)&&(!pending||!completed(t,d)))return item(t,d);
      d=add(d,1);
    }
    return null;
  }
  const due = (s,d) => s.tasks.filter(t=>occurs(t,d)).map(t=>item(t,d));
  const pending = (s,d=today()) => s.tasks.map(t=>next(t,d)).filter(Boolean);
  const overdue = (s,d=today()) => s.tasks.filter(t=>!repeating(t)&&t.date&&t.date<d&&!completed(t,t.date)).map(t=>item(t));
  function history(s) {
    const items=[];
    for(const t of s.tasks) for(const [d,r] of Object.entries(t.records)) if(r.done)items.push(item(t,d==='once'?t.date:d));
    return items.sort((a,b)=>result(b.t,b.d).done.localeCompare(result(a.t,a.d).done));
  }
  function toggle(t,d,on=!completed(t,d),when=stamp()) {
    const r=savedResult(t,d);
    r.done=on?when:'';
    r.skip=false;
    if(on)r.checks=t.steps.map(a=>a.id);
    else if(r.checks.length===t.steps.length)r.checks=[];
    return on;
  }
  function detach(s,t,d,copyDay=d) {
    const copy={...structuredClone(t),id:uid(),date:copyDay,repeat:'none',until:'',records:{once:structuredClone(result(t,d))}};
    t.records[d]={done:'',checks:[],skip:true};
    s.tasks.splice(s.tasks.indexOf(t),0,copy);
    return copy;
  }
  const isHabitDay = (h,d) => d>=h.start&&h.week.includes(weekday(d));
  const dayHabits = (s,d) => s.habits.filter(h=>isHabitDay(h,d));
  function checkHabit(h,d,on=!h.log.includes(d)) {
    if(on && !h.log.includes(d))h.log.push(d);
    if(!on)h.log=h.log.filter(x=>x!==d);
    return on;
  }
  function streak(h,d=today()) {
    const log=new Set(h.log);
    let count=0, day=d;
    if(!log.has(day))day=add(day,-1);
    while(day>=h.start&&count<=log.size) {
      if(isHabitDay(h,day)) {
        if(!log.has(day))break;
        count++;
      }
      day=add(day,-1);
    }
    return count;
  }
  function progress(s,pid,d=today()) {
    let done=0,total=0,late=0;
    for (const t of s.tasks) if(t.project===pid) {
      if(repeating(t)) {
        if(occurs(t,d)) {total++; if(completed(t,d))done++;}
      } else {
        total++;if(completed(t,t.date))done++;else if(t.date&&t.date<d)late++;
      }
    }
    return {total,done,late,percent:pct(done,total)};
  }
  function makeTask(title,day=today(),project='') {
    return {id:uid(),title,project,date:day,time:'',repeat:'none',until:'',week:[1,2,3,4,5],reminder:-1,important:false,note:'',steps:[],records:{},demo:false};
  }
  function makeHabit(title,icon='Leaf',color=3,day=today()) {
    return {id:uid(),title,icon,color,start:day,week:[...allWeek],time:'',log:[],demo:false};
  }
  function makeProject(title,color=0) {return {id:uid(),title,color,note:'',due:'',demo:false};}
  const timer = (seconds=1500,target='',rest=false) => ({duration:seconds,remaining:seconds,until:0,target,rest});
  const blank = () => ({app:'dayisle',schema:1,prefs:{nick:'',sound:true,tray:true,sort:'time',collapsed:false,showDone:true},tasks:[],habits:[],projects:[],sessions:[],timer:timer(),alerts:{}});
  const ref = (t,d) => t.id+'@'+(repeating(t)?d:(t.date||''));
  function find(s,key) {
    if(!key)return null;
    const [id,d]=key.split('@'), t=s.tasks.find(x=>x.id===id);
    return t?item(t,repeating(t)?d:t.date):null;
  }
  function sample(d=today()) {
    const s=blank();
    const p=(title,color,note,due='')=>{
      const v=Object.assign(makeProject(title,color),{demo:true,note,due});
      s.projects.push(v);return v.id;
    };
    const work=p('工作计划',0,'安排本周工作，跟进重要节点。',add(d,5));
    const study=p('英语学习',1,'听力、口语和词汇练习。');
    const life=p('生活日常',2,'留点时间给生活。');
    function task(title,project,time,day=d,done=false,more={}) {
      const t=Object.assign(makeTask(title,day,project),{time,demo:true},more);
      if(done)toggle(t,day,true,day+'T'+(time||'10:00')+':00');
      s.tasks.push(t);return t;
    }
    const t=task('整理本周项目进度',work,'10:00',d,false,{important:true,note:'汇总已经完成的工作，列出下周需要跟进的事项。',steps:['收集进度更新','整理关键数据','发给团队确认'].map(text=>({id:uid(),text}))});
    savedResult(t,d).checks.push(t.steps[0].id);
    task('练习英语听力 20 分钟',study,'14:30',d,false,{repeat:'daily'});
    task('下班顺路买水果和牛奶',life,'18:00');
    task('去公园散步',life,'19:30');
    task('回复重要邮件',work,'09:00',d,true);
    task('复习昨天的单词',study,'08:30',d,true);
    task('准备下周例会提纲',work,'10:00',add(d,1));
    task('整理书桌',life,'',add(d,2));
    task('预约周末的羽毛球场',life,'',add(d,-1),true);
    task('完成阅读练习',study,'09:30',add(d,3));
    task('列出本周重点',work,'',add(d,-1),true);
    const habit=(title,icon,color,dd)=>{
      const h=makeHabit(title,icon,color,add(d,-7));h.demo=true;h.log=dd.map(i=>add(d,-i));s.habits.push(h);
    };
    habit('晨间拉伸','PersonStanding',3,[0,1,2,3,4,5,6]);
    habit('喝够 8 杯水','Droplets',0,[1,2,3,5,6]);
    habit('睡前阅读','BookOpen',2,[1,2,3,4,5]);
    return s;
  }
  const hasDemo = s => [...s.tasks,...s.habits,...s.projects].some(x=>x.demo);
  function clearDemo(s) {
    s.tasks=s.tasks.filter(t=>!t.demo);s.habits=s.habits.filter(h=>!h.demo);
    s.projects=s.projects.filter(p=>!p.demo||s.tasks.some(t=>t.project===p.id));
    s.projects.forEach(p=>p.demo=false);
    if(!find(s,s.timer.target))s.timer.target='';
  }
  function schedule(s,now=new Date()) {
    const list=[],d=date(now), ms=now.getTime();
    function push(token,kind,key,title,detail,when) {
      const a=s.alerts[token];
      if (a===0) return;
      if(a && a>0)when=a;
      if (when < ms-86400000 || !Number.isFinite(when))return;
      list.push({token,kind,key,title,detail,when});
    }
    for(let i=-1;i<=3;i++) {
      const day=add(d,i);
      for(const t of s.tasks) {
        if(t.reminder<0||!t.time||!t.date||!occurs(t,day)||completed(t,day))continue;
        const when=new Date(day+'T'+t.time).getTime()-60000*t.reminder;
        const token=`t:${t.id}:${day}:${t.time}:${t.reminder}`;
        if(i===-1&&!s.alerts[token])continue;
        push(token,'task',ref(t,day),t.title,fmt(day)+'  '+t.time+'  ·  任务提醒',when);
      }
      for(const h of s.habits) {
        if(!h.time||!isHabitDay(h,day)||h.log.includes(day))continue;
        const token=`h:${h.id}:${day}:${h.time}`;
        if(i===-1&&!s.alerts[token])continue;
        push(token,'habit',h.id+'@'+day,h.title,fmt(day)+'  '+h.time+'  ·  习惯打卡',new Date(day+'T'+h.time).getTime());
      }
    }
    if(s.timer.until) {
      const f=s.timer;
      list.push({token:'f:'+f.until,kind:'focus',key:f.target,title:f.rest?'休息结束':'本次专注已完成',detail:find(s,f.target)?.t.title||'日屿 · 专注计时',when:f.until});
    }
    return list.sort((a,b)=>a.when-b.when);
  }
  function prune(s,d=today()) {
    const since=add(d,-5);
    for(const token of Object.keys(s.alerts)) if(token.split(':')[2]<since) delete s.alerts[token];
  }
  function finishFocus(s,now=Date.now()) {
    const f=s.timer;if(!f.until||f.until>now)return false;
    if(!f.rest)s.sessions.push({date:date(new Date(f.until)),seconds:f.duration,title:find(s,f.target)?.t.title||'自由专注'});
    s.timer=timer(f.duration,f.target,f.rest);return true;
  }
  function quickTask(input,s,d=today(),pid='',literal=false) {
    const plain=makeTask(input.trim(),d,pid);
    if(literal)return plain;
    const t={...plain};
    let text=plain.title;
    const lead=text.match(/^(今天|明天|后天|每天|工作日|(?:下周|每周|周|星期)[一二三四五六日天]|\d{4}-\d{2}-\d{2})(?=\s|(?:早上|上午|中午|下午|晚上)?\d{1,2}[:：点])/);
    if(lead) {
      const tag=lead[1];
      if(/^\d/.test(tag)) {if(!validDate(tag))return plain;t.date=tag;}
      else if(tag==='每天')t.repeat='daily';
      else if(tag==='工作日')t.repeat='work';
      else if(['今天','明天','后天'].includes(tag))t.date=add(d,['今天','明天','后天'].indexOf(tag));
      else {
        const w=days.indexOf(tag.at(-1).replace('天','日'))+1;
        t.date=tag.startsWith('下周')?add(monday(d),6+w):add(d,(w-weekday(d)+7)%7);
        if(tag.startsWith('每周'))t.repeat='weekly';
      }
      text=text.slice(lead[0].length).trimStart();
    }
    const clock=text.match(/^(早上|上午|中午|下午|晚上)?(\d{1,2})(?:[:：](\d{2})|点(半|\d{1,2}分?)?)(?=\s|$)/);
    if(clock) {
      let h=+clock[2];
      const m=clock[3]?+clock[3]:clock[4]==='半'?30:parseInt(clock[4]||0,10);
      if(h>23||m>59||clock[1]&&h>12)return plain;
      if(['中午','下午','晚上'].includes(clock[1])&&h<12)h+=12;
      if(['早上','上午'].includes(clock[1])&&h===12)h=0;
      t.time=pad(h)+':'+pad(m);
      text=text.slice(clock[0].length).trimStart();
    }
    const matches=s.projects.filter(p=>text.endsWith(' #'+p.title)||text.endsWith(' ＃'+p.title));
    if(matches.length===1) {
      t.project=matches[0].id;text=text.slice(0,-matches[0].title.length-2).trimEnd();
    }
    if(!text||text===plain.title||!validDate(t.date))return plain;
    t.title=text;return t;
  }
  function suppressPast(s,id,now=new Date()) {
    const missed=schedule(s,now).filter(a=>a.kind!=='focus'&&a.key.startsWith(id+'@')&&a.when<now.getTime()-60000);
    for(const a of missed)s.alerts[a.token]=0;
    return missed.length>0;
  }
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1900-01-01'&&d<='2199-12-31'&&date(dt(d))===d;
  const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const idOk = s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s);
  const str = (s,len) => typeof s==='string'&&s.length<=len;
  const weekOk = a=>Array.isArray(a)&&a.length&&a.length<=7&&new Set(a).size===a.length&&a.every(x=>allWeek.includes(x));
  const isObj = x=>x&&typeof x==='object'&&!Array.isArray(x);
  function validate(s) {
    function require(ok) {if(!ok)throw new Error('无法读取这份数据。请使用日屿导出的完整 JSON 备份。');}
    require(isObj(s)&&s.app==='dayisle'&&s.schema===1&&Array.isArray(s.tasks)&&Array.isArray(s.projects)&&Array.isArray(s.habits)&&Array.isArray(s.sessions));
    require(isObj(s.prefs)&&str(s.prefs.nick,25)&&typeof s.prefs.sound==='boolean'&&typeof s.prefs.tray==='boolean');
    require(s.prefs.sort===undefined||['time','priority','manual'].includes(s.prefs.sort));
    require((s.prefs.collapsed===undefined||typeof s.prefs.collapsed==='boolean')&&(s.prefs.showDone===undefined||typeof s.prefs.showDone==='boolean'));
    const ids=new Set();
    for(const v of [...s.projects,...s.tasks,...s.habits]) {
      require(isObj(v)&&idOk(v.id)&&!ids.has(v.id)&&str(v.title,180)&&v.title.trim()&&typeof v.demo==='boolean'); ids.add(v.id);
    }
    const projectIds=new Set(s.projects.map(p=>p.id));
    for(const p of s.projects) require(Number.isInteger(p.color)&&colors[p.color]&&str(p.note,5000)&&(p.due===''||validDate(p.due)));
    for(const t of s.tasks) {
      require(str(t.note,5000)&&(t.date===''||validDate(t.date))&&(t.time===''||validTime(t.time))&&(t.until===''||validDate(t.until))&&(!t.until||t.until>=t.date));
      require((t.project===''||projectIds.has(t.project))&&typeof t.important==='boolean'&&reminders.includes(t.reminder)&&typeof t.repeat==='string'&&Object.hasOwn(repeatLabels,t.repeat)&&weekOk(t.week));
      require((t.date||(!t.time&&!repeating(t)))&&(t.reminder===-1||t.time));
      require(Array.isArray(t.steps)&&t.steps.every(x=>isObj(x)&&idOk(x.id)&&str(x.text,180))&&isObj(t.records));
      for(const [day,r] of Object.entries(t.records)) {
        require((repeating(t)?validDate(day):day==='once')&&isObj(r)&&typeof r.skip==='boolean'&&Array.isArray(r.checks)&&r.checks.every(idOk));
        require(r.done===''||str(r.done,19)&&validDate(r.done.slice(0,10))&&/^T\d\d:\d\d:\d\d$/.test(r.done.slice(10)));
      }
    }
    for(const h of s.habits) require(validDate(h.start)&&weekOk(h.week)&&habitIcons.includes(h.icon)&&Number.isInteger(h.color)&&colors[h.color]&&Array.isArray(h.log)&&h.log.every(validDate)&&(h.time===''||validTime(h.time)));
    const f=s.timer;
    require(isObj(f)&&typeof f.rest==='boolean'&&str(f.target,80)&&/^(?:[A-Za-z0-9_-]+@[\d-]*)?$/.test(f.target)&&Number.isInteger(f.duration)&&f.duration>=60&&f.duration<=10800&&Number.isFinite(f.remaining)&&f.remaining>=0&&f.remaining<=f.duration&&Number.isSafeInteger(f.until)&&f.until>=0);
    require(s.sessions.every(x=>isObj(x)&&validDate(x.date)&&Number.isInteger(x.seconds)&&x.seconds>0&&x.seconds<=10800&&str(x.title,180)));
    require(isObj(s.alerts)&&Object.entries(s.alerts).every(([k,v])=>/^[th]:[A-Za-z0-9_-]+:\d{4}-\d{2}-\d{2}:\d\d:\d\d(?::\d+)?$/.test(k)&&Number.isSafeInteger(v)&&v>=0));
    return s;
  }
  return {colors,habitIcons,allWeek,days,repeatLabels,reminders,pad,date,today,dt,add,delta,weekday,monday,ym,monthStart,shiftMonth,lastDay,fmt,relative,dayName,pct,uid,repeating,idxKey,result,savedResult,completed,stamp,daySchedule,rule,occurs,item,next,due,pending,overdue,history,toggle,detach,isHabitDay,dayHabits,checkHabit,streak,progress,makeTask,makeHabit,makeProject,timer,blank,ref,find,sample,hasDemo,clearDemo,schedule,prune,finishFocus,quickTask,suppressPast,validDate,validTime,validate};
})();
if(typeof module!=='undefined')module.exports=M;
