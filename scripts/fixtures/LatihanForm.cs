using System;using System.Drawing;using System.Text;using System.Windows.Forms;
// A harder practice window. Every change is written to stdout, so a claim of success can be compared with the truth.
static class LatihanForm {
    [STAThread] static void Main(){
        var o=new System.IO.StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        Action<string,string> say=(k,v)=>o.WriteLine(k+"="+v);
        var f=new Form{Text="Data Warga - Latihan Form",ClientSize=new Size(620,470),StartPosition=FormStartPosition.CenterScreen,Font=new Font("Segoe UI",10)};
        int y=15;
        Func<string,string,TextBox> field=(name,text)=>{var l=new Label{Text=name,Left=20,Top=y+3,Width=150};var t=new TextBox{AccessibleName=name,Text=text,Left=180,Top=y,Width=250};t.TextChanged+=(s,e)=>say(name,t.Text);f.Controls.Add(l);f.Controls.Add(t);y+=36;return t;};
        field("Nama","");field("Alamat","");field("Catatan","sudah ada isi");
        var check=new CheckBox{Text="Ingatkan saya",Left=20,Top=y,Width=200};check.CheckedChanged+=(s,e)=>say("Ingatkan",check.Checked.ToString());f.Controls.Add(check);
        foreach(var n in new[]{"Pagi","Sore"}){var r=new RadioButton{Text=n,Left=n=="Pagi"?240:320,Top=y,Width=70};r.CheckedChanged+=(s,e)=>{if(r.Checked)say("Waktu",r.Text);};f.Controls.Add(r);}
        y+=38;
        var list=new ListBox{AccessibleName="Kota",Left=20,Top=y,Width=180,Height=90};list.Items.AddRange(new object[]{"Bandung","Cimahi","Garut"});list.SelectedIndexChanged+=(s,e)=>say("Kota",""+list.SelectedItem);f.Controls.Add(list);
        int x=230;
        var total=new Label{Left=20,Top=y+100,Width=200};f.Controls.Add(total);
        Action<string,string> button=(text,id)=>{var b=new Button{Text=text,Left=x,Top=y,Width=170,Height=30};b.Click+=(s,e)=>{say("klik",id);if(id=="hitung")total.Text="Total biaya: Rp45.000";};f.Controls.Add(b);y+=34;};
        int top=y;button("Hitung total biaya","hitung");button("Lanjut","lanjut1");button("Hapus data","hapus");
        x=410;y=top;button("Periksa data","periksa");button("Lanjut","lanjut2");
        y+=45;var off=new Button{Text="Proses",Left=230,Top=y,Width=170,Height=30,Enabled=false};f.Controls.Add(off);
        var late=new Button{Text="Tombol telat",Left=410,Top=y,Width=170,Height=30,Visible=false};late.Click+=(s,e)=>say("klik","telat");f.Controls.Add(late);
        var menu=new MenuStrip();var m=new ToolStripMenuItem("Bantuan");m.Click+=(s,e)=>say("klik","bantuan");menu.Items.Add(m);menu.Dock=DockStyle.Bottom;f.Controls.Add(menu);
        var clock=new Label{Left=20,Top=y,Width=180};f.Controls.Add(clock);
        var t1=new Timer{Interval=100};int n1=0;t1.Tick+=(s,e)=>{clock.Text="Detak "+(++n1);if(n1==80)late.Visible=true;if(n1==6000)f.Close();};t1.Start();
        f.Shown+=(s,e)=>o.WriteLine("ready=1");
        Application.Run(f);
    }
}
