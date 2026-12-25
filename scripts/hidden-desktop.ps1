# Runs one command on a Windows desktop of its own, so its windows never show, take the focus or receive the person's keys.
# powershell -File scripts/hidden-desktop.ps1 "node scripts/exercise-google-chrome.cjs result.txt 3" 100
param([string]$Command,[int]$Seconds=100)
Add-Type @"
using System;using System.Runtime.InteropServices;
public static class HiddenDesktop{
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct SI{public int cb;public string r;public string desktop;public string title;public int x,y,w,h,cx,cy,fill,flags;public short show,r2;public IntPtr r3,i,o,e;}
 [StructLayout(LayoutKind.Sequential)] struct PI{public IntPtr process,thread;public int pid,tid;}
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateDesktop(string n,IntPtr d,IntPtr m,int f,uint a,IntPtr s);
 [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr d);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcess(string a,string c,IntPtr p,IntPtr t,bool i,uint f,IntPtr e,string d,ref SI s,out PI o);
 [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h,uint ms);
 public static int Run(string command,string folder,int seconds,out bool ended){
  string name="CikUji"+Guid.NewGuid().ToString("N").Substring(0,8);
  IntPtr d=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x10000000,IntPtr.Zero);
  if(d==IntPtr.Zero)throw new System.ComponentModel.Win32Exception();
  var s=new SI();s.cb=Marshal.SizeOf(s);s.desktop="WinSta0\\"+name;PI p;
  if(!CreateProcess(null,command,IntPtr.Zero,IntPtr.Zero,false,0x08000000,IntPtr.Zero,folder,ref s,out p))throw new System.ComponentModel.Win32Exception();
  ended=WaitForSingleObject(p.process,(uint)seconds*1000)==0;CloseDesktop(d);return p.pid;
 }}
"@
$ended=$false
$id=[HiddenDesktop]::Run($Command,(Get-Location).Path,$Seconds,[ref]$ended)
if(-not $ended){& taskkill /PID $id /T /F | Out-Null;'Waktu habis'}
