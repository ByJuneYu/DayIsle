'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const M=require('../src/model.js');
const sample='2026-12-23';
test('Sample and blank states are valid. Demo cannot ring.',()=>{
  const s=M.sample(sample);M.validate(s);M.validate(M.blank());
  a.equal(M.due(s,sample).length,6);
  a.equal(M.history(s).length,4);
  a.equal(M.schedule(s,new Date(sample+'T07:15:00')).length,0);
  M.clearDemo(s);a.deepEqual(s,M.blank());
});
test('Clear samples keeps custom items and referenced projects',()=>{
  const s=M.sample(sample);
  const t=M.makeTask('开会',sample,s.projects[0].id);
  s.tasks.push(t);s.habits.push(M.makeHabit('冥想'));
  M.clearDemo(s);M.validate(s);
  a.equal(s.tasks.length,1);a.equal(s.habits.length,1);a.equal(s.projects.length,1);a.equal(M.hasDemo(s),false);
});
test('Date arithmetic, leap years and weekdays',()=>{
  a.equal(M.add('2024-02-28',1),'2024-02-29');a.equal(M.add('2026-01-01',-1),'2025-12-31');
  a.equal(M.dayName(sample),'星期三');a.equal(M.monday('2027-01-01'),'2026-12-28');
  a.equal(M.delta('2025-03-11','2025-03-08'),3);
  a.equal(M.validDate('2025-02-29'),false);a.equal(M.validDate('2030-01-32'),false);
});
test('Monthly 31st uses short month end and rolls back in March',()=>{
 const t=M.makeTask('账单','2024-01-31');t.repeat='monthly';
 for(const [d,expected] of [['2023-01-01','2024-01-31'],['2024-02-02','2024-02-29'],['2024-03-01','2024-03-31'],['2024-04-12','2024-04-30'],['2025-02-01','2025-02-28']]){
   a.equal(M.next(t,d).d,expected);a.equal(M.occurs(t,expected),true);
 }
 t.until='2024-03-15';a.equal(M.next(t,'2024-03-01'),null);
});
test('Yearly leap day uses Feb 28 or 29, never March 1',()=>{
 const t=M.makeTask('纪念日','2024-02-29');t.repeat='yearly';
 a.equal(M.next(t,'2024-03-01').d,'2025-02-28');a.equal(M.occurs(t,'2026-03-01'),false);
 a.equal(M.next(t,'2027-10-23').d,'2028-02-29');
});
test('Weekday, weekend and custom rules',()=>{
 const t=M.makeTask('计划',sample);
 t.repeat='weekend';a.equal(M.next(t,sample).d,'2026-12-26');
 t.repeat='work';a.equal(M.next(t,'2026-12-26').d,'2026-12-28');
 t.repeat='custom';t.week=[2,4];a.equal(M.next(t,sample).d,'2026-12-24');
 t.until='2026-12-28';a.equal(M.next(t,'2026-12-25'),null);
 t.repeat='weekly';a.equal(M.next(t,sample).d,sample);
});
test('All recurring plans match a day-by-day calendar, including completed and skipped dates',()=>{
  for(const repeat of Object.keys(M.repeatLabels).filter(k=>k!=='none')) {
    const t=M.makeTask('重复','2023-12-31');t.repeat=repeat;t.week=[1,3,7];t.until='2029-01-01';
    const start='2023-12-25',active=[];
    for(let i=0;i<1850;i++) {
      const d=M.add(start,i);
      if(!M.occurs(t,d))continue;
      if(i%7===2||i%11===1)M.toggle(t,d,true);
      else if(i%13===6)M.savedResult(t,d).skip=true;
      else active.push(d);
    }
    for(let i=0;i<1800;i+=7){
      const d=M.add(start,i);a.equal(M.next(t,d)?.d,active.find(x=>x>=d),repeat+' at '+d);
    }
  }
});
test('Repeat task status and steps are isolated day to day',()=>{
 const s=M.blank(), t=M.makeTask('重复',sample);t.repeat='daily';s.tasks.push(t);
 t.steps=[{id:M.uid(),text:'1'},{id:M.uid(),text:'2'}];M.toggle(t,sample,true,sample+'T09:00:00');
 const tomorrow=M.add(sample,1);a.equal(M.completed(t,tomorrow),false);a.equal(M.result(t,tomorrow).checks.length,0);
 a.equal(M.next(t,sample).d,tomorrow);a.equal(M.history(s).length,1);
 a.deepEqual(M.progress(s,'',sample),{done:1,total:1,late:0,percent:100});
 a.equal(M.progress(s,'',tomorrow).done,0);
 const copy=M.detach(s,t,tomorrow,'2026-12-28');a.equal(M.occurs(t,tomorrow),false);
 a.equal(M.occurs(copy,'2026-12-28'),true);a.equal(M.occurs(t,'2026-12-25'),true);M.validate(s);
});
test('Pending list shows one upcoming occurrence and carries overdue one-off only',()=>{
 const s=M.blank();s.tasks=[M.makeTask('1','2026-12-01'),M.makeTask('2','2026-12-01'),M.makeTask('3','')];s.tasks[1].repeat='daily';
 a.equal(M.pending(s,sample).length,3);a.equal(M.overdue(s,sample).length,1);a.equal(M.due(s,sample).length,1);
 M.toggle(s.tasks[0],'2026-12-01',true);a.equal(M.overdue(s,sample).length,0);a.equal(M.pending(s,sample).length,2);
});
test('Habit chain skips unscheduled dates and allows an unfinished today',()=>{
 const h=M.makeHabit('习惯','BookOpen',3,'2026-12-17');h.week=[1,2,3,4,5];
 h.log=['2026-12-18','2026-12-21','2026-12-22'];a.equal(M.streak(h,sample),3);
 M.checkHabit(h,sample);a.equal(M.streak(h,sample),4);
 M.checkHabit(h,'2026-12-22');a.equal(M.streak(h,sample),1);
 M.checkHabit(h,sample);a.equal(M.streak(h,sample),0);
});
test('Reminder crossing midnight fires on previous day, snooze persists and completion cancels',()=>{
 const s=M.blank(),t=M.makeTask('行程','2026-12-24');t.time='00:05';t.reminder=15;s.tasks.push(t);
 const now=new Date('2026-12-23T22:00:00');
 const notice=M.schedule(s,now)[0];a.equal(notice.when,+new Date('2026-12-23T23:50:00'));
 s.alerts[notice.token]=+new Date('2026-12-24T00:01:00');M.validate(s);
 a.equal(M.schedule(s,now)[0].when,s.alerts[notice.token]);
 M.toggle(t,t.date);a.equal(M.schedule(s,now).length,0);M.toggle(t,t.date);
 s.alerts[notice.token]=0;a.equal(M.schedule(s,now).length,0);
});
test('Task and habit alarms remain independent and have future coverage',()=>{
 const s=M.blank(),t=M.makeTask('每日',sample);
 t.repeat='daily';t.time='09:45';t.reminder=0;s.tasks.push(t);
 const h=M.makeHabit('提醒','Leaf',0,sample);h.time=t.time;s.habits=[h];
 const now=new Date(sample+'T09:44:00'),sched=M.schedule(s,now);
 a.equal(sched.filter(x=>x.when===+new Date(sample+'T09:45:00')).length,2);
 M.checkHabit(h,sample);a.equal(M.schedule(s,now).filter(x=>x.key.endsWith(sample)).length,1);
 M.toggle(t,sample);a.equal(M.schedule(s,now).filter(x=>x.key.endsWith(sample)).length,0);
 a.equal(M.schedule(s,now).filter(x=>x.key.endsWith(M.add(sample,1))).length,2);
});
test('Focus completion logs once, breaks are excluded',()=>{
 const s=M.blank();const until=Date.now()+60000;s.timer={...M.timer(60),until};
 a.equal(M.finishFocus(s,until-1),false);a.equal(M.finishFocus(s,until),true);a.equal(M.finishFocus(s,until+1),false);a.equal(s.sessions.length,1);
 s.timer={...M.timer(300,'',true),until};M.finishFocus(s,until+1);a.equal(s.sessions.length,1);M.validate(s);
});
test('Import rejects invalid dates, ids, untrusted color or icon strings and inconsistent references',()=>{
 for(const bad of [s=>s.tasks[0].id='bad"><script>',s=>s.tasks[1].date='2026-02-31',s=>s.tasks[0].project='unknown',s=>s.habits[0].icon='<script>',s=>s.projects[0].color=-1,s=>s.tasks[0].repeat='constructor',s=>s.tasks[0].week=[],s=>s.habits[1].time='25:99',s=>s.timer.target='undefined"',s=>s.schema=3,s=>s.tasks.push({...s.tasks[0]})]) {
  const s=M.sample(sample);bad(s);a.throws(()=>M.validate(s));
 }
});

test('Quick capture understands dates, weekly plans and exact project names, without enabling reminders',()=>{
 const s=M.sample(sample);
 for(const [text,title,day,time,repeat] of [
   ['明天 9:30 开组会 #工作计划','开组会','2026-12-24','09:30','none'],
   ['下周一下午3点半 交材料','交材料','2026-12-28','15:30','none'],
   ['每天 20：15 背单词','背单词',sample,'20:15','daily'],
   ['工作日 8点20分 晨读','晨读',sample,'08:20','work'],
   ['每周日 早上9点 整理房间','整理房间','2026-12-27','09:00','weekly'],
   ['2027-01-01 12:00 新年聚餐','新年聚餐','2027-01-01','12:00','none'],
   ['今晚写作','今晚写作',sample,'','none'],
   ['10:45 复盘','复盘',sample,'10:45','none'],
   ['明天要做的事','明天要做的事',sample,'','none'],
   ['明天 25:00 开会','明天 25:00 开会',sample,'','none'],
   ['2026-02-30 吃饭','2026-02-30 吃饭',sample,'','none'],
   ['明天 9:30','明天 9:30',sample,'','none']
 ]) {
   const t=M.quickTask(text,s,sample);
   a.deepEqual([t.title,t.date,t.time,t.repeat,t.reminder],[title,day,time,repeat,-1],text);
   if(text.includes('#'))a.equal(t.project,s.projects[0].id);
 }
 const q='明天 9:30 开组会 #工作计划';a.equal(M.quickTask(q,s,sample,'',true).title,q);
});
test('Missed reminder at creation is ignored, next planned alert stays active',()=>{
 const s=M.blank(),h=M.makeHabit('早起','Sun',1,sample);h.time='07:30';s.habits.push(h);
 const now=new Date(sample+'T10:30:00');
 a.equal(M.suppressPast(s,h.id,now),true);
 a.equal(M.schedule(s,now)[0].when,+new Date('2026-12-24T07:30:00'));M.validate(s);
});
test('An overnight snooze remains valid on the next day and expires when done',()=>{
 const s=M.blank(),h=M.makeHabit('睡觉','Moon',0,sample);h.time='23:58';s.habits.push(h);
 const a1=M.schedule(s,new Date(sample+'T23:55:00'))[0];
 s.alerts[a1.token]=+new Date('2026-12-24T00:08:00');const now=new Date('2026-12-24T00:07:00');
 a.equal(M.schedule(s,now)[0].when,s.alerts[a1.token]);M.checkHabit(h,sample);
 a.equal(M.schedule(s,now)[0].when,+new Date('2026-12-24T23:58:00'));
});
