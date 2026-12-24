#if QA
using System;
using System.IO;
using System.Threading.Tasks;
using System.Linq;
using System.Windows.Forms;
using System.Drawing;
using Microsoft.Web.WebView2.Core;
namespace DayIsle
{
    internal sealed partial class MainWindow
    {
        bool qaStarted;
        private void Pass(string msg,bool ok)
        {
            if(!ok)throw new Exception("FAIL "+msg);
            Program.Log("PASS "+msg);
        }
        private async Task<string> Eval(string s)
        {
            var json=await core.ExecuteScriptAsync("(()=>{try{"+s+"}catch(e){return 'ERR '+e.message+' '+e.stack}})()");
            if(json.Contains("ERR "))throw new Exception(json);
            return json;
        }
        private async Task WaitUntil(Func<bool> test,string msg,int timeout=6000)
        {
            for(int i=0;i<timeout/100;i++){
                if(test()){Program.Log("PASS "+msg);return;}
                await Task.Delay(100);
            }
            throw new Exception("Timeout "+msg);
        }
        private async Task CaptureApp(string file)
        {
            await Task.Delay(450);
            using(FileStream stream=File.Create(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,file+".png")))
                await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
        }
        private async void StartQA()
        {
            if(qaStarted)return;qaStarted=true;
            try
            {
                await Task.Delay(350);
                var mode=Environment.GetEnvironmentVariable("DAYISLE_QA_MODE")??"primary";
                Program.Log("Running "+mode);
                Program.Log("Display "+scale+" "+await Eval("return [innerWidth,innerHeight,devicePixelRatio,document.querySelector('#main').scrollHeight]"));
                Pass("Embedded page loads inside WebView2",await Eval("return !!document.querySelector('.hero')&&native")== "true");
                Pass("Atomic data file written",File.Exists(Disk.Primary));
                if(mode=="restart")
                {
                    Pass("Real restart persisted completed task", await Eval("return db.tasks.some(t=>t.title==='整理本周学习计划'&&M.completed(t,day))")=="true");
                    Pass("Real restart persisted habit",await Eval("return db.habits.some(h=>h.title==='桌面习惯验收'&&h.log.includes(day))")=="true");
                    Pass("Real restart, no duplicate reminders",agenda.Length==0);
                    Pass("Real restart restored focus record",await Eval("return db.sessions.length===1")=="true");
                    await Eval("db.prefs.tray=false;commit();");
                    await WaitUntil(()=>!closeToTray,"Tray preference disabled");
                    Program.Log("ALL TESTS PASSED");Close();return;
                }
                if(mode=="repair")
                {
                    Pass("Recovered previous version",repair&&await Eval("return !$('#error').hidden")=="true");
                    await Eval("db.prefs.nick='已恢复';commit();");
                    await WaitUntil(()=>File.ReadAllText(Disk.Primary).Contains("已恢复"),"Save after recovery");
                    Pass("Invalid primary retained",Directory.GetFiles(Disk.History,"unreadable-*.json").Length>0);
                    Program.Log("ALL TESTS PASSED");Quit();return;
                }
                await CaptureApp("native");
                await Eval("document.querySelector('[data-a=help]').click();helpSection(1);");
                Pass("Embedded manual is reachable",await Eval("return modal.open&&$('.reading').textContent.includes('明天 9:30 开组会')&&!!document.getElementById('i-X')")=="true");
                await Eval("closeDialog();");
                await Eval("go('calendar');");
                await CaptureApp("native-calendar");
                await Eval("go('habit');");
                await CaptureApp("native-habits");
                await Eval("go('day');$('#quick-input').value='明天 9:30 开组会 #工作计划';previewQuick();handle('expand-quick');$('#reminder').value='10';taskFields();");
                await CaptureApp("native-editor");
                await Eval("closeDialog();$('#quick-input').value='';previewQuick();");
                await Eval("$('#quick-input').value='本机保存测试 #中文 🌿';$('#quick').requestSubmit();");
                await WaitUntil(()=>File.ReadAllText(Disk.Primary).Contains("本机保存测试"),"UI to native save including Chinese");
                Pass("Previous version retained",File.Exists(Disk.Previous)&&!File.ReadAllText(Disk.Previous).Contains("本机保存测试"));
                Pass("Daily snapshot created",Directory.GetFiles(Disk.History,"day-*.json").Length==1);
                Send(new{type="quick"});
                await Task.Delay(280);
                Pass("Tray quick entry",await Eval("return !!$('#task-form')&&modal.open")=="true");
                await Eval("closeDialog();settingsEditor();$('[data-a=\"test-alert\"]').click();");
                await WaitUntil(()=>popup!=null&&popup.Item.kind=="test","Native test notification");
                popup.Act("dismiss");
                await Eval("closeDialog();");
                Send(new{type="import",payload=await GetCleanBackup()});
                await Task.Delay(380);
                await Eval("$('#modal [data-a=\"confirm\"]').click()");
                await WaitUntil(()=>Directory.GetFiles(Disk.History,"before-restore-*.json").Length>=1,"Backup before restore");
                Pass("Restore from JSON completed",await Eval("return !db.tasks.length&&db.prefs.nick==='小屿'")=="true");
                Pass("Tray enabled",closeToTray&&tray!=null);
                Close();await Task.Delay(120);
                Pass("Close hides app and keeps tray loop active",!Visible&&!quitting&&heartbeat.Enabled);
                await Eval("for(let i=0;i<4;i++){const t=M.makeTask('同一时刻任务 '+i);t.time=M.stamp().slice(11,16);t.reminder=0;db.tasks.push(t);}commit();");
                await WaitUntil(()=>popups.Count==PopupCapacity,"Simultaneous reminders stacked");
                Pass("Reminder cards do not overlap",popups.All(x=>popups.All(y=>x==y||!x.Bounds.IntersectsWith(y.Bounds))));
                for(int i=0;i<4;i++){
                    await WaitUntil(()=>popups.Count>0,"Next reminder in queue");
                    popup.Act("dismiss");await Task.Delay(150);
                }
                await WaitUntil(()=>agenda.Length==0&&popups.Count==0,"Dismissed reminders leave the queue");
                await Eval("db.tasks=[];commit();");
                await Eval("const t=M.makeTask('整理本周学习计划');t.time=M.stamp().slice(11,16);t.reminder=0;db.tasks.push(t);commit();");
                await WaitUntil(()=>popup!=null&&popup.Item.kind=="task","Background desktop task reminder");
                using(var b=new Bitmap(popup.Width,popup.Height))
                {
                    popup.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));
                    b.Save(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"alert.png"),System.Drawing.Imaging.ImageFormat.Png);
                }
                string token=popup.Item.token;
                ((Button)popup.Controls["snooze"]).PerformClick();
                await WaitUntil(()=>popup==null&&agenda.Any(a=>a.token==token&&a.when>Now+580000),"Snooze by ten minutes");
                await Task.Delay(400);
                Pass("Snooze persisted to disk",File.ReadAllText(Disk.Primary).Contains(token));
                await Eval("db.alerts["+Program.Json.Serialize(token)+"]=Date.now()+900;commit();");
                await WaitUntil(()=>popup!=null&&popup.Item.token==token,"Snoozed task returns when due");
                ((Button)popup.Controls["done"]).PerformClick();
                await WaitUntil(()=>agenda.All(a=>a.token!=token),"Complete from notification cancels alarm");
                Pass("Completed while hidden",await Eval("return M.completed(db.tasks[0],day)")=="true");
                await Eval("const h=M.makeHabit('桌面习惯验收');h.time=M.stamp().slice(11,16);db.habits.push(h);commit();");
                await WaitUntil(()=>popup!=null&&popup.Item.kind=="habit","Habit reminder in tray");
                ((Button)popup.Controls["done"]).PerformClick();await Task.Delay(300);
                Pass("Check in via native action",await Eval("return db.habits[0].log.includes(day)")=="true");
                await Eval("db.timer=M.timer(60);db.timer.until=Date.now()+1200;commit();");
                await WaitUntil(()=>popup!=null&&popup.Item.kind=="focus","Focus notification in tray");
                popup.Act("open");await Task.Delay(500);
                Pass("Tray restores app with focus record",Visible&&await Eval("return ui.page==='focus'&&db.sessions.length===1&&db.timer.until===0")=="true");
                Pass("No duplicate due alarms",popup==null&&agenda.All(a=>a.when>Now));
                Pass("Task and habit record written",File.ReadAllText(Disk.Primary).Contains("桌面习惯验收")&&File.ReadAllText(Disk.Primary).Contains("整理本周学习计划"));
                await Eval("db.habits[0].time='';commit();");
                await WaitUntil(()=>agenda.Length==0,"Clear future habit reminders");
                Program.Log("ALL TESTS PASSED");
            }
            catch(Exception e)
            {
                Environment.ExitCode=1;Program.Log(e.ToString());
            }
            finally {if(!quitting&&!IsDisposed)Quit();}
        }
        async Task<string> GetCleanBackup()
        {
            string s=await Eval("const s=M.blank();s.prefs.nick='小屿';return JSON.stringify(s);");
            return Program.Json.Deserialize<string>(s);
        }
    }
}
#endif
