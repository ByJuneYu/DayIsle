using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Drawing;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace DayIsle
{
    internal sealed partial class MainWindow : Form
    {
        const string UiOrigin="https://dayisle.invalid/";
        private WebView2 web;
        private CoreWebView2 core;
        private CoreWebView2Environment env;
        private NotifyIcon tray;
        private ContextMenuStrip trayMenu;
        private Timer heartbeat;
        private readonly List<AlertForm> popups=new List<AlertForm>();
        private AlertForm popup {get{return popups.FirstOrDefault();}}
        private bool closeToTray=true,sound=true,quitting=false,ready=false,repair=false;
#if !QA
        private bool notified=false;
#endif
        private int readStep=0, lastMinute=-1, lastDay=-1, retry=0;
        private long lastBeat=0;
        private byte[] page;
        private Notice[] agenda=new Notice[0];
        private HashSet<string> fired=new HashSet<string>();
        private FormWindowState priorState=FormWindowState.Normal;
        private readonly float scale;
        internal MainWindow()
        {
            AutoScaleMode=AutoScaleMode.None;
            using(var g=Graphics.FromHwnd(IntPtr.Zero))scale=Math.Max(1f,g.DpiX/96f);
            Text="日屿 · 日常任务";
            Icon=Program.AppIcon;
            BackColor=Color.FromArgb(246,248,247);
            StartPosition=FormStartPosition.CenterScreen;
            Rectangle area=Screen.PrimaryScreen.WorkingArea;
            MinimumSize=new Size(Math.Min(ScalePx(829),area.Width),Math.Min(ScalePx(590),area.Height));
            ClientSize=new Size(Math.Min(ScalePx(1340),area.Width-ScalePx(42)),Math.Min(ScalePx(852),area.Height-ScalePx(86)));
#if QA
            ShowInTaskbar=false;Opacity=0;
#endif
            Shown+=async delegate{
                try{await StartApp();}
                catch(Exception e){quitting=true;Program.Failure(e);Close();}
            };
            FormClosing+=BeforeClose;
            FormClosed+=delegate{
                if(heartbeat!=null){heartbeat.Stop();heartbeat.Dispose();}
                foreach(var notice in popups.ToArray())notice.DismissQuietly();
                popups.Clear();
                if(tray!=null){tray.Visible=false;tray.Dispose();}
                if(trayMenu!=null)trayMenu.Dispose();
                if(web!=null)web.Dispose();
            };
        }
        private int ScalePx(int n){return (int)Math.Round(n*scale);}
        private async Task StartApp()
        {
            Directory.CreateDirectory(Disk.Folder);
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderDir);
            page=Program.Resource("ui.html");
            var cache=Path.Combine(Program.Root,"WebView");
            Directory.CreateDirectory(cache);
            var options=new CoreWebView2EnvironmentOptions();
            options.Language="zh-CN";
            env=await CoreWebView2Environment.CreateAsync(null,cache,options);
            await InitializeWeb();
            CreateTray();
            heartbeat=new Timer{Interval=500};
            heartbeat.Tick+=Pulse;
            heartbeat.Start();
        }
        private async Task InitializeWeb()
        {
            web=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor,AllowExternalDrop=false};
            Controls.Add(web);
            await web.EnsureCoreWebView2Async(env);
            core=web.CoreWebView2;
#if QA
            Program.Log("WebView2 ready " + env.BrowserVersionString);
#endif
            var cfg=core.Settings;
            cfg.IsStatusBarEnabled=false;cfg.AreDevToolsEnabled=false;
            cfg.AreDefaultContextMenusEnabled=false;cfg.IsZoomControlEnabled=false;
            cfg.IsPinchZoomEnabled=false;cfg.IsSwipeNavigationEnabled=false;
            cfg.IsGeneralAutofillEnabled=false;cfg.IsPasswordAutosaveEnabled=false;
            cfg.AreHostObjectsAllowed=false;cfg.IsWebMessageEnabled=true;
            cfg.AreBrowserAcceleratorKeysEnabled=false;
            core.NewWindowRequested+=delegate(object s,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;};
            core.PermissionRequested+=delegate(object s,CoreWebView2PermissionRequestedEventArgs e){e.State=CoreWebView2PermissionState.Deny;};
            core.DownloadStarting+=delegate(object s,CoreWebView2DownloadStartingEventArgs e){e.Cancel=true;};
            core.NavigationStarting+=delegate(object s,CoreWebView2NavigationStartingEventArgs e){
                if(e.Uri!=UiOrigin)e.Cancel=true;
            };
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=delegate(object s,CoreWebView2WebResourceRequestedEventArgs e) {
                if(e.Request.Uri==UiOrigin)
                    e.Response=env.CreateWebResourceResponse(new MemoryStream(page,false),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n");
                else e.Response=env.CreateWebResourceResponse(null,404,"Not Found","");
            };
            core.WebMessageReceived+=Receive;
            core.ProcessFailed+=OnProcessFailed;
#if QA
            core.NavigationCompleted+=delegate(object sender, CoreWebView2NavigationCompletedEventArgs args){Program.Log("Navigation " + args.IsSuccess + " " + args.WebErrorStatus);};
#endif
            core.Navigate(UiOrigin);
            web.Focus();
        }
        private void OnProcessFailed(object s,CoreWebView2ProcessFailedEventArgs e)
        {
            if(quitting||IsDisposed)return;
            Program.Log("WebView2: "+e.ProcessFailedKind);
            if(e.ProcessFailedKind!=CoreWebView2ProcessFailedKind.RenderProcessExited&&e.ProcessFailedKind!=CoreWebView2ProcessFailedKind.BrowserProcessExited)return;
            ready=false;
            if(retry++>=2){quitting=true;Program.Failure(new Exception("应用显示组件已停止，请重新打开日屿。"));Close();return;}
            BeginInvoke((Action)(async delegate {
                try {
                    var old=web;Controls.Remove(old);old.Dispose();
                    readStep=0;repair=false;
                    await InitializeWeb();
                }catch(Exception ex){Program.Failure(ex);quitting=true;Close();}
            }));
        }
        private void CreateTray()
        {
            trayMenu=new ContextMenuStrip();
            trayMenu.Font=new Font("Microsoft YaHei UI",9.5f,FontStyle.Regular);
            trayMenu.Items.Add("打开日屿",null,delegate{ShowApp();});
            trayMenu.Items.Add("新建任务",null,delegate{ShowApp();Send(new{type="quick"});});
            trayMenu.Items.Add("专注计时",null,delegate{ShowApp();Send(new{type="page",page="focus"});});
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add("退出日屿",null,delegate{Quit();});
            tray=new NotifyIcon{Text="日屿 · 日常任务",Icon=Icon,ContextMenuStrip=trayMenu};
            tray.MouseClick+=delegate(object s,MouseEventArgs e){if(e.Button==MouseButtons.Left)ShowApp();};
            tray.BalloonTipClicked+=delegate{ShowApp();};
#if !QA
            tray.Visible=true;
#endif
        }
        private void ShowApp()
        {
            if(quitting)return;
            if(!Visible)Show();
            if(WindowState==FormWindowState.Minimized)WindowState=priorState;
#if !QA
            Activate();BringToFront();
#endif
            if(web!=null)web.Focus();
        }
        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if(WindowState!=FormWindowState.Minimized)priorState=WindowState;
        }
        private void BeforeClose(object s,FormClosingEventArgs e)
        {
            if(!quitting&&closeToTray&&e.CloseReason==CloseReason.UserClosing&&ready&&tray!=null)
            {
                e.Cancel=true;Hide();
#if !QA
                if(!notified){notified=true;tray.ShowBalloonTip(2600,"日屿正在后台运行","到点会弹出提醒。单击图标打开，右键菜单可退出。",ToolTipIcon.Info);}
#endif
            }
            else quitting=true;
        }
        private void Quit(){quitting=true;Close();}
        private void Send(object payload)
        {
            if(core==null||quitting||IsDisposed||web==null||web.IsDisposed)return;
            try {core.PostWebMessageAsJson(Program.Json.Serialize(payload));}
            catch(Exception e){Program.Log("Send: "+e.Message);}
        }
        private void LoadSavedData()
        {
            bool exists=File.Exists(Disk.Primary);
            if(readStep==0&&!exists&&!File.Exists(Disk.Previous))
            {
                Send(new{type="init",payload=(string)null});return;
            }
            if(readStep==0&&exists)
            {
                try {Send(new{type="init",payload=Disk.ReadText(Disk.Primary)});return;}
                catch(Exception e){Program.Log("Primary: "+e.Message);readStep=1;}
            }
            if(readStep<=1&&File.Exists(Disk.Previous))
            {
                try {
                    readStep=1;repair=true;
                    Send(new{type="init",payload=Disk.ReadText(Disk.Previous),warning="上次的数据文件无法读取，已打开前一次保存的版本。请核对并导出备份。"});return;
                }catch(Exception e){Program.Log("Previous: "+e.Message);}
            }
            repair=true;readStep=2;Send(new{type="recovery"});
        }
        private void Receive(object source,CoreWebView2WebMessageReceivedEventArgs e)
        {
            if(e.Source!=UiOrigin||quitting)return;
            try
            {
                var m=Program.Json.Deserialize<ClientMessage>(e.WebMessageAsJson);
                if(m==null)return;
                switch(m.type)
                {
                    case "ready":readStep=0;LoadSavedData();break;
                    case "invalid":readStep++;LoadSavedData();break;
                    case "loaded":
                        ready=true;
#if QA
                        StartQA();
#endif
                        break;
                    case "save":
                        Disk.Save(m.payload,m.restore,repair);
                        repair=false;ready=true;
                        Send(new{type="saved",revision=m.revision});break;
                    case "schedule":
                        closeToTray=m.tray;sound=m.sound;UpdateAgenda(m.items);break;
                    case "test":
                        BeginInvoke((Action)delegate{ShowTest(m.sound);});break;
                    case "exit":BeginInvoke((Action)Quit);break;
                    case "export":
                        BeginInvoke((Action)delegate{Export(m.payload);});break;
                    case "import":BeginInvoke((Action)Import);break;
                    case "folder":
                        Clipboard.SetText(Disk.Folder);
                        Send(new{type="toast",message="已复制数据目录路径，可粘贴到资源管理器。"});break;
                    case "error":Program.Log("UI "+m.line+": "+m.message);break;
                }
            }
            catch(Exception ex)
            {
                Program.Log("Desktop action: "+ex.ToString());
                Send(new{type="error",message="操作未完成，请先导出备份。"+ex.Message});
            }
        }
        private void Export(string payload)
        {
            try
            {
                using (var picker=new SaveFileDialog{Title="导出日屿备份",Filter="日屿备份 (*.json)|*.json",AddExtension=true,DefaultExt="json",FileName="日屿备份-"+DateTime.Now.ToString("yyyy-MM-dd")+".json",OverwritePrompt=true,RestoreDirectory=true})
                {
                    if(picker.ShowDialog(this)!=DialogResult.OK)return;
                    if(Path.GetFullPath(picker.FileName).Equals(Disk.Primary,StringComparison.OrdinalIgnoreCase)||Path.GetFullPath(picker.FileName).Equals(Disk.Previous,StringComparison.OrdinalIgnoreCase))throw new IOException("请另选文件保存备份。");
                    Disk.Write(picker.FileName,Program.Utf8.GetBytes(payload),null);
                    Send(new{type="exported"});
                }
            }catch(Exception e){MessageBox.Show(this,"导出失败。\r\n"+e.Message,"日屿",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
        }
        private void Import()
        {
            try
            {
                using (var picker=new OpenFileDialog{Title="选择日屿备份",Filter="日屿备份 (*.json)|*.json",CheckFileExists=true,RestoreDirectory=true})
                {
                    if(picker.ShowDialog(this)!=DialogResult.OK)return;
                    var payload=Disk.ReadText(picker.FileName);
                    Send(new{type="import",payload=payload});
                }
            }catch(Exception e){MessageBox.Show(this,"未能打开备份。\r\n"+e.Message,"日屿",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
        }
    }
}
