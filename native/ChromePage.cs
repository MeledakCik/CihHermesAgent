using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows.Automation;

// Read only the visible text of one verified Chrome page. No automation of the address bar,
// page scripts, browser storage, form values, page source or network requests.
static partial class CikControls {
    static int SiteMatch(string title) {
        var host=q.host.Split(':')[0];
        if(Regex.IsMatch(title,@"(?<![\w.-])"+Regex.Escape(host)+@"(?![\w.-])",RegexOptions.IgnoreCase))return 2;
        var words=host.Split('.').ToList();
        words.RemoveAt(words.Count-1);
        if(host=="mail.google.com")words.Add("gmail");
        foreach(var word in words){
            if(word.Length<3 || Regex.IsMatch(word,"^(www|app|web|mail|login|auth|account|portal|cloud|localhost)$"))continue;
            if(Regex.IsMatch(title,@"(?<!\w)"+Regex.Escape(word)+@"(?!\w)",RegexOptions.IgnoreCase))return 1;
        }
        return 0;
    }
    static Uri PageUrl(AutomationElement doc) {
        var pattern=Pattern<ValuePattern>(doc,ValuePattern.Pattern);
        Uri url;
        if(pattern==null || !Uri.TryCreate(pattern.Current.Value,UriKind.Absolute,out url) ||
           url.Scheme!="https" || url.UserInfo!="" || String.IsNullOrEmpty(url.Host))return null;
        if(!String.IsNullOrEmpty(q.host) && !Eq(url.Authority,q.host))return null;
        if(!String.IsNullOrEmpty(q.label) && url.AbsolutePath!=q.label)return null;
        return url;
    }
    static string PageState(AutomationElement root,out AutomationElement doc) {
        doc=null;
        foreach(AutomationElement el in root.FindAll(TreeScope.Descendants,TypeOf(ControlType.Document))){
            if(!InBrowserChrome(el,root))continue;
            if(doc!=null)return "missing";
            doc=el;
        }
        return doc!=null&&PageUrl(doc)!=null?"page":"missing";
    }
    static bool SensitivePage(AutomationElement doc,Uri url){
        if(Regex.IsMatch(Uri.UnescapeDataString(url.Host+url.PathAndQuery+url.Fragment),
            @"(?:^|[./?&#=_-])(?:login|log-in|sign-?in|auth|oauth2?|account[s]?|passwords?|otp|verify|token|api[-_]?keys?|payment[s]?|billing|checkout|banking|vault|authorize|two-factor)(?:$|[./?&#=_-])",RegexOptions.IgnoreCase))return true;
        return doc.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.IsPasswordProperty,true))!=null;
    }
    static bool IsTextRow(AutomationElement row,AutomationElement doc){
        var walker=TreeWalker.ControlViewWalker;
        for(var p=walker.GetParent(row);p!=null;p=walker.GetParent(p)){
            if(Automation.Compare(p,doc))return true;
            var type=p.Current.ControlType;
            if(type==ControlType.Edit||type==ControlType.ComboBox||type==ControlType.Document||type==ControlType.Button||
                type==ControlType.Menu||type==ControlType.ToolBar||p.Current.IsPassword)return false;
        }
        return false;
    }
    static List<string> VisibleLines(AutomationElement doc){
        var lines=new List<string>();
        var region=doc.Current.BoundingRectangle;
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var types=new OrCondition(TypeOf(ControlType.Text),TypeOf(ControlType.Hyperlink));
        int inspected=0;
        foreach(AutomationElement row in doc.FindAll(TreeScope.Descendants,types)){
            if(++inspected>500 || lines.Count>=80)break;
            if(!Visible(row)||!region.IntersectsWith(row.Current.BoundingRectangle)||row.Current.IsPassword||!IsTextRow(row,doc))continue;
            var text=Name(row);
            if(text.Length<3 || !seen.Add(text))continue;
            lines.Add(text.Substring(0,Math.Min(360,text.Length)));
        }
        return lines;
    }
    static bool PageUnchanged(IntPtr handle,AutomationElement doc,Uri url){
        AutomationElement current;
        return GetForegroundWindow()==handle && ChromeWindow(handle) &&
            PageState(AutomationElement.FromHandle(handle),out current)=="page" &&
            Automation.Compare(current,doc) && PageUrl(current).AbsoluteUri==url.AbsoluteUri;
    }
    static void ChromePage(){
        IntPtr h;
        var state=FocusTab(out h);
        if(state!="page"){Reply(new{state});return;}
        AutomationElement doc;
        if(GetForegroundWindow()!=h || PageState(AutomationElement.FromHandle(h),out doc)!="page"){
            Reply(new{state="changed"});return;
        }
        var url=PageUrl(doc);
        if(url==null){Reply(new{state="changed"});return;}
        Reply(new{state="page",host=url.Authority});
        if(Console.ReadLine()!="\"read\"")return;
        if(!PageUnchanged(h,doc,url)){Reply(new{state="changed"});return;}
        if(SensitivePage(doc,url)){Reply(new{state="private"});return;}
        var lines=VisibleLines(doc);
        if(!PageUnchanged(h,doc,url)||SensitivePage(doc,url)){Reply(new{state="changed"});return;}
        Reply(new{state="read",host=url.Authority,lines});
    }
}
