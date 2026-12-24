using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Linq;
using System.Diagnostics;
using System.Globalization;

[assembly: AssemblyTitle("日屿")]
[assembly: AssemblyDescription("个人任务、项目、习惯与专注计时")]
[assembly: AssemblyCompany("DayIsle")]
[assembly: AssemblyProduct("日屿 · 日常任务")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace DayIsle
{
    internal static class Program
    {
        internal static string Root;
        internal static string LoaderDir;
        internal static EventWaitHandle Wake;
        internal static readonly Encoding Utf8 = new UTF8Encoding(false, true);
        internal static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 67108864, RecursionLimit = 80 };
        internal static readonly Icon AppIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        private static readonly Dictionary<string,Assembly> Loaded = new Dictionary<string,Assembly>();
        internal static byte[] Resource(string name)
        {
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            {
                if (input == null) throw new InvalidOperationException("缺少程序资源 " + name);
                using (MemoryStream data = new MemoryStream()) { input.CopyTo(data); return data.ToArray(); }
            }
        }
        private static Assembly Resolve(object sender, ResolveEventArgs e)
        {
            string name = new AssemblyName(e.Name).Name;
            if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
            lock (Loaded)
            {
                Assembly asm;
                if (!Loaded.TryGetValue(name, out asm)) Loaded[name] = asm = Assembly.Load(Resource(name + ".dll"));
                return asm;
            }
        }
        private static void PrepareLoader()
        {
            byte[] payload = Resource("WebView2Loader.dll");
            using (var hash = SHA256.Create())
            {
                string key = BitConverter.ToString(hash.ComputeHash(payload)).Replace("-", "");
                LoaderDir = Path.Combine(Root, "Runtime", key.Substring(0,16));
                Directory.CreateDirectory(LoaderDir);
                string path = Path.Combine(LoaderDir, "WebView2Loader.dll");
                if (!File.Exists(path) || !File.ReadAllBytes(path).SequenceEqual(payload))
                    Disk.Write(path, payload, null);
            }
        }
        internal static void Log(string line)
        {
            try {
                string f = Path.Combine(Root, "diagnostics.log");
                if (File.Exists(f) && new FileInfo(f).Length > 262144) File.WriteAllText(f, "", Utf8);
                File.AppendAllText(f, DateTime.Now.ToString("s")+" "+line+"\r\n",Utf8);
            } catch {}
        }
        internal static void Failure(Exception ex)
        {
            Log(ex.ToString());
#if QA
            Environment.ExitCode=1;
            Application.Exit();
#else
            string msg = "日屿未能启动。请检查磁盘空间及本机 Microsoft Edge WebView2 运行时。\r\n\r\n" + ex.GetBaseException().Message;
            MessageBox.Show(msg, "日屿", MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
        }
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            AppDomain.CurrentDomain.AssemblyResolve += Resolve;
            string sid=WindowsIdentity.GetCurrent().User.Value;
            string id=@"Local\DayIsle.Desktop.1."+sid;
            Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DayIsle");
#if QA
            string qaRun=Environment.GetEnvironmentVariable("DAYISLE_QA_RUN")??"default";
            if (!qaRun.All(c=>char.IsLetterOrDigit(c)||c=='-')) throw new ArgumentException("Bad QA run name.");
            Root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"qa-profile",qaRun);
            id+=".Tests";
#endif
            try
            {
                Directory.CreateDirectory(Root);
                bool first;
                using (var gate = new Mutex(true,id,out first))
                using (Wake = new EventWaitHandle(false,EventResetMode.AutoReset,id+".Wake"))
                {
                    if (!first){Wake.Set();return;}
                    PrepareLoader();
                    Application.ThreadException+=delegate(object sender,ThreadExceptionEventArgs args){Failure(args.Exception);};
                    Run();
                    gate.ReleaseMutex();
                }
            }
            catch (Exception ex) { Failure(ex); }
        }
        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void Run() { Application.Run(new MainWindow()); }
    }
    internal static class Disk
    {
        internal const int MaxBytes=25165824;
        internal static string Folder {get{return Path.Combine(Program.Root,"Data");}}
        internal static string Primary {get{return Path.Combine(Folder,"data.json");}}
        internal static string Previous {get{return Path.Combine(Folder,"previous.json");}}
        internal static string History {get{return Path.Combine(Folder,"Backups");}}
        internal static string ReadText(string path)
        {
            var fi=new FileInfo(path);
            if (!fi.Exists || fi.Length<2 || fi.Length>MaxBytes)throw new IOException("数据文件无效或超过 24 MB。");
            return File.ReadAllText(path,Program.Utf8);
        }
        internal static void Write(string path,byte[] data,string previous)
        {
            string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
            try
            {
                using (var s=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                    s.Write(data,0,data.Length);s.Flush(true);
                }
                if (File.Exists(path)) File.Replace(temp,path,previous,true);
                else File.Move(temp,path);
            }
            finally { if(File.Exists(temp))File.Delete(temp); }
        }
        private static void Backup(string prefix,bool daily)
        {
            if(!File.Exists(Primary))return;
            Directory.CreateDirectory(History);
            string name=prefix+DateTime.Now.ToString(daily?"yyyy-MM-dd":"yyyy-MM-dd_HHmmss_fff",CultureInfo.InvariantCulture)+".json";
            string path=Path.Combine(History,name);
            if(!File.Exists(path))File.Copy(Primary,path,false);
            if(daily)
            {
                // Only prune the dated snapshots created here. Manual exports and pre-restore copies are kept.
                try {
                    var snapshots=Directory.GetFiles(History,"day-????-??-??.json").Where(f=>{
                        DateTime dd;string n=Path.GetFileNameWithoutExtension(f);
                        return n.Length==14 && DateTime.TryParseExact(n.Substring(4),"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out dd);
                    }).OrderByDescending(f=>f).Skip(14);
                    foreach(var f in snapshots)File.Delete(f);
                }catch(Exception e){Program.Log("Daily backup cleanup: "+e.Message);}
            }
        }
        internal static void Save(string payload,bool restore,bool repair)
        {
            byte[] bytes=Program.Utf8.GetBytes(payload);
            if(bytes.Length>MaxBytes)throw new IOException("数据超过 24 MB，请导出备份。");
            Directory.CreateDirectory(Folder);
            var obj=Program.Json.Deserialize<Dictionary<string,object>>(payload);
            if(obj==null||!obj.ContainsKey("app")||!object.Equals(obj["app"],"dayisle")||!obj.ContainsKey("tasks")||!obj.ContainsKey("schema"))throw new InvalidDataException("数据格式不正确。");
            if(repair)Backup("unreadable-",false);
            else if(restore)Backup("before-restore-",false);
            else Backup("day-",true);
            Write(Primary,bytes,repair?null:Previous);
        }
    }
    public class Notice
    {
        public string token{get;set;}
        public string kind{get;set;}
        public string key{get;set;}
        public string title{get;set;}
        public string detail{get;set;}
        public long when{get;set;}
    }
    public class ClientMessage
    {
        public string type{get;set;}
        public string payload{get;set;}
        public string message{get;set;}
        public bool tray{get;set;}
        public bool sound{get;set;}
        public bool restore{get;set;}
        public int revision{get;set;}
        public int line{get;set;}
        public Notice[] items{get;set;}
    }
}
