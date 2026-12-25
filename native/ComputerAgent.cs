using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

// One look at a window, or one step in it, without the mouse, the keyboard or bringing the window forward.
// The person can keep working. Password fields, sign-in pages and blocked apps are never read.
static partial class CikControls {
    [DllImport("user32.dll",EntryPoint="PostMessageW")] static extern bool PostMessage(IntPtr h,uint message,IntPtr w,IntPtr l);
    // Money and system changes stay with the person, whatever the model wants.
    static readonly Regex never=new Regex(@"bayar|payment|\bpay\b|checkout|\bbeli\b|\bbuy\b|purchase|place order|buat pesanan|transfer|top ?up|withdraw|tarik dana|kartu kredit|credit card|uninstall|copot pemasangan|format disk|factory reset|reset pabrik|shutdown|matikan komputer|grant access|beri akses|authorize|otorisasi",RegexOptions.IgnoreCase);
    // Steps that leave the laptop or cannot be undone get their own card.
    static readonly Regex weighty=new Regex(@"^(ok|oke|ya|yes|yakin|lanjut(kan)?|continue|terapkan|apply|selesai|finish|done)$|\b(post(ing)?|balas|reply|komentar|comment|follow|ikuti|subscribe|langganan|like|suka|daftar sekarang|sign ?up|buat akun|create account|undang|invite|replace|timpa|ganti semua|kosongkan|clear all|reset|buang|discard|don't save|jangan simpan)\b",RegexOptions.IgnoreCase);
    static bool Weighty(string label){return Risky(label)||weighty.IsMatch(label);}
    static readonly ControlType[] usable={ControlType.Edit,ControlType.Document,ControlType.Button,ControlType.Hyperlink,ControlType.CheckBox,ControlType.RadioButton,ControlType.ComboBox,
        ControlType.MenuItem,ControlType.SplitButton,ControlType.TabItem,ControlType.ListItem,ControlType.TreeItem,ControlType.DataItem,ControlType.Slider,ControlType.Spinner};
    static string KindOf(ControlType t){
        if(t==ControlType.Edit||t==ControlType.Document)return "kolom";
        if(t==ControlType.Hyperlink)return "tautan";
        if(t==ControlType.CheckBox)return "centang";
        if(t==ControlType.RadioButton)return "pilihan";
        if(t==ControlType.ComboBox)return "daftar";
        if(t==ControlType.MenuItem)return "menu";
        if(t==ControlType.TabItem)return "tab";
        if(t==ControlType.ListItem||t==ControlType.TreeItem||t==ControlType.DataItem)return "item";
        if(t==ControlType.Slider||t==ControlType.Spinner)return "geser";
        return "tombol";
    }
    sealed class Thing {public AutomationElement node;public string kind,label,value="",state="",key;public bool ask;}
    // The front window of the named app. A dialog stands before its own window, so it is found first.
    static Scope Reach(){
        foreach(var row in Taskbar(true)){
            if(q.hwnd!=0&&row.Key.ToInt64()!=q.hwnd)continue;
            // Shown again without taking the focus away from what the person is doing.
            if(IsIconic(row.Key)){ShowWindowAsync(row.Key,4);Thread.Sleep(450);}
            try{var s=Open(row.Key);if(s!=null)return s;}catch(ElementNotAvailableException){}
        }
        return null;
    }
    static string Short(string s,int max){s=Clean(s);return s.Length>max?s.Substring(0,max)+"…":s;}
    static List<Thing> Things(Scope s,List<string> words){
        // Clearing a sum is not deleting anything.
        bool sums;using(var p=Process.GetProcessById(s.pid))sums=Eq(p.ProcessName,"CalculatorApp");
        var request=new CacheRequest();
        foreach(var p in new[]{AutomationElement.NameProperty,AutomationElement.ControlTypeProperty,AutomationElement.IsOffscreenProperty,AutomationElement.IsEnabledProperty,AutomationElement.IsPasswordProperty,AutomationElement.AutomationIdProperty,
            AutomationElement.BoundingRectangleProperty,AutomationElement.RuntimeIdProperty,ValuePattern.ValueProperty,ValuePattern.IsReadOnlyProperty,TogglePattern.ToggleStateProperty,SelectionItemPattern.IsSelectedProperty,ExpandCollapsePattern.ExpandCollapseStateProperty,
            RangeValuePattern.ValueProperty,RangeValuePattern.MinimumProperty,RangeValuePattern.MaximumProperty,AutomationElement.IsInvokePatternAvailableProperty,AutomationElement.IsSelectionItemPatternAvailableProperty,AutomationElement.IsExpandCollapsePatternAvailableProperty,AutomationElement.IsTogglePatternAvailableProperty})request.Add(p);
        var list=new List<Thing>();
        using(request.Activate()){
            int n=0;
            foreach(AutomationElement e in s.root.FindAll(TreeScope.Descendants,Automation.ControlViewCondition)){
                if(++n>4000||list.Count>=220)break;
                var c=e.Cached;
                if(c.IsOffscreen||c.IsPassword||c.BoundingRectangle.IsEmpty||c.BoundingRectangle.Width<3||c.BoundingRectangle.Height<3)continue;
                var label=Short(c.Name,110);
                var type=c.ControlType;
                if(!usable.Contains(type)){
                    if((type==ControlType.Text||type==ControlType.StatusBar||type==ControlType.Group&&label.Length>0&&label.Length<90)&&label.Length>0&&words!=null&&!words.Contains(label))words.Add(label);
                    continue;
                }
                // A greyed-out button is shown as such. Left out, it looks as if it does not exist.
                if(!c.IsEnabled&&label==""||deny.IsMatch(label)||deny.IsMatch(c.AutomationId)||Regex.IsMatch(label,@"[‪-‮⁦-⁩]"))continue;
                // The buttons of the window frame are handled by “jendela”.
                if(Regex.IsMatch(c.AutomationId,@"^(Minimize|Maximize|Close|Restore)(Button)?$")||type==ControlType.MenuItem&&Regex.IsMatch(label,"^(System|Sistem)$"))continue;
                var t=new Thing{node=e,label=label,kind=KindOf(type)};
                object value=e.GetCachedPropertyValue(ValuePattern.ValueProperty,true);
                if(t.kind=="kolom"){
                    if(object.Equals(e.GetCachedPropertyValue(ValuePattern.IsReadOnlyProperty,true),true)){if(words!=null&&value is string&&((string)value).Length>0)words.Add(Short((label+" "+value),300));continue;}
                    if(!(value is string)){
                        if(type==ControlType.Document&&!Regex.IsMatch(e.Current.ClassName,@"^(RichEditD2DPT|RichEdit20W|Edit)$",RegexOptions.IgnoreCase))continue;
                        var text=Pattern<TextPattern>(e,TextPattern.Pattern);
                        if(text==null||e.Current.NativeWindowHandle==0)continue;
                        value=text.DocumentRange.GetText(400);
                    }
                    t.value=Short((string)value,300);
                }else if(t.kind=="geser"){
                    var now=e.GetCachedPropertyValue(RangeValuePattern.ValueProperty,true);
                    if(!(now is double))continue;
                    t.value=now+" ("+e.GetCachedPropertyValue(RangeValuePattern.MinimumProperty,true)+" sampai "+e.GetCachedPropertyValue(RangeValuePattern.MaximumProperty,true)+")";
                }else{
                    if(label.Length==0)continue;
                    if(!object.Equals(e.GetCachedPropertyValue(AutomationElement.IsInvokePatternAvailableProperty),true)&&!object.Equals(e.GetCachedPropertyValue(AutomationElement.IsSelectionItemPatternAvailableProperty),true)&&
                        !object.Equals(e.GetCachedPropertyValue(AutomationElement.IsExpandCollapsePatternAvailableProperty),true)&&!object.Equals(e.GetCachedPropertyValue(AutomationElement.IsTogglePatternAvailableProperty),true))continue;
                    if(never.IsMatch(Regex.Replace(label,@"\b(ongkos|biaya|tarif|metode) \w+\b","",RegexOptions.IgnoreCase))){t.state="dilarang";}
                    if(t.kind=="daftar"&&value is string)t.value=Short((string)value,80);
                    object on=e.GetCachedPropertyValue(TogglePattern.ToggleStateProperty,true),picked=e.GetCachedPropertyValue(SelectionItemPattern.IsSelectedProperty,true),open=e.GetCachedPropertyValue(ExpandCollapsePattern.ExpandCollapseStateProperty,true);
                    if(t.state==""&&on is ToggleState)t.state=(ToggleState)on==ToggleState.On?"aktif":"";
                    else if(t.state==""&&object.Equals(picked,true))t.state="terpilih";
                    else if(t.state==""&&open is ExpandCollapseState&&(ExpandCollapseState)open==ExpandCollapseState.Expanded)t.state="terbuka";
                    if(!c.IsEnabled)t.state="nonaktif";
                    t.ask=t.state!="dilarang"&&t.state!="nonaktif"&&!sums&&Weighty(label);
                }
                t.key=t.kind+"|"+String.Join(".",(int[])e.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty));
                list.Add(t);
            }
        }
        return list;
    }
    static object View(Scope s){
        var words=new List<string>();
        var things=Things(s,words);
        var labels=new HashSet<string>(things.Select(t=>t.label));
        string text="";
        foreach(var w in words.Where(w=>!labels.Contains(w))){if(text.Length+w.Length>2600)break;text+=(text==""?"":" | ")+w;}
        return new{surface=s.Stamp,handle=s.handle.ToInt64(),title=Short(TitleOf(s.handle),90),host=s.host,url=s.url,text=text,
            items=things.Select(t=>new{key=t.key,kind=t.kind,label=t.label,value=t.value,state=t.state,ask=t.ask,at=Place(s,t.node)}).ToArray()};
    }
    [StructLayout(LayoutKind.Sequential)] struct Spot{public int X,Y;}
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Spot p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
    // Only for the cursor on the screen. It never reaches a model.
    static object Place(Scope s,AutomationElement e){
        var r=e.Cached.BoundingRectangle;
        if(r.IsEmpty||Double.IsInfinity(r.Width)||Double.IsInfinity(r.Left)||r.Width<2||r.Height<2)return null;
        var p=new Spot{X=(int)(r.Left+r.Width/2),Y=(int)(r.Top+r.Height/2)};
        return new{x=p.X,y=p.Y,width=(int)r.Width,height=(int)r.Height,covered=GetAncestor(WindowFromPoint(p),2)!=GetAncestor(s.handle,2)};
    }
    // Chooses a line of a classic single-choice list in the background, and tells its window as a click would.
    static bool Choose(Scope s,AutomationElement item){
        var list=TreeWalker.ControlViewWalker.GetParent(item);
        if(list==null)return false;
        var h=new IntPtr(list.Current.NativeWindowHandle);
        if(h==IntPtr.Zero||!IsChild(s.handle,h)||ClassOf(h).IndexOf("LISTBOX",StringComparison.OrdinalIgnoreCase)<0||ClassOf(h).IndexOf("COMBO",StringComparison.OrdinalIgnoreCase)>=0)return false;
        var many=Pattern<SelectionPattern>(list,SelectionPattern.Pattern);
        if(many==null||many.Current.CanSelectMultiple)return false;
        int at=0;
        for(var e=TreeWalker.ControlViewWalker.GetPreviousSibling(item);e!=null;e=TreeWalker.ControlViewWalker.GetPreviousSibling(e))if(e.Current.ControlType==ControlType.ListItem)at++;
        IntPtr done;
        SendNotice(h,0x0186,new IntPtr(at),IntPtr.Zero,2,1000,out done);
        if(done.ToInt64()!=at)return false;
        SendNotice(GetParent(h),0x0111,new IntPtr((1<<16)|(GetDlgCtrlID(h)&0xFFFF)),h,2,1000,out done);
        return true;
    }
    static void Look(){
        var s=Reach();
        // A page or app that was just opened may still be empty.
        if(s==null){Reply(new{error=reason});return;}
        Reply(View(s));
    }
    static void Step(){
        var s=Reach();
        if(s==null){Reply(new{error=reason});return;}
        // A window handle may be reused. The stamp also identifies its process, document and tab.
        if(q.hwnd==0||q.surface!=s.Stamp){Reply(new{error="changed"});return;}
        string op=q.op??"";
        if(op=="gulir"){
            AutomationElement best=null;double area=0;
            foreach(AutomationElement e in s.root.FindAll(TreeScope.Subtree,new PropertyCondition(AutomationElement.IsScrollPatternAvailableProperty,true))){
                var p=Pattern<ScrollPattern>(e,ScrollPattern.Pattern);
                var r=e.Current.BoundingRectangle;
                if(p==null||!p.Current.VerticallyScrollable||r.IsEmpty||r.Width*r.Height<=area)continue;
                best=e;area=r.Width*r.Height;
            }
            if(best==null){Reply(new{error="noscroll"});return;}
            var bar=Pattern<ScrollPattern>(best,ScrollPattern.Pattern);
            double from=bar.Current.VerticalScrollPercent;
            sent=true;bar.Scroll(ScrollAmount.NoAmount,q.text=="atas"?ScrollAmount.LargeDecrement:ScrollAmount.LargeIncrement);
            Thread.Sleep(350);
            Reply(new{sent=true,changed=Math.Abs(bar.Current.VerticalScrollPercent-from)>.01});return;
        }
        var t=Things(s,null).FirstOrDefault(x=>x.key==q.key);
        if(t==null||t.label!=q.label||t.state!=q.expectedState||(t.kind=="kolom"&&t.value!=q.expectedValue)){Reply(new{error="changed"});return;}
        if(t.state=="dilarang"){Reply(new{error="never"});return;}
        if(t.state=="nonaktif"){Reply(new{error="disabled"});return;}
        if(t.ask&&!q.allow){Reply(new{error="ask"});return;}
        string before="",state="";
        try{before=Shown(s);state=State(t.node);}catch(Exception){}
        if(op=="klik"){
            if(t.kind=="kolom"||t.kind=="geser"){Reply(new{error="kind"});return;}
            sent=true;
            var own=new IntPtr(t.node.Current.NativeWindowHandle);
            // A classic button, check box or option would activate its window. Its own click message does not.
            if((t.kind=="centang"||t.kind=="pilihan"||t.kind=="tombol")&&own!=IntPtr.Zero&&IsChild(s.handle,own)&&Regex.IsMatch(ClassOf(own),@"(^|\.)BUTTON(\.|$)",RegexOptions.IgnoreCase))PostMessage(own,0x00F5,IntPtr.Zero,IntPtr.Zero);
            else if(t.kind!="item"||!Choose(s,t.node))Press(new Target{node=t.node,button=Pattern<InvokePattern>(t.node,InvokePattern.Pattern)});
        }else if(op=="ketik"){
            string content=q.text??"";
            if(content.Length>4000||content.Any(c=>Char.IsControl(c)&&c!='\n'&&c!='\t'))throw new ArgumentException();
            var range=Pattern<RangeValuePattern>(t.node,RangeValuePattern.Pattern);
            if(t.kind=="geser"&&range!=null){
                double number;
                if(!Double.TryParse(content.Replace(',','.'),System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out number)||number<range.Current.Minimum||number>range.Current.Maximum){Reply(new{error="range"});return;}
                sent=true;range.SetValue(number);
            }else{
                var value=Pattern<ValuePattern>(t.node,ValuePattern.Pattern);
                var own=new IntPtr(t.node.Current.NativeWindowHandle);
                // Windows sets the value of a classic text box by activating its window. A message does it in the background.
                if(value!=null&&!value.Current.IsReadOnly&&own!=IntPtr.Zero&&IsChild(s.handle,own)&&Regex.IsMatch(ClassOf(own),@"(^|\.)(RICH)?EDIT(\d|\.|$)",RegexOptions.IgnoreCase)){
                    if(value.Current.Value!=""&&!q.allow){Reply(new{error="occupied"});return;}
                    IntPtr done;
                    sent=true;
                    SendNotice(own,0x00B1,IntPtr.Zero,new IntPtr(-1),2,1200,out done);
                    SendMessageTimeout(own,0x00C2,new IntPtr(1),content.Replace("\r","").Replace("\n","\r\n"),2,1200,out done);
                }else if(value!=null&&!value.Current.IsReadOnly){
                    if(value.Current.Value!=""&&!q.allow){Reply(new{error="occupied"});return;}
                    sent=true;value.SetValue(content);
                }else{
                    var h=new IntPtr(t.node.Current.NativeWindowHandle);
                    var old=Pattern<TextPattern>(t.node,TextPattern.Pattern);
                    if(t.kind!="kolom"||h==IntPtr.Zero||!IsChild(s.handle,h)||old==null){Reply(new{error="kind"});return;}
                    if(old.DocumentRange.GetText(2).Trim('\r','\n')!=""&&!q.allow){Reply(new{error="occupied"});return;}
                    IntPtr done;
                    sent=true;
                    if(q.allow)SendNotice(h,0x00B1,IntPtr.Zero,new IntPtr(-1),2,1200,out done);
                    SendMessageTimeout(h,0x00C2,new IntPtr(1),content.Replace("\n","\r"),2,1200,out done);
                }
            }
        }else if(op=="enter"){
            var node=t.node;var h=IntPtr.Zero;
            for(var up=node;up!=null&&h==IntPtr.Zero;up=TreeWalker.ControlViewWalker.GetParent(up))h=new IntPtr(up.Current.NativeWindowHandle);
            if(h==IntPtr.Zero){Reply(new{error="kind"});return;}
            sent=true;
            // A control with its own window gets the key without being brought forward.
            if(node.Current.NativeWindowHandle==0)try{node.SetFocus();}catch(InvalidOperationException){}
            PostMessage(h,0x0100,new IntPtr(13),new IntPtr(0x1C0001));
            PostMessage(h,0x0102,new IntPtr(13),new IntPtr(0x1C0001));
            PostMessage(h,0x0101,new IntPtr(13),new IntPtr(unchecked((int)0xC01C0001)));
        }else throw new ArgumentException();
        bool changed=false;
        var clock=Stopwatch.StartNew();
        while(clock.ElapsedMilliseconds<1500&&!changed){
            Thread.Sleep(140);
            try{var next=Reach();changed=next==null||next.Identity!=s.Identity||State(t.node)!=state||Shown(next)!=before;}catch(Exception){changed=true;}
        }
        // Let an animation or a page finish before the next look.
        if(changed)Thread.Sleep(180);
        Reply(new{sent=true,changed=changed});
    }
    [StructLayout(LayoutKind.Explicit,Size=40)] struct KeyInput{
        [FieldOffset(0)] public uint type;
        [FieldOffset(8)] public ushort key;
        [FieldOffset(12)] public uint flags;
    }
    [DllImport("user32.dll")] static extern uint SendInput(uint count,KeyInput[] inputs,int size);
    static KeyInput Press(byte key,bool up){return new KeyInput{type=1,key=key,flags=(key==0x5B?1u:0u)|(up?2u:0u)};}
    // A named shortcut from Cik Hermes' own list (system-functions.cjs). q.op "app": the task's window is brought forward
    // for this moment and gets the keys; "sistem": Windows itself gets them. Nothing else can be pressed.
    static void Keys(){
        string spec=(q.text??"").ToLowerInvariant();
        if(!Regex.IsMatch(spec,@"^(?:(?:ctrl|alt|shift|win)\+){0,3}(?:[a-z0-9]|f(?:[1-9]|1[0-2])|tab|plus|minus|period|enter)$")){Reply(new{error="kind"});return;}
        var codes=new List<byte>();
        foreach(var part in spec.Split('+')){
            byte k;
            if(part=="ctrl")k=0x11;else if(part=="alt")k=0x12;else if(part=="shift")k=0x10;else if(part=="win")k=0x5B;
            else if(part=="tab")k=0x09;else if(part=="plus")k=0xBB;else if(part=="minus")k=0xBD;else if(part=="period")k=0xBE;else if(part=="enter")k=0x0D;
            else if(part.Length>1&&part[0]=='f')k=(byte)(0x6F+Int32.Parse(part.Substring(1)));
            else k=(byte)Char.ToUpperInvariant(part[0]);
            codes.Add(k);
        }
        if(q.op=="app"){
            var hits=Taskbar(true);
            if(hits.Count==0){Reply(new{error="missing"});return;}
            var h=hits[0].Key;
            if(IsIconic(h))ShowWindowAsync(h,9);
            bool front=false;
            for(int i=0;i<12&&!front;i++){
                front=GetForegroundWindow()==h&&!IsIconic(h);
                if(front)break;
                if(i%4==0)SetForegroundWindow(h);
                if(i==4)try{AutomationElement.FromHandle(h).SetFocus();}catch(Exception){}
                Thread.Sleep(60);
            }
            if(!front){Reply(new{error="foreground"});return;}
        }else if(q.op!="sistem"){Reply(new{error="kind"});return;}
        sent=true;
        // Down and up go to Windows in one call. When Hentikan ends this process, no Ctrl or Alt is left held down.
        var inputs=codes.Select(k=>Press(k,false)).Concat(Enumerable.Reverse(codes).Select(k=>Press(k,true))).ToArray();
        if(SendInput((uint)inputs.Length,inputs,Marshal.SizeOf(typeof(KeyInput)))!=inputs.Length){Reply(new{error="foreground"});return;}
        Thread.Sleep(450);
        Reply(new{sent=true});
    }
    static void Manage(){
        var hits=Taskbar(true);
        if(hits.Count==0){Reply(new{error="missing"});return;}
        if(hits.Count>1){Reply(new{error="multiple",count=hits.Count});return;}
        if(q.op!="kecilkan"&&q.op!="tutup"){Reply(new{error="unsupported"});return;}
        var h=hits[0].Key;
        if(q.op=="kecilkan"){ShowWindowAsync(h,6);Thread.Sleep(250);Reply(new{done=IsIconic(h),label=hits[0].Value,count=hits.Count});return;}
        // The app itself asks about unsaved work. Nothing is forced.
        PostMessage(h,0x0010,IntPtr.Zero,IntPtr.Zero);
        for(int i=0;i<20;i++){Thread.Sleep(120);if(!IsWindow(h)||!IsWindowVisible(h)){Reply(new{done=true,label=hits[0].Value,count=hits.Count});return;}}
        Reply(new{done=false,label=hits[0].Value,count=hits.Count});
    }
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
}
