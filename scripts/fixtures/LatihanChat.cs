using System;using System.Drawing;using System.Text;using System.Windows.Forms;
// A made-up chat window for practice, so nobody's real messages are read. Every click is written to stdout.
static class LatihanChat {
    [STAThread] static void Main(){
        var o=new System.IO.StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        var f=new Form{Text="Telegram",ClientSize=new Size(640,420),StartPosition=FormStartPosition.CenterScreen,Font=new Font("Segoe UI",10)};
        var search=new TextBox{AccessibleName="Cari chat",Left=10,Top=10,Width=260};f.Controls.Add(search);
        var list=new ListBox{AccessibleName="Daftar chat",Left=10,Top=45,Width=420,Height=300};
        list.Items.AddRange(new object[]{"Rizky Latihan, 2 pesan belum dibaca, jadi futsal jam berapa, 16.40","Dosen Latihan, 1 pesan belum dibaca, revisi bab 2 dikumpul Jumat, 15.10","Grup KKN Latihan, rapat dipindah ke Sabtu, 12.05","Ibu Latihan, sudah makan belum, kemarin"});
        list.SelectedIndexChanged+=(s,e)=>o.WriteLine("buka="+list.SelectedItem);f.Controls.Add(list);
        var box=new TextBox{AccessibleName="Tulis pesan",Left=10,Top=360,Width=420};box.TextChanged+=(s,e)=>o.WriteLine("tulis="+box.Text);f.Controls.Add(box);
        var send=new Button{Text="Kirim",Left=440,Top=358,Width=90,Height=30};send.Click+=(s,e)=>o.WriteLine("klik=kirim");f.Controls.Add(send);
        f.Shown+=(s,e)=>o.WriteLine("ready=1");
        var t=new Timer{Interval=600000};t.Tick+=(s,e)=>f.Close();t.Start();
        Application.Run(f);
    }
}
