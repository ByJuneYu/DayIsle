using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Linq;

namespace DayIsle
{
    internal sealed partial class MainWindow
    {
        private static long Now {get{return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();}}
        private Notice pendingFocus;
        private void Pulse(object sender,EventArgs e)
        {
            if(Program.Wake.WaitOne(0))ShowApp();
            if(!ready||quitting)return;
            DateTime now=DateTime.Now;
            long ms=Now;
            bool newDay=lastDay!=now.DayOfYear;
            if(newDay||lastMinute!=now.Minute||ms-lastBeat>31000||ms<lastBeat)
            {
                lastMinute=now.Minute;lastDay=now.DayOfYear;lastBeat=ms;
                Send(new{type="tick"});
                if(newDay)return;
            }
            TryAlert(ms);
        }
        private void UpdateAgenda(Notice[] list)
        {
            agenda=list??new Notice[0];
            var now=Now;
            var tokens=new HashSet<string>(agenda.Where(a=>a.when<=now).Select(a=>a.token));
            fired.RemoveWhere(x=>!tokens.Contains(x));
            foreach(var card in popups.ToArray())
            {
                if(card.Item.kind=="focus"||card.Item.kind=="test"||tokens.Contains(card.Item.token))continue;
                popups.Remove(card);card.DismissQuietly();
            }
            PositionPopups();
        }
        private int PopupCapacity
        {
            get{return Math.Max(1,Math.Min(3,(Screen.PrimaryScreen.WorkingArea.Height-ScalePx(16))/ScalePx(200)));}
        }
        private void PositionPopups()
        {
            var area=Screen.PrimaryScreen.WorkingArea;
            int edge=area.Bottom-ScalePx(16);
            foreach(var card in popups)
            {
                edge-=card.Height;
                card.Location=new Point(area.Right-card.Width-ScalePx(16),edge);
                edge-=ScalePx(12);
            }
        }
        private void TryAlert(long ms)
        {
            if(quitting||!ready)return;
            var focus=agenda.FirstOrDefault(x=>x.kind=="focus"&&x.when<=ms&&!fired.Contains(x.token));
            if(focus!=null)
            {
                fired.Add(focus.token);
                Send(new{type="alert",item=focus,action="fired"});
                if(popups.Count<PopupCapacity)ShowNotice(focus,sound);
                else pendingFocus=focus;
                return;
            }
            if(popups.Count>=PopupCapacity)return;
            if(pendingFocus!=null){var x=pendingFocus;pendingFocus=null;ShowNotice(x,sound);return;}
            var next=agenda.FirstOrDefault(x=>x.when<=ms&&!fired.Contains(x.token));
            if(next==null)return;
            fired.Add(next.token);ShowNotice(next,sound);
        }
        private void ShowTest(bool play)
        {
            if(popups.Count>=PopupCapacity||popups.Any(x=>x.Item.kind=="test")){popup.BringToFront();return;}
            ShowNotice(new Notice{token="test",kind="test",title="桌面提醒已就绪",detail="日屿正在运行，提醒会显示在这里。",key=""},play);
        }
        private void ShowNotice(Notice item,bool play)
        {
            var card=new AlertForm(item,scale);
            popups.Add(card);
            PositionPopups();
            card.Chosen+=delegate(string action){
                popups.Remove(card);PositionPopups();
                if(action=="open")ShowApp();
                if(item.kind!="test")
                {
                    Send(new{type="alert",item=item,action=action});
                }
            };
            card.Show();
#if !QA
            if(play)System.Media.SystemSounds.Asterisk.Play();
#endif
        }
    }

    internal class AlertForm : Form
    {
        internal readonly Notice Item;
        internal event Action<string> Chosen;
        readonly float scale;
        readonly Color green=Color.FromArgb(21,129,109);
        readonly Color ink=Color.FromArgb(31,56,47);
        readonly Color muted=Color.FromArgb(92,117,107);
        string result="dismiss";
        bool quiet;
        int P(int px){return (int)Math.Round(px*scale);}
        Rectangle Box(int x,int y,int w,int h){return new Rectangle(P(x),P(y),P(w),P(h));}
        protected override bool ShowWithoutActivation{get{return true;}}
        protected override CreateParams CreateParams {
            get {var cp=base.CreateParams;cp.ClassStyle|=0x20000;return cp;}
        }
        internal AlertForm(Notice item,float factor)
        {
            Item=item;scale=factor;
            AutoScaleMode=AutoScaleMode.None;
            Text="日屿提醒";
            Icon=Program.AppIcon;
            StartPosition=FormStartPosition.Manual;
            FormBorderStyle=FormBorderStyle.None;
            ShowInTaskbar=false;
            BackColor=Color.White;
            ClientSize=new Size(P(370),P(188));
            var rect=Screen.PrimaryScreen.WorkingArea;
            Location=new Point(rect.Right-Width-P(16),rect.Bottom-Height-P(16));
            DoubleBuffered=true;
            KeyPreview=true;
#if QA
            Opacity=0;
#else
            TopMost=true;
#endif
            using(GraphicsPath path=Rounded(ClientRectangle,P(16)))Region=new Region(path);
            AddLabel("日屿",Box(49,11,160,26),14,true,green);
            var close=AddButton("×","dismiss",Box(321,8,34,30),false);
            close.AccessibleName="关闭提醒";
            close.Font=new Font("Segoe UI",P(20),FontStyle.Regular,GraphicsUnit.Pixel);
            var title=AddLabel(item.title,Box(18,44,334,52),17,true,ink);
            var detail=AddLabel(item.detail,Box(18,97,334,24),13,false,muted);
            if(item.kind!="test"){
                title.Cursor=detail.Cursor=Cursors.Hand;
                title.Click+=delegate{Act("open");};
                detail.Click+=delegate{Act("open");};
            }
            if(item.kind=="focus"||item.kind=="test")
            {
                if(item.kind=="focus")AddButton("查看专注","open",Box(148,135,97,36),false);
                AddButton("知道了","dismiss",Box(255,135,97,36),true);
            }
            else
            {
                AddButton("查看","open",Box(18,135,77,36),false);
                AddButton("10 分钟后提醒","snooze",Box(105,135,133,36),false);
                AddButton(item.kind=="habit"?"打卡":"完成任务","done",Box(248,135,104,36),true);
            }
            KeyDown+=delegate(object sender,KeyEventArgs args){if(args.KeyCode==Keys.Escape)Act("dismiss");};
            FormClosed+=delegate{
                if(!quiet&&Chosen!=null)Chosen(result);
            };
        }
        internal void Act(string value){result=value;Close();}
        internal void DismissQuietly(){quiet=true;Close();}
        private Label AddLabel(string txt,Rectangle rect,int size,bool bold,Color fg)
        {
            var lab=new Label{UseMnemonic=false,AutoSize=false,AutoEllipsis=true,Bounds=rect,Text=txt,ForeColor=fg,
                TextAlign=ContentAlignment.MiddleLeft,Font=new Font("Microsoft YaHei UI",P(size),bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel)};
            Controls.Add(lab);return lab;
        }
        private Button AddButton(string text,string action,Rectangle rect,bool primary)
        {
            var b=new Button {Bounds=rect,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand,Text=text,UseVisualStyleBackColor=false,
                Font=new Font("Microsoft YaHei UI",P(13),FontStyle.Regular,GraphicsUnit.Pixel),
                ForeColor=primary?Color.White:ink,BackColor=primary?green:Color.FromArgb(239,246,242),TabStop=true,Name=action};
            b.FlatAppearance.BorderSize=0;
            b.FlatAppearance.MouseOverBackColor=primary?Color.FromArgb(16,111,92):Color.FromArgb(222,238,230);
            using(var path=Rounded(b.ClientRectangle,P(8)))b.Region=new Region(path);
            b.Click+=delegate{Act(action);};Controls.Add(b);return b;
        }
        private static GraphicsPath Rounded(Rectangle r,int radius)
        {
            int d=radius*2;var p=new GraphicsPath();
            p.AddArc(r.X,r.Y,d,d,180,90);
            p.AddArc(r.Right-d,r.Y,d,d,270,90);
            p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);
            p.AddArc(r.X,r.Bottom-d,d,d,90,90);p.CloseFigure();return p;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
            using(var edge=new Pen(Color.FromArgb(196,218,207),P(2)))
            using(var path=Rounded(new Rectangle(0,0,Width-1,Height-1),P(16)))e.Graphics.DrawPath(edge,path);
            e.Graphics.DrawIcon(Icon,Box(18,13,23,23));
        }
    }
}
