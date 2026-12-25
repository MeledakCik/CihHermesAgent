using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

// Reads one whole web page in Chrome, also the part below the fold, with the address of every link, and goes to another
// page of the same site. Only for a task the person allowed on that site. Nothing is pressed inside a page here.
static partial class CikControls {
    // What asks, changes or ends something by its address alone. The same list stands in site-survey.cjs.
    static readonly Regex unsafeAddress=new Regex(@"log-?(in|out)|sign-?(in|out|up)|oauth|authoriz|password|checkout|payment|billing|delete|remove|hapus|unsubscribe|unenrol|enrol|startattempt|processattempt|sesskey|token=|submit|editsubmission|upload|\bedit(=|\b)|mark(as|all)|toggle|mod\/lesson\/(view|continue)|download|forcedownload|pluginfile|confirm",RegexOptions.IgnoreCase);
    static bool PageAddress(string raw,out Uri uri){
        return Uri.TryCreate(raw,UriKind.Absolute,out uri)&&uri.UserInfo==""&&(uri.Scheme=="https"||uri.Scheme=="http"&&uri.IsLoopback);
    }
    static bool Inner(AutomationElement doc,AutomationElement root){
        for(var up=TreeWalker.ControlViewWalker.GetParent(doc);up!=null&&!Automation.Compare(up,root);up=TreeWalker.ControlViewWalker.GetParent(up))
            if(up.Current.ControlType==ControlType.Document)return true;
        return false;
    }
    sealed class Reading {public StringBuilder text=new StringBuilder();public List<object> links=new List<object>();public int nodes;public bool cut;public string last="";}
    static void Say(Reading r,string s,string before){
        s=Clean(s);
        if(s.Length==0)return;
        if(r.text.Length+s.Length>60000){r.cut=true;return;}
        if(r.text.Length>0)r.text.Append(before);
        r.text.Append(s);
    }
    // Icon fonts put characters from the private area in names. They mean nothing in a sentence.
    static string Clean(string s){return Regex.Replace(Regex.Replace(s??"",@"[\ue000-\uf8ff\u200b-\u200f\u202a-\u202e\u2066-\u2069]"," "),@"\s+"," ").Trim();}
    static void Walk(AutomationElement e,Reading r,int depth,bool named){
        if(++r.nodes>9000||depth>90){r.cut=true;return;}
        var c=e.Cached;var type=c.ControlType;
        if(c.IsPassword)return;
        string name=c.Name??"";
        // A new line for every block, a bar between the cells of a table row.
        bool cell=type==ControlType.DataItem||type==ControlType.HeaderItem;
        string mark=cell||type==ControlType.Text||type==ControlType.Hyperlink?" | ":"\n";
        if(type==ControlType.Edit||type==ControlType.ComboBox)return;
        if(type==ControlType.Hyperlink){
            object to=e.GetCachedPropertyValue(ValuePattern.ValueProperty,true);
            string label=Clean(name);
            Uri uri;
            if(label!=""&&to is string&&PageAddress((string)to,out uri)&&r.links.Count<700)r.links.Add(new{label=Short(label,160),url=uri.AbsoluteUri});
            Say(r,label,mark);
            return;
        }
        if(type==ControlType.Button||type==ControlType.MenuItem||type==ControlType.TabItem){Say(r,name,mark);return;}
        // Chrome gives a notice (role=alert) as a text without a name; its sentence is in the parts below it.
        if(type==ControlType.Text&&(Clean(name)!=""||e.CachedChildren.Count==0)){Say(r,name,mark);return;}
        int from=r.text.Length;
        // The first cell of a row starts a line, so a due date stays with its own task.
        if(cell)cell=!object.Equals(e.GetCachedPropertyValue(GridItemPattern.ColumnProperty,true),0);
        if(!cell&&r.text.Length>0&&r.text[r.text.Length-1]!='\n'&&depth>0)r.text.Append('\n');
        foreach(AutomationElement child in e.CachedChildren)Walk(child,r,depth+1,named);
        // Some pictures and headings only have a name.
        if(r.text.ToString(from,r.text.Length-from).Trim()==""&&type!=ControlType.Document&&type!=ControlType.Image)Say(r,Short(name,200),mark);
    }
    static Scope Site(){
        foreach(var row in Taskbar(true)){
            if(q.hwnd!=0&&row.Key.ToInt64()!=q.hwnd)continue;
            if(IsIconic(row.Key)){ShowWindowAsync(row.Key,4);Thread.Sleep(450);}
            try{var s=Open(row.Key);if(s!=null)return s;}catch(ElementNotAvailableException){}
        }
        return null;
    }
    static void SiteRead(){
        var s=Site();
        if(s==null){Reply(new{error=reason});return;}
        var request=new CacheRequest{TreeScope=TreeScope.Subtree,TreeFilter=Automation.ControlViewCondition};
        foreach(var p in new[]{AutomationElement.NameProperty,AutomationElement.ControlTypeProperty,AutomationElement.IsPasswordProperty,ValuePattern.ValueProperty,GridItemPattern.ColumnProperty})request.Add(p);
        var r=new Reading();
        Walk(s.root.GetUpdatedCache(request),r,0,false);
        // The person may have changed the tab while this was read.
        var now=Open(s.handle);
        if(now==null||now.url!=s.url||now.document!=s.document){Reply(new{error="changed"});return;}
        Reply(new{handle=s.handle.ToInt64(),surface=s.Stamp,url=s.url,host=s.host,title=Clean(TitleOf(s.handle)),text=Regex.Replace(r.text.ToString(),@"\s*\n[\s|]*","\n").Trim(),links=r.links.ToArray(),cut=r.cut});
    }
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    static void SiteGo(){
        Uri to;
        if(q.hwnd==0||String.IsNullOrEmpty(q.host)||!PageAddress(q.text,out to)||!Eq(to.Authority,q.host)||unsafeAddress.IsMatch(to.PathAndQuery)){Reply(new{error="unsafe"});return;}
        var s=Site();
        if(s==null){Reply(new{error=reason});return;}
        if(!String.IsNullOrEmpty(q.surface)&&q.surface!=s.Stamp){Reply(new{error="changed"});return;}
        var top=AutomationElement.FromHandle(s.handle);
        AutomationElement bar=null;
        foreach(AutomationElement e in top.FindAll(TreeScope.Descendants,TypeOf(ControlType.Edit))){
            if(Inner(e,top))continue;
            if(!Regex.IsMatch(e.Current.ClassName??"","Omnibox",RegexOptions.IgnoreCase))continue;
            bar=e;break;
        }
        var value=bar==null?null:Pattern<ValuePattern>(bar,ValuePattern.Pattern);
        if(value==null||value.Current.IsReadOnly){Reply(new{error="control"});return;}
        // Chrome comes forward when its address bar is filled. A game or video over the whole screen is left alone,
        // and any other window gets its place back at once.
        int screen;
        var front=GetForegroundWindow();
        if(front!=s.handle&&SHQueryUserNotificationState(out screen)==0&&screen==3){Reply(new{error="fullscreen"});return;}
        sent=true;
        value.SetValue(to.AbsoluteUri);
        // A key the person pressed in that moment may have landed in the address. Then nothing is opened.
        bool same=value.Current.Value==to.AbsoluteUri||to.AbsoluteUri.EndsWith("://"+value.Current.Value)||to.AbsoluteUri.EndsWith(value.Current.Value)&&value.Current.Value.StartsWith(to.Authority);
        if(same){
            PostMessage(s.handle,0x0100,new IntPtr(13),new IntPtr(0x1C0001));
            PostMessage(s.handle,0x0101,new IntPtr(13),new IntPtr(unchecked((int)0xC01C0001)));
        }
        if(front!=s.handle&&front!=IntPtr.Zero){Thread.Sleep(30);try{AutomationElement.FromHandle(front).SetFocus();}catch(Exception){}}
        if(same)Reply(new{sent=true});else Reply(new{error="typed"});
    }
}
