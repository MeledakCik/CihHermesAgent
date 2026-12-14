using System;
using System.Windows.Forms;
using System.Drawing;
using System.Text;

static class CikPractice {
    [STAThread]
    static void Main(){
        var output=new System.IO.StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        Application.EnableVisualStyles();
        var form=new Form {Text="CikHarmes · Latihan Windows", ClientSize=new Size(470,215),
            StartPosition=FormStartPosition.CenterScreen, Font=new Font("Segoe UI",11),
            BackColor=Color.FromArgb(26,30,37), ForeColor=Color.Gainsboro, MaximizeBox=false};
        var title=new Label {Text="Latihan Windows",Left=25,Top=21,AutoSize=true,Font=new Font("Segoe UI",14,FontStyle.Bold)};
        var hint=new Label {Text="Ketik di kolom Catatan, lalu pilih Periksa.",Left=25,Top=59,AutoSize=true};
        var field=new TextBox {Name="note",AccessibleName="Catatan",Left=26,Top=94,Width=414};
        var button=new Button {Text="Periksa",Left=25,Top=141,Height=38,Width=142,FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(50,67,90)};
        button.Click+=(s,e)=>{
            bool ok=field.Text=="Latihan CikHarmes 20";
            button.Text=ok?"Lulus":"Periksa lagi";
            output.WriteLine(ok?"pass":"failed");
        };
        form.Controls.AddRange(new Control[]{title,hint,field,button});
        form.Shown+=(s,e)=>output.WriteLine("ready");
        var timer=new Timer{Interval=120000};
        timer.Tick+=(s,e)=>form.Close();
        timer.Start();
        Application.Run(form);
    }
}
