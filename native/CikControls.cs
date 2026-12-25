using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

// One process, one request. No hooks, system-wide keystrokes, clipboard or network.
sealed class Query {
    public string app {get;set;}
    public string host {get;set;}
    public long hwnd {get;set;}
    public int fixturePid {get;set;}
    public string fixtureUrl {get;set;}
    public string action {get;set;}
    public string label {get;set;}
    public string key {get;set;}
    public string surface {get;set;}
    public string expectedState {get;set;}
    public string expectedValue {get;set;}
    public string op {get;set;}
    public string text {get;set;}
    public bool allow {get;set;}
}
sealed class Scope {
    public IntPtr handle;
    public int pid;
    public long start;
    public string host="",url="",document="",tab="";
    public AutomationElement root;
    public string Identity {get{return handle+"|"+pid+"|"+start+"|"+document+"|"+tab+"|"+url;}}
    public string Stamp {
        get { using(var sha=System.Security.Cryptography.SHA256.Create())return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(Identity))); }
    }
}
sealed class Target {
    public string label;
    public string kind;
    public string key;
    public AutomationElement node;
    public ValuePattern value;
    public InvokePattern button;
    public TextPattern text;
    public ScrollPattern scroll;
    public SelectionItemPattern tab;
    public IntPtr edit;
}
static partial class CikControls {
    delegate bool Visit(IntPtr h, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr root,IntPtr child);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h,uint message,IntPtr undo,string text,uint flags,uint timeout,out IntPtr result);
    static JavaScriptSerializer json=new JavaScriptSerializer();
    static readonly int sessionId=Process.GetCurrentProcess().SessionId;
    static Query q;
    static string reason="missing";
    static string fixtureState="starting";
    static bool sent;
    static Regex deny=new Regex(@"password|passcode|passkey|sandi|\bpin\b|otp|verification|verifikasi|one.?time|secret|token|api.?key|credit.card|kartu kredit|login|sign[ -]?in|masuk akun|address and search|address bar|omnibox|terminal|command line|security code",RegexOptions.IgnoreCase);
    static Regex unsafeClick=new Regex(@"delete|remove|hapus|uninstall|install|shutdown|restart|bayar|payment|checkout|beli|purchase|place order|confirm|konfirmasi|publish|submit|kirim|send|transfer|authorize|allow|izinkan|accept|setuju|simpan|save|upload|unggah|download|unduh|log ?out|sign ?out|keluar|close|tutup|format disk|disable|nonaktifkan|share|bagikan",RegexOptions.IgnoreCase);
    static Regex blocked=new Regex(@"^(cmd|powershell.*|pwsh|wscript|cscript|conhost|WindowsTerminal|OpenConsole|explorer|runas|regedit|taskmgr|mmc|SystemSettings|LockApp|LogonUI|consent|CredentialUIBroker|SecurityHealth.*|msedge|firefox|brave|opera|CikHarmes Agent|electron)$|keepass|bitwarden|1password|lastpass|authenticator|password|antivirus|defender|putty|wezterm|mintty|terminal",RegexOptions.IgnoreCase);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Visit callback, IntPtr data);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder text, int max);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder text, int max);
    static string ClassOf(IntPtr h){var b=new StringBuilder(256);GetClassName(h,b,256);return b.ToString();}
    static string TitleOf(IntPtr h){var b=new StringBuilder(512);GetWindowText(h,b,512);return Regex.Replace(b.ToString(),@"[\u200b-\u200f\u202a-\u202e]","").Trim();}
    // Store apps such as Calculator live inside a frame that belongs to another process. The app itself is the child.
    static int Owner(IntPtr h,int pid){
        if(ClassOf(h)!="ApplicationFrameWindow")return pid;
        int inner=0;
        EnumChildWindows(h,(c,unused)=>{
            if(ClassOf(c)!="Windows.UI.Core.CoreWindow")return true;
            int p;GetWindowThreadProcessId(c,out p);
            if(p!=pid){inner=p;return false;}
            return true;
        },IntPtr.Zero);
        return inner;
    }
    // People say the name they see: “Paint” for mspaint, “Word” for WINWORD.
    static bool Named(IntPtr h,Process p){
        if(Eq(p.ProcessName,q.app))return true;
        if(Eq(q.app,"chrome"))return false;
        var title=TitleOf(h);
        int cut=title.LastIndexOf(" - ",StringComparison.Ordinal);
        if(Eq(cut<0?title:title.Substring(cut+3).Trim(),q.app))return true;
        try{return Eq((p.MainModule.FileVersionInfo.FileDescription??"").Trim(),q.app);}catch(Exception){return false;}
    }
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int name,out int value,int size);
    [DllImport("user32.dll",EntryPoint="GetWindowLong")] static extern int WindowStyle(IntPtr h,int index);
    // The windows a person would see in the taskbar, front to back, with the app's own name. Titles can hold
    // document names, so only the app name leaves this process.
    static List<KeyValuePair<IntPtr,string>> Taskbar(bool onlyNamed){
        var found=new List<KeyValuePair<IntPtr,string>>();
        EnumWindows((h,unused)=>{
            try{
                int hidden;
                if(!IsWindowVisible(h)||TitleOf(h)==""||(WindowStyle(h,-20)&0x80)!=0)return true;
                if(DwmGetWindowAttribute(h,14,out hidden,4)==0&&hidden!=0)return true;
                bool frame=ClassOf(h)=="ApplicationFrameWindow";
                int pid;GetWindowThreadProcessId(h,out pid);
                if(frame){int inner=Owner(h,pid);if(inner!=0)pid=inner;}
                using(var p=Process.GetProcessById(pid)){
                    if(p.SessionId!=sessionId||Regex.IsMatch(p.ProcessName,@"^(TextInputHost|ShellExperienceHost|SearchHost|StartMenuExperienceHost|LockApp|LogonUI)$",RegexOptions.IgnoreCase))return true;
                    if(Eq(p.ProcessName,"explorer")&&ClassOf(h)!="CabinetWClass")return true;
                    if(onlyNamed&&!Named(h,p)&&!(frame&&Eq(TitleOf(h),q.app)))return true;
                    string name=frame?TitleOf(h):null;
                    if(name==null)try{name=(p.MainModule.FileVersionInfo.FileDescription??"").Trim();}catch(Exception){}
                    if(name!=null&&name.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)){var t=TitleOf(h);int cut=t.LastIndexOf(" - ",StringComparison.Ordinal);name=cut<0?null:t.Substring(cut+3).Trim();}
                    found.Add(new KeyValuePair<IntPtr,string>(h,String.IsNullOrWhiteSpace(name)?p.ProcessName:name));
                }
            }catch(Exception){/* closed meanwhile */}
            return true;
        },IntPtr.Zero);
        return found;
    }
    static void Switch(){
        var hits=Taskbar(true);
        if(hits.Count==0){Reply(new{error="missing"});return;}
        var h=hits[0].Key;
        if(IsIconic(h))ShowWindowAsync(h,9);
        for(int i=0;i<12;i++){
            if(GetForegroundWindow()==h&&!IsIconic(h)){Reply(new{focused=true,label=hits[0].Value});return;}
            if(i%4==0)SetForegroundWindow(h);
            if(i==4)try{AutomationElement.FromHandle(h).SetFocus();}catch(Exception){}
            Thread.Sleep(60);
        }
        Reply(new{error="foreground"});
    }
    static void Reply(object data){Console.WriteLine(json.Serialize(data));Console.Out.Flush();}
    static string Id(AutomationElement el){return String.Join(".",el.GetRuntimeId());}
    static string Name(AutomationElement el){return Regex.Replace(el.Current.Name??"",@"\s+"," ").Trim();}
    static bool Eq(string a,string b){return String.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
    static bool Visible(AutomationElement el){
        var r=el.Current.BoundingRectangle;
        return !el.Current.IsOffscreen&&!r.IsEmpty&&r.Width>2&&r.Height>2;
    }
    static T Pattern<T>(AutomationElement e,AutomationPattern p) where T:class{
        object value;
        return e.TryGetCurrentPattern(p,out value)?value as T:null;
    }
    static PropertyCondition TypeOf(ControlType t){return new PropertyCondition(AutomationElement.ControlTypeProperty,t);}
    [StructLayout(LayoutKind.Sequential)] struct Basic{public IntPtr a,b,c,d,id,parent;}
    [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr p,int kind,ref Basic info,int size,out int done);
    static int ParentOf(Process p){
        var info=new Basic();int done;
        try{return NtQueryInformationProcess(p.Handle,0,ref info,Marshal.SizeOf(info),out done)==0?info.parent.ToInt32():0;}catch(Exception){return 0;}
    }
    // WhatsApp and other apps built on WebView2 keep their content in a window of a helper process,
    // which Windows does not show as part of the app's own window. Only a helper started by this very app counts.
    static AutomationElement WebContent(AutomationElement root,int pid){
        if(root.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.ClassNameProperty,"Microsoft.UI.Xaml.Controls.WebView2"))==null)return null;
        AutomationElement best=null;double area=0;
        EnumWindows((w,unused)=>{
            try{
                if(!IsWindowVisible(w)||ClassOf(w)!="Chrome_WidgetWin_1")return true;
                int own;GetWindowThreadProcessId(w,out own);
                using(var helper=Process.GetProcessById(own))if(!Eq(helper.ProcessName,"msedgewebview2")||ParentOf(helper)!=pid)return true;
                var e=AutomationElement.FromHandle(w);var b=e.Current.BoundingRectangle;
                if(!b.IsEmpty&&b.Width*b.Height>area){best=e;area=b.Width*b.Height;}
            }catch(Exception){/* a window that just closed */}
            return true;
        },IntPtr.Zero);
        return best;
    }
    static Scope Open(IntPtr h){
        if(!IsWindowVisible(h)||IsIconic(h))return null;
        int pid;
        GetWindowThreadProcessId(h,out pid);
        if(q.fixturePid>0&&pid!=q.fixturePid)return null;
        pid=Owner(h,pid);
        if(pid==0)return null;
        using(var p=Process.GetProcessById(pid)){
            if(p.SessionId!=sessionId||!Named(h,p)||blocked.IsMatch(p.ProcessName))return null;
            var s=new Scope{handle=h,pid=pid,start=p.StartTime.ToFileTimeUtc(),root=AutomationElement.FromHandle(h)};
            if(!Visible(s.root)||!s.root.Current.IsEnabled)return null;
            if(Eq(q.app,"chrome")){
                reason="page";
                fixtureState="query";
                var docs=s.root.FindAll(TreeScope.Descendants,TypeOf(ControlType.Document)).Cast<AutomationElement>().Where(Visible).ToArray();
                // A page can hold small pages of its own (a video, a form). For reading a site the outer one counts.
                if(docs.Length>1&&(q.action=="site"||q.action=="goto"||q.action=="look"||q.action=="step"))docs=docs.Where(d=>!Inner(d,s.root)).ToArray();
                fixtureState="documents-"+docs.Length;
                if(docs.Length!=1){reason=docs.Length==0?"page":"frames";return null;}
                var doc=docs[0];
                var pattern=Pattern<ValuePattern>(doc,ValuePattern.Pattern);
                fixtureState=pattern==null?"no-url-support":"reading-location";
                Uri uri;
                if(pattern==null||!Uri.TryCreate(pattern.Current.Value,UriKind.Absolute,out uri))return null;
                fixtureState=uri.IsLoopback?"local":"other";
                if((uri.Scheme!="https"&&!(uri.Scheme=="http"&&uri.IsLoopback))||uri.UserInfo!="")return null;
                if(!String.IsNullOrEmpty(q.fixtureUrl)&&uri.AbsoluteUri!=q.fixtureUrl)return null;
                if(!String.IsNullOrEmpty(q.host)&&!Eq(uri.Authority,q.host)&&!Eq(uri.Host,q.host))return null;
                if(Regex.IsMatch(uri.AbsolutePath,@"login|signin|sign-in|oauth|authenticat|authorize|payment|checkout|billing|password|two.factor",RegexOptions.IgnoreCase)){reason="private";return null;}
                s.url=uri.AbsoluteUri;s.host=uri.Authority;s.document=Id(doc);s.root=doc;
            }else{
                if(Regex.IsMatch(s.root.Current.ClassName,@"Chrome_WidgetWin|MozillaWindow",RegexOptions.IgnoreCase)&&!Eq(q.app,"Code"))return null;
                s.root=WebContent(s.root,pid)??s.root;
                var tabs=s.root.FindAll(TreeScope.Descendants,TypeOf(ControlType.TabItem));
                foreach(AutomationElement tab in tabs){
                    var selected=Pattern<SelectionItemPattern>(tab,SelectionItemPattern.Pattern);
                    if(selected!=null&&selected.Current.IsSelected)s.tab+="|"+Id(tab);
                }
            }
            if(s.root.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.IsPasswordProperty,true))!=null){reason="private";return null;}
            return s;
        }
    }
    static List<Scope> Windows(){
        var handles=new List<IntPtr>();
        EnumWindows((h,unused)=>{if(q.hwnd==0||q.hwnd==h.ToInt64())handles.Add(h);return true;},IntPtr.Zero);
        var windows=new List<Scope>();
        foreach(var h in handles){
            try{var s=Open(h);if(s!=null)windows.Add(s);}catch(Exception){/* disappearing or protected window */}
        }
        return windows;
    }
    static List<string> kept=new List<string>();
    // “Ongkos kirim” is a price, not a send button.
    static bool Risky(string label){return unsafeClick.IsMatch(Regex.Replace(label,@"\b(ongkos|biaya|tarif|alamat|metode|jadwal) (kirim|pengiriman)\b","",RegexOptions.IgnoreCase));}
    static List<Target> Controls(Scope s){
        kept.Clear();
        var list=new List<Target>();
        if(q.action=="tab"){
            if(!Eq(q.app,"chrome"))return list;
            var root=AutomationElement.FromHandle(s.handle);
            foreach(AutomationElement t in root.FindAll(TreeScope.Descendants,TypeOf(ControlType.TabItem))){
                if(!Visible(t)||!t.Current.IsEnabled)continue;
                bool pageTab=false;
                for(var parent=TreeWalker.ControlViewWalker.GetParent(t);parent!=null&&!Automation.Compare(parent,root);parent=TreeWalker.ControlViewWalker.GetParent(parent)){
                    if(parent.Current.ControlType==ControlType.Document){pageTab=true;break;}
                }
                if(pageTab)continue;
                var selected=Pattern<SelectionItemPattern>(t,SelectionItemPattern.Pattern);
                if(selected==null)continue;
                list.Add(new Target{node=t,kind="tab",label=Name(t),tab=selected,key=Id(t)+"|"+Name(t)});
            }
            return list;
        }
        if(q.action=="scroll"){
            var capable=new PropertyCondition(AutomationElement.IsScrollPatternAvailableProperty,true);
            foreach(AutomationElement e in s.root.FindAll(TreeScope.Subtree,capable)){
                if(!Visible(e)||!e.Current.IsEnabled||e.Current.IsPassword)continue;
                var scroll=Pattern<ScrollPattern>(e,ScrollPattern.Pattern);
                if(scroll==null||!scroll.Current.VerticallyScrollable)continue;
                list.Add(new Target{node=e,kind="scroll",label=q.label,scroll=scroll,key=Id(e)+"|"+e.Current.BoundingRectangle});
                if(Automation.Compare(e,s.root))break;
            }
            return list;
        }
        var filter=new OrCondition(TypeOf(ControlType.Edit),TypeOf(ControlType.Button),TypeOf(ControlType.Document),TypeOf(ControlType.Hyperlink),
            TypeOf(ControlType.CheckBox),TypeOf(ControlType.RadioButton),TypeOf(ControlType.ComboBox),TypeOf(ControlType.MenuItem),TypeOf(ControlType.SplitButton),TypeOf(ControlType.TabItem),TypeOf(ControlType.ListItem));
        var nodes=s.root.FindAll(TreeScope.Descendants,filter);
        foreach(AutomationElement e in nodes){
            if(!Visible(e)||!e.Current.IsEnabled||e.Current.IsPassword)continue;
            var type=e.Current.ControlType;
            var label=Name(e);
            if(label.Length>96||deny.IsMatch(label)||deny.IsMatch(e.Current.AutomationId))continue;
            if(Regex.IsMatch(label,@"[\u202a-\u202e\u2066-\u2069]"))continue;
            var item=new Target{node=e,label=label};
            if(type==ControlType.Edit||type==ControlType.Document){
                if(type==ControlType.Document&&!Eq(q.app,"Notepad"))continue;
                item.value=Pattern<ValuePattern>(e,ValuePattern.Pattern);
                if(item.value!=null&&item.value.Current.IsReadOnly)continue;
                if(item.value==null&&Eq(q.app,"Notepad")&&Regex.IsMatch(e.Current.ClassName,@"^(RichEditD2DPT|RichEdit20W|Edit)$",RegexOptions.IgnoreCase)){
                    item.edit=new IntPtr(e.Current.NativeWindowHandle);
                    if(!IsChild(s.handle,item.edit))continue;
                    item.text=Pattern<TextPattern>(e,TextPattern.Pattern);
                }
                if(item.value==null&&item.text==null)continue;
                if(label.Length==0)item.label=Eq(q.app,"Notepad")?"Dokumen":"Kolom tanpa nama";
                item.kind="type";
            }else{
                if(label.Length==0)continue;
                if(Risky(label)){kept.Add(label);continue;}
                item.button=Pattern<InvokePattern>(e,InvokePattern.Pattern);
                if(item.button==null&&!Pressable(e))continue;
                item.kind="click";
            }
            item.key=item.kind+"|"+item.label+"|"+Id(e)+"|"+e.Current.AutomationId+"|"+e.Current.BoundingRectangle;
            list.Add(item);
        }
        return list;
    }
    static bool Pressable(AutomationElement e){
        return Pattern<TogglePattern>(e,TogglePattern.Pattern)!=null||Pattern<SelectionItemPattern>(e,SelectionItemPattern.Pattern)!=null||Pattern<ExpandCollapsePattern>(e,ExpandCollapsePattern.Pattern)!=null;
    }
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
    [DllImport("user32.dll",EntryPoint="SendMessageTimeoutW")] static extern IntPtr SendNotice(IntPtr h,uint message,IntPtr w,IntPtr l,uint flags,uint timeout,out IntPtr result);
    // A classic list box marks the item but does not tell its window, so the app would never notice the choice.
    static void Announce(AutomationElement item){
        var list=TreeWalker.ControlViewWalker.GetParent(item);
        if(list==null)return;
        var h=new IntPtr(list.Current.NativeWindowHandle);
        if(h==IntPtr.Zero||ClassOf(h).IndexOf("LISTBOX",StringComparison.OrdinalIgnoreCase)<0)return;
        IntPtr done;
        SendNotice(GetParent(h),0x0111,new IntPtr((1<<16)|(GetDlgCtrlID(h)&0xFFFF)),h,2,1000,out done);
    }
    static void Press(Target t){
        var type=t.node.Current.ControlType;
        var toggle=Pattern<TogglePattern>(t.node,TogglePattern.Pattern);
        var select=Pattern<SelectionItemPattern>(t.node,SelectionItemPattern.Pattern);
        var open=Pattern<ExpandCollapsePattern>(t.node,ExpandCollapsePattern.Pattern);
        if(type==ControlType.ComboBox&&open!=null){if(open.Current.ExpandCollapseState==ExpandCollapseState.Expanded)open.Collapse();else open.Expand();}
        else if((type==ControlType.ListItem||type==ControlType.TabItem||type==ControlType.RadioButton)&&select!=null){select.Select();if(type==ControlType.ListItem)Announce(t.node);}
        else if(t.button!=null)t.button.Invoke();
        else if(toggle!=null)toggle.Toggle();
        else if(select!=null)select.Select();
        else if(open.Current.ExpandCollapseState==ExpandCollapseState.Expanded)open.Collapse();
        else open.Expand();
    }
    static string State(AutomationElement e){
        var toggle=Pattern<TogglePattern>(e,TogglePattern.Pattern);
        var select=Pattern<SelectionItemPattern>(e,SelectionItemPattern.Pattern);
        var open=Pattern<ExpandCollapsePattern>(e,ExpandCollapsePattern.Pattern);
        return (toggle==null?"":toggle.Current.ToggleState.ToString())+"|"+(select==null?"":select.Current.IsSelected.ToString())+"|"+(open==null?"":open.Current.ExpandCollapseState.ToString());
    }
    // What can be read in the window, to see whether a click did something. It never leaves this process.
    static string Shown(Scope s){
        var request=new CacheRequest();
        request.Add(AutomationElement.NameProperty);request.Add(AutomationElement.IsOffscreenProperty);request.Add(ValuePattern.ValueProperty);request.Add(AutomationElement.IsPasswordProperty);
        var text=new StringBuilder();
        using(request.Activate()){
            int n=0;
            foreach(AutomationElement e in s.root.FindAll(TreeScope.Descendants,Automation.ControlViewCondition)){
                if(++n>1500)break;
                if(e.Cached.IsOffscreen||e.Cached.IsPassword)continue;
                object value=e.GetCachedPropertyValue(ValuePattern.ValueProperty,true);
                text.Append(e.Cached.Name).Append('=').Append(value as string??"").Append(';');
            }
        }
        return text.ToString();
    }
    static string Read(Target t){
        if(t.value!=null)return t.value.Current.Value;
        var raw=t.text.DocumentRange.GetText(2049)??"";
        // RichEdit's UIA provider may include one trailing paragraph marker.
        return raw.EndsWith("\r",StringComparison.Ordinal)?raw.Substring(0,raw.Length-1):raw;
    }
    static readonly string[][] same_names={
        new[]{"0","nol","zero"},new[]{"1","satu","one"},new[]{"2","dua","two"},new[]{"3","tiga","three"},new[]{"4","empat","four"},new[]{"5","lima","five"},new[]{"6","enam","six"},new[]{"7","tujuh","seven"},new[]{"8","delapan","eight"},new[]{"9","sembilan","nine"},
        new[]{"x","*","kali","kalikan dengan","multiply by"},new[]{"+","tambah","plus"},new[]{"-","kurang","minus"},new[]{"/",":","bagi","bagi dengan","divide by"},new[]{"=","sama dengan","equals"},new[]{"koma","pemisah desimal","decimal separator"},new[]{"%","persen","percent"}
    };
    // The name people say is often shorter than the one in the window. It only counts when exactly one control fits,
    // and the card always shows the real name first.
    static Target[] Alike(Target[] items){
        var names=same_names.FirstOrDefault(set=>set.Any(n=>Eq(n,q.label)));
        if(names!=null){
            var hits=items.Where(c=>names.Any(n=>Eq(n,c.label))).ToArray();
            if(hits.Length>0)return hits;
        }
        if(q.label.Length<3)return new Target[0];
        var part=new Regex(@"(?<![\p{L}\d])"+Regex.Escape(q.label)+@"(?![\p{L}\d])",RegexOptions.IgnoreCase);
        return items.Where(c=>part.IsMatch(c.label)).ToArray();
    }
    static Target Find(List<Target> controls){
        if(q.action=="tab"){
            int index;
            if(!Int32.TryParse(q.label,out index)||index<1||index>controls.Count){reason="tab";return null;}
            var selected=controls[index-1];
            if(String.IsNullOrWhiteSpace(selected.label)||deny.IsMatch(selected.label)){reason="private";return null;}
            return selected;
        }
        var hits=controls.Where(c=>c.kind==q.action&&(Eq(c.label,q.label)||(q.action=="type"&&String.IsNullOrEmpty(q.label)))).ToArray();
        if(hits.Length==0&&!String.IsNullOrEmpty(q.label))hits=Alike(controls.Where(c=>c.kind==q.action).ToArray());
        if(hits.Length==0&&q.action=="click"&&q.label.Length>2&&kept.Any(k=>k.IndexOf(q.label,StringComparison.OrdinalIgnoreCase)>=0)){reason="unsafe";return null;}
        if(hits.Length!=1){reason=hits.Length==0?"control":"duplicate";return null;}
        return hits[0];
    }
    static bool FocusScope(Scope original){
        if(q.app=="chrome")return BringForward(original.handle);
        if(GetForegroundWindow()==original.handle)return true;
        SetForegroundWindow(original.handle);
        for(int i=0;i<8;i++){
            if(GetForegroundWindow()==original.handle)return true;
            Thread.Sleep(45);
        }
        return false;
    }
    static object Bounds(Target target){
        var rect=target.node.Current.BoundingRectangle;
        return new{x=rect.Left+rect.Width/2,y=rect.Top+rect.Height/2,width=rect.Width,height=rect.Height};
    }
    static void Execute(){
        q=json.Deserialize<Query>(Console.ReadLine());
        if(q!=null&&q.app=="chrome"&&q.action=="web"){
            ChromePage();
            return;
        }
        if(q!=null&&q.app=="chrome"&&q.action=="dashboard"){
            Reply(LocateDashboard());
            return;
        }
        if(q!=null&&q.action=="apps"){Reply(new{apps=Taskbar(false).Select(w=>w.Value).Distinct().Take(40).ToArray()});return;}
        if(q!=null&&q.action=="front"&&Regex.IsMatch(q.app??"",@"^[\p{L}0-9 ._-]{1,64}$")){Switch();return;}
        if(q!=null&&q.action=="keys"&&q.op=="sistem"){Keys();return;}
        if(q!=null&&new[]{"look","step","manage","keys"}.Contains(q.action)&&Regex.IsMatch(q.app??"",@"^[\p{L}0-9 ._-]{1,64}$")){
            if(blocked.IsMatch(q.app)&&q.action!="manage"){Reply(new{error="blocked"});return;}
            if(q.action=="look")Look();else if(q.action=="step")Step();else if(q.action=="keys")Keys();else Manage();
            return;
        }
        if(q!=null&&q.app=="chrome"&&q.action=="site"){SiteRead();return;}
        if(q!=null&&q.app=="chrome"&&q.action=="goto"){SiteGo();return;}
        if(q==null||!Regex.IsMatch(q.app,@"^[\p{L}0-9 ._-]{1,64}$")||!new[]{"list","type","click","scroll","tab"}.Contains(q.action))throw new ArgumentException();
        if(blocked.IsMatch(q.app)){Reply(new{error="blocked"});return;}
        var windows=Windows();
        if(windows.Count==0){Reply(new{error=reason,stage=q.fixturePid>0?fixtureState:null});return;}
        if(windows.Count>1){
            Reply(new{error="windows",windows=windows.Take(12).Select(w=>new{handle=w.handle.ToInt64(),host=w.host}).ToArray()});return;
        }
        var original=windows[0];
        if(q.action=="list"){
            if(!FocusScope(original)){Reply(new{error="foreground"});return;}
            var visible=Open(original.handle);
            if(visible==null||original.Identity!=visible.Identity){Reply(new{error="changed"});return;}
            original=visible;
        }
        var items=Controls(original);
        if(q.action=="list"){
            Reply(new{stamp=original.Stamp,host=original.host,handle=original.handle.ToInt64(),items=items.Take(60).Select(t=>new{
                kind=t.kind,label=t.label,point=Bounds(t),unique=items.Count(x=>x.kind==t.kind&&Eq(x.label,t.label))==1
            }).ToArray()});return;
        }
        var target=Find(items);
        if(target==null){Reply(new{error=reason});return;}
        if(q.action=="type"&&Read(target)!=""){Reply(new{error="occupied"});return;}
        if(q.action=="scroll"&&q.label!="atas"&&q.label!="bawah")throw new ArgumentException();
        if(q.action=="tab"&&target.tab.Current.IsSelected){
            if(!BringForward(original.handle)){Reply(new{error="foreground"});return;}
            if(!target.tab.Current.IsSelected){Reply(new{error="changed"});return;}
            Reply(new{selected=true});return;
        }
        Reply(new{stamp=original.Stamp,review=true,host=original.host,handle=original.handle.ToInt64(),label=target.label.Substring(0,Math.Min(120,target.label.Length)),
            point=Bounds(target)});
        string decision=Console.ReadLine();
        if(decision==null)return;
        string content=json.Deserialize<string>(decision);
        if(q.action=="type"&&(String.IsNullOrWhiteSpace(content)||content.Length>2000||content.Any(Char.IsControl)))throw new ArgumentException();
        if(q.action!="type"&&content!=q.action)return;
        if(!FocusScope(original)){Reply(new{error="foreground",stage=q.fixturePid>0?fixtureState:null});return;}
        var now=Open(original.handle);
        if(now==null||original.Identity!=now.Identity){Reply(new{error="changed"});return;}
        var found=Controls(now);
        var same=Find(found);
        if(same==null||target.key!=same.key||!Automation.Compare(target.node,same.node)){Reply(new{error="changed"});return;}
        if(GetForegroundWindow()!=now.handle){Reply(new{error="foreground"});return;}
        bool verified=false;
        if(q.action=="scroll"){
            double before=same.scroll.Current.VerticalScrollPercent;
            sent=true;
            same.scroll.Scroll(ScrollAmount.NoAmount,q.label=="bawah"?ScrollAmount.LargeIncrement:ScrollAmount.LargeDecrement);
            for(int i=0;i<8;i++){
                Thread.Sleep(100);
                double after=same.scroll.Current.VerticalScrollPercent;
                if(after>=0&&(q.label=="bawah"?after>before:after<before)){verified=true;break;}
            }
        }else if(q.action=="tab"){
            sent=true;
            same.tab.Select();
            for(int i=0;i<8;i++){
                Thread.Sleep(100);
                if(same.tab.Current.IsSelected){verified=true;break;}
            }
        }else if(q.action=="type"){
            if(Read(same)!=""){Reply(new{error="occupied"});return;}
            sent=true;
            if(same.value!=null)same.value.SetValue(content);
            else {
                IntPtr result;
                if(!IsChild(now.handle,same.edit))throw new InvalidOperationException();
                SendMessageTimeout(same.edit,0x00C2,new IntPtr(1),content,2,1200,out result);
            }
            for(int i=0;i<6;i++){
                Thread.Sleep(100);
                if(Read(same)==content){verified=true;break;}
            }
        }else{
            string before="",state="";
            bool steady=false;
            // A window that changes by itself, such as a clock, proves nothing.
            try{before=Shown(now);state=State(same.node);Thread.Sleep(120);steady=Shown(now)==before;}catch(Exception){}
            sent=true;
            Press(same);
            var limit=Stopwatch.StartNew();
            for(int i=0;i<12&&limit.ElapsedMilliseconds<3000;i++){
                Thread.Sleep(160);
                var next=Open(now.handle);
                if(next==null)continue;
                if(next.Identity!=now.Identity||!Controls(next).Any(c=>c.kind==same.kind&&Eq(c.label,same.label))){verified=true;break;}
                try{if(State(same.node)!=state||steady&&Shown(next)!=before){verified=true;break;}}catch(ElementNotAvailableException){verified=true;break;}
            }
        }
        Reply(new{sent=true,verified=verified});
    }
    [MTAThread]
    static void Main(){
        Console.InputEncoding=new UTF8Encoding(false);
        Console.OutputEncoding=new UTF8Encoding(false);
        try{Execute();}catch(Exception){if(sent)Reply(new{sent=true,verified=false});else Reply(new{error="changed"});}
    }
}
