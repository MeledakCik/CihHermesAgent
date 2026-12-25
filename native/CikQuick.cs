using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// One quick Windows action per process: sound, screen light, media keys, lock, sleep or a screenshot.
// No network, no clipboard, no keystrokes other than the media keys it is asked for.
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumerator {}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int mask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
    int Activate(ref Guid iid, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object value);
}

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr notify);
    int UnregisterControlChangeNotify(IntPtr notify);
    int GetChannelCount(out int count);
    int SetMasterVolumeLevel(float level, ref Guid context);
    int SetMasterVolumeLevelScalar(float level, ref Guid context);
    int GetMasterVolumeLevel(out float level);
    int GetMasterVolumeLevelScalar(out float level);
    int SetChannelVolumeLevel(uint channel, float level, ref Guid context);
    int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);
    int GetChannelVolumeLevel(uint channel, out float level);
    int GetChannelVolumeLevelScalar(uint channel, out float level);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}

// Focus Assist has no public API. This is the interface that the Windows Settings page itself uses.
[ComImport, Guid("F53321FA-34F8-4B7F-B9A3-361877CB94CF")]
class QuietHours {}

[Guid("6BFF4732-81EC-4FFB-AE67-B6C1BC29631F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IQuietHours {
    [PreserveSig] int GetProfile([MarshalAs(UnmanagedType.LPWStr)] out string profile);
    [PreserveSig] int SetProfile([MarshalAs(UnmanagedType.LPWStr)] string profile);
}

static class CikQuick {
    delegate bool WindowCallback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowCallback callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] static extern bool LockWorkStation();
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("powrprof.dll")] static extern bool SetSuspendState(bool hibernate, bool force, bool disableWake);

    static int Main(string[] args) {
        try {
            if (args.Length == 0) throw new ArgumentException("missing action");
            switch (args[0]) {
                case "volume": return Volume(args);
                case "brightness": return Brightness(args);
                case "media": return Media(args);
                case "lock": return LockWorkStation() ? Reply("{\"ok\":true}") : Fail("lock");
                case "sleep": return SetSuspendState(false, false, false) ? Reply("{\"ok\":true}") : Fail("sleep");
                case "screenshot": return Screenshot(args);
                case "quiet": return Quiet(args);
                case "editors": return Editors();
                case "occupied": return Occupied();
            }
            return Fail("unknown");
        } catch (Exception error) {
            return Fail(error.GetType().Name);
        }
    }

    static int Reply(string json) { Console.Out.Write(json); return 0; }
    static int Fail(string code) { Console.Out.Write("{\"ok\":false,\"error\":\"" + code + "\"}"); return 1; }
    static int Number(string[] args, int index) {
        int value;
        if (args.Length <= index || !int.TryParse(args[index], NumberStyles.Integer, CultureInfo.InvariantCulture, out value)) throw new ArgumentException("number");
        return Math.Max(0, Math.Min(100, value));
    }

    static IAudioEndpointVolume Endpoint() {
        var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumerator();
        IMMDevice device;
        Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
        var iid = typeof(IAudioEndpointVolume).GUID;
        object value;
        Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out value));
        return (IAudioEndpointVolume)value;
    }

    static int Volume(string[] args) {
        var endpoint = Endpoint();
        var context = Guid.Empty;
        float level;
        bool muted;
        Marshal.ThrowExceptionForHR(endpoint.GetMasterVolumeLevelScalar(out level));
        int current = (int)Math.Round(level * 100);
        string mode = args.Length > 1 ? args[1] : "get";
        int next = current;
        if (mode == "set") next = Number(args, 2);
        else if (mode == "up") next = Math.Min(100, current + Number(args, 2));
        else if (mode == "down") next = Math.Max(0, current - Number(args, 2));
        if (mode == "mute" || mode == "unmute") Marshal.ThrowExceptionForHR(endpoint.SetMute(mode == "mute", ref context));
        else if (mode != "get") {
            Marshal.ThrowExceptionForHR(endpoint.SetMasterVolumeLevelScalar(next / 100f, ref context));
            if (next > 0) Marshal.ThrowExceptionForHR(endpoint.SetMute(false, ref context));
        }
        Marshal.ThrowExceptionForHR(endpoint.GetMute(out muted));
        return Reply("{\"ok\":true,\"level\":" + next + ",\"muted\":" + (muted ? "true" : "false") + "}");
    }

    static int Brightness(string[] args) {
        int current = -1;
        using (var search = new ManagementObjectSearcher("root\\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness"))
            foreach (ManagementObject row in search.Get()) { current = Convert.ToInt32(row["CurrentBrightness"]); break; }
        if (current < 0) return Fail("unsupported");
        string mode = args.Length > 1 ? args[1] : "get";
        int next = current;
        if (mode == "set") next = Number(args, 2);
        else if (mode == "up") next = Math.Min(100, current + Number(args, 2));
        else if (mode == "down") next = Math.Max(0, current - Number(args, 2));
        if (mode != "get") {
            bool changed = false;
            using (var search = new ManagementObjectSearcher("root\\WMI", "SELECT * FROM WmiMonitorBrightnessMethods"))
                foreach (ManagementObject row in search.Get()) { row.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)next }); changed = true; }
            if (!changed) return Fail("unsupported");
        }
        return Reply("{\"ok\":true,\"level\":" + next + "}");
    }

    static int Quiet(string[] args) {
        var settings = (IQuietHours)new QuietHours();
        string mode = args.Length > 1 ? args[1] : "get", profile;
        if (mode == "on" || mode == "off") Marshal.ThrowExceptionForHR(settings.SetProfile("Microsoft.QuietHoursProfile." + (mode == "on" ? "PriorityOnly" : "Unrestricted")));
        Marshal.ThrowExceptionForHR(settings.GetProfile(out profile));
        return Reply("{\"ok\":true,\"on\":" + (profile != null && !profile.EndsWith("Unrestricted") ? "true" : "false") + "}");
    }

    // Is a full screen game, film or presentation in front? Windows tells this itself. No window is read.
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    static int Occupied() {
        int state;
        Marshal.ThrowExceptionForHR(SHQueryUserNotificationState(out state));
        return Reply("{\"ok\":true,\"busy\":" + (state == 2 || state == 3 || state == 4 ? "true" : "false") + "}");
    }

    // Window titles of code editors only. Other programs are never read.
    static int Editors() {
        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Code", "Code - Insiders", "Cursor", "Windsurf", "VSCodium", "devenv", "idea64", "studio64", "pycharm64", "webstorm64", "phpstorm64", "rider64", "goland64", "clion64", "sublime_text" };
        var names = new Dictionary<uint, string>();
        foreach (var process in Process.GetProcesses()) if (known.Contains(process.ProcessName)) names[(uint)process.Id] = process.ProcessName;
        var rows = new List<object>();
        var front = GetForegroundWindow();
        EnumWindows((window, data) => {
            uint id;
            string name;
            GetWindowThreadProcessId(window, out id);
            if (!names.TryGetValue(id, out name) || !IsWindowVisible(window)) return true;
            var text = new StringBuilder(400);
            if (GetWindowText(window, text, text.Capacity) > 0) rows.Add(new { app = name, title = text.ToString(), front = window == front });
            return rows.Count < 20;
        }, IntPtr.Zero);
        Console.OutputEncoding = new UTF8Encoding(false);
        return Reply(new JavaScriptSerializer().Serialize(new { ok = true, windows = rows }));
    }

    static int Media(string[] args) {
        byte key;
        switch (args.Length > 1 ? args[1] : "") {
            case "play": key = 0xB3; break;
            case "next": key = 0xB0; break;
            case "previous": key = 0xB1; break;
            case "stop": key = 0xB2; break;
            default: return Fail("unknown");
        }
        keybd_event(key, 0, 1, UIntPtr.Zero);
        keybd_event(key, 0, 3, UIntPtr.Zero);
        return Reply("{\"ok\":true}");
    }

    static int Screenshot(string[] args) {
        if (args.Length < 2 || !args[1].EndsWith(".png", StringComparison.OrdinalIgnoreCase)) return Fail("path");
        SetProcessDPIAware();
        var area = SystemInformation.VirtualScreen;
        using (var image = new Bitmap(area.Width, area.Height, PixelFormat.Format32bppArgb))
        using (var canvas = Graphics.FromImage(image)) {
            canvas.CopyFromScreen(area.Left, area.Top, 0, 0, area.Size, CopyPixelOperation.SourceCopy);
            image.Save(args[1], ImageFormat.Png);
        }
        return Reply("{\"ok\":true,\"width\":" + area.Width + ",\"height\":" + area.Height + "}");
    }
}
