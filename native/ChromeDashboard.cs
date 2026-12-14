using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

static partial class CikControls {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd, int command);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr hwnd);

    static bool ChromeWindow(IntPtr h) {
        if(!IsWindowVisible(h))return false;
        int pid;
        GetWindowThreadProcessId(h,out pid);
        using(var p=Process.GetProcessById(pid))
            return Eq(p.ProcessName,"chrome") && p.SessionId==sessionId &&
                AutomationElement.FromHandle(h).Current.ClassName=="Chrome_WidgetWin_1";
    }
    static bool WaitForChrome(IntPtr h,int attempts) {
        for(int i=0;i<attempts;i++){
            if(GetForegroundWindow()==h && !IsIconic(h))return true;
            Thread.Sleep(40);
        }
        return GetForegroundWindow()==h && !IsIconic(h);
    }
    static bool BringForward(IntPtr h) {
        fixtureState="window";
        if(!ChromeWindow(h))return false;
        if(IsIconic(h)){
            ShowWindowAsync(h,9);
            for(int i=0;i<12 && IsIconic(h);i++)Thread.Sleep(40);
        }
        if(WaitForChrome(h,0))return true;
        fixtureState="foreground";
        SetForegroundWindow(h);
        if(WaitForChrome(h,8))return true;
        // A newly created Chrome window can still be finishing activation. Use only
        // the verified window and its selected browser tab, never a page control.
        if(!ChromeWindow(h))return false;
        ShowWindowAsync(h,5);
        BringWindowToTop(h);
        if(WaitForChrome(h,8))return true;
        var root=AutomationElement.FromHandle(h);
        try{root.SetFocus();}catch(InvalidOperationException){}
        if(WaitForChrome(h,5))return true;
        foreach(AutomationElement tab in root.FindAll(TreeScope.Descendants,TypeOf(ControlType.TabItem))){
            if(!InBrowserChrome(tab,root)||!tab.Current.IsKeyboardFocusable)continue;
            var pattern=Pattern<SelectionItemPattern>(tab,SelectionItemPattern.Pattern);
            if(pattern==null || !pattern.Current.IsSelected)continue;
            try{tab.SetFocus();}catch(InvalidOperationException){}
            break;
        }
        return WaitForChrome(h,8);
    }

    // The page cannot supply browser tab controls. Ignore web ARIA tabs and nested documents.
    static bool InBrowserChrome(AutomationElement el,AutomationElement root) {
        var walker=TreeWalker.ControlViewWalker;
        for(var p=walker.GetParent(el);p!=null;p=walker.GetParent(p)){
            if(Automation.Compare(p,root))return true;
            if(p.Current.ControlType==ControlType.Document)return false;
        }
        return false;
    }
    static string TargetState(AutomationElement root) {
        AutomationElement ignored;
        return TargetState(root,out ignored);
    }
    static string TargetState(AutomationElement root,out AutomationElement selected) {
        if(q.action=="web")return PageState(root,out selected);
        selected=null;
        foreach(AutomationElement doc in root.FindAll(TreeScope.Descendants,TypeOf(ControlType.Document))){
            if(!InBrowserChrome(doc,root))continue;
            var location=Pattern<ValuePattern>(doc,ValuePattern.Pattern);
            Uri url;
            if(location==null || !Uri.TryCreate(location.Current.Value,UriKind.Absolute,out url))continue;
            if(url.Scheme!="https" || !url.IsDefaultPort || url.UserInfo!="" || url.Host!="lms.unikom.ac.id")continue;
            if(url.AbsolutePath=="/my/"){selected=doc;return "dashboard";}
            if(url.AbsolutePath=="/login/index.php")return "out";
        }
        return "missing";
    }
    // Tie the next, read-only probe to this exact window and document. Never store this in a chat.
    static object LocateDashboard(){
        IntPtr h;
        var state=FocusTab(out h);
        if(state!="dashboard")return new{state};
        AutomationElement doc;
        if(h==IntPtr.Zero || !ChromeWindow(h) ||
            TargetState(AutomationElement.FromHandle(h),out doc)!="dashboard" || GetForegroundWindow()!=h)
            return new{state="changed"};
        return new{state,handle=h.ToInt64(),document=Id(doc)};
    }
    sealed class ChromeTab {
        public IntPtr handle;
        public SelectionItemPattern tab,previous;
        public bool specific;
    }
    static void CollectTabs(IntPtr h,List<ChromeTab> candidates) {
        var root=AutomationElement.FromHandle(h);
        SelectionItemPattern selected=null;
        var hits=new List<ChromeTab>();
        foreach(AutomationElement tab in root.FindAll(TreeScope.Descendants,TypeOf(ControlType.TabItem))){
            if(!tab.Current.IsEnabled || !InBrowserChrome(tab,root))continue;
            var pattern=Pattern<SelectionItemPattern>(tab,SelectionItemPattern.Pattern);
            if(pattern==null)continue;
            if(pattern.Current.IsSelected){selected=pattern;continue;}
            // A title is only a candidate. No content is read until the origin and path match.
            var text=Regex.Replace(Name(tab),@"\s+[-–]\s+(?:Penggunaan memori|Memory usage)\b.*$","",RegexOptions.IgnoreCase);
            if(q.action=="web"){
                int score=SiteMatch(text);
                if(score>0)hits.Add(new ChromeTab{handle=h,tab=pattern,specific=score==2});
                continue;
            }
            bool specific=Regex.IsMatch(text,@"\b(?:lms\.unikom\.ac\.id|lms\s+unikom)\b",RegexOptions.IgnoreCase);
            if(!Regex.IsMatch(text,@"^(?:Dashboard|Dasbor|Beranda saya)(?:\s*[-|:–]\s*.*)?$",RegexOptions.IgnoreCase)
                && !(specific&&Regex.IsMatch(text,@"\b(?:Dashboard|Dasbor|Beranda saya)\b",RegexOptions.IgnoreCase)))continue;
            hits.Add(new ChromeTab{handle=h,tab=pattern,specific=specific||Regex.IsMatch(text,@"\bunikom\b",RegexOptions.IgnoreCase)});
        }
        if(selected!=null)foreach(var hit in hits){hit.previous=selected;candidates.Add(hit);}
    }
    static string FocusTab(out IntPtr target) {
        target=IntPtr.Zero;
        var handles=new List<IntPtr>();
        EnumWindows((h,unused)=>{if(IsWindowVisible(h))handles.Add(h);return true;},IntPtr.Zero);
        var windows=new List<IntPtr>();
        var matches=new List<IntPtr>();
        string wanted=q.action=="web"?"page":"dashboard";
        bool current=q.action=="web"&&String.IsNullOrEmpty(q.host);
        var logins=new List<IntPtr>();
        foreach(var h in handles){
            try {
                if(!ChromeWindow(h))continue;
                windows.Add(h);
                if(current)continue;
                var state=TargetState(AutomationElement.FromHandle(h));
                if(state==wanted)matches.Add(h);
                if(state=="out")logins.Add(h);
            }catch(ElementNotAvailableException){}catch(ArgumentException){}catch(InvalidOperationException){}
        }
        if(current){
            if(windows.Count==0)return "missing";
            // EnumWindows gives z-order. Never skip a protected front tab to read another window.
            var front=windows.FirstOrDefault(h=>!IsIconic(h));
            matches.Add(front==IntPtr.Zero?windows[0]:front);
        }
        if(matches.Count>1)return "ambiguous";
        if(matches.Count==1){
            var h=matches[0];
            target=h;
            AutomationElement initial;
            if(TargetState(AutomationElement.FromHandle(h),out initial)!=wanted)return current?"private":"changed";
            string id=Id(initial);
            if(!BringForward(h))return "manual";
            AutomationElement actual;
            return TargetState(AutomationElement.FromHandle(h),out actual)==wanted && Id(actual)==id?wanted:"changed";
        }
        var candidates=new List<ChromeTab>();
        foreach(var h in windows){
            try {CollectTabs(h,candidates);}catch(ElementNotAvailableException){}catch(InvalidOperationException){}
        }
        if(candidates.Any(c=>c.specific))candidates=candidates.Where(c=>c.specific).ToList();
        if(candidates.Count>1)return "ambiguous";
        if(candidates.Count==0){
            if(logins.Count>1)return "ambiguous";
            if(logins.Count==1)return BringForward(logins[0])?"out":"manual";
            return "missing";
        }
        var candidate=candidates[0];
        target=candidate.handle;
        bool matched=false;
        try{
            if(!candidate.previous.Current.IsSelected)return "changed";
            candidate.tab.Select();
            for(int i=0;i<14;i++){
                Thread.Sleep(90);
                if(!candidate.tab.Current.IsSelected)return "changed";
                var state=TargetState(AutomationElement.FromHandle(candidate.handle));
                if(state=="missing")continue;
                if(!BringForward(candidate.handle))return "manual";
                if(!candidate.tab.Current.IsSelected || TargetState(AutomationElement.FromHandle(candidate.handle))!=state)return "changed";
                matched=true;
                return state;
            }
            return "mismatch";
        }finally{
            if(!matched && candidate.tab.Current.IsSelected)candidate.previous.Select();
        }
    }
}
