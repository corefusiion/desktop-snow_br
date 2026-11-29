// Помощник: следи позициите на прозорците, курсора и клавишите.
// Пише по един JSON ред на всеки ~33 ms в stdout.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

class Helper
{
    delegate bool EnumProc(IntPtr h, IntPtr l);

    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }

    const int GWL_EXSTYLE = -20;
    const int WS_EX_TOOLWINDOW = 0x80;
    const int WS_EX_NOACTIVATE = 0x08000000;
    const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    const int DWMWA_CLOAKED = 14;

    static uint ownPid;
    static StringBuilder sb = new StringBuilder(4096);
    static StringBuilder cls = new StringBuilder(256);
    static bool first;

    static bool OnWindow(IntPtr h, IntPtr l)
    {
        if (!IsWindowVisible(h) || IsIconic(h)) return true;
        uint pid; GetWindowThreadProcessId(h, out pid);
        if (pid == ownPid) return true;

        cls.Clear(); GetClassName(h, cls, 256);
        string c = cls.ToString();
        bool taskbar = c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd";
        if (c == "Progman" || c == "WorkerW") return true;

        int ex = GetWindowLong(h, GWL_EXSTYLE);
        if (!taskbar)
        {
            if ((ex & WS_EX_TOOLWINDOW) != 0) return true;
            if ((ex & WS_EX_NOACTIVATE) != 0) return true;
            if (GetWindowTextLength(h) == 0) return true;
            int cloaked;
            if (DwmGetWindowAttribute(h, DWMWA_CLOAKED, out cloaked, 4) == 0 && cloaked != 0) return true;
        }

        RECT r;
        if (DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, out r, 16) != 0) GetWindowRect(h, out r);
        if (r.R - r.L < 60 || r.B - r.T < 30) return true;

        if (!first) sb.Append(',');
        first = false;
        sb.Append('[').Append(h.ToInt64()).Append(',').Append(r.L).Append(',').Append(r.T).Append(',')
          .Append(r.R).Append(',').Append(r.B).Append(',').Append(taskbar ? 1 : 0).Append(']');
        return true;
    }

    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        ownPid = args.Length > 0 ? uint.Parse(args[0]) : 0;
        int parentPid = args.Length > 1 ? int.Parse(args[1]) : 0;
        EnumProc proc = OnWindow;
        var watch = Stopwatch.StartNew();
        var stdout = Console.Out;

        while (true)
        {
            if (parentPid != 0 && watch.ElapsedMilliseconds > 1000)
            {
                watch.Restart();
                try { if (Process.GetProcessById(parentPid).HasExited) return; } catch { return; }
            }

            sb.Clear();
            sb.Append("{\"w\":[");
            first = true;
            EnumWindows(proc, IntPtr.Zero);
            sb.Append("]");

            bool ctrl = (GetAsyncKeyState(0x11) & 0x8000) != 0;
            bool lmb = (GetAsyncKeyState(0x01) & 0x8000) != 0;
            sb.Append(",\"k\":").Append(ctrl ? 1 : 0).Append(",\"m\":").Append(lmb ? 1 : 0);

            // Полноекранно приложение на преден план (игра, видео)?
            IntPtr fg = GetForegroundWindow();
            if (fg != IntPtr.Zero)
            {
                cls.Clear(); GetClassName(fg, cls, 256);
                string c = cls.ToString();
                if (c != "Progman" && c != "WorkerW" && c != "Shell_TrayWnd")
                {
                    RECT r; GetWindowRect(fg, out r);
                    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                    if (GetMonitorInfo(MonitorFromWindow(fg, 2), ref mi) &&
                        r.L <= mi.rcMonitor.L && r.T <= mi.rcMonitor.T && r.R >= mi.rcMonitor.R && r.B >= mi.rcMonitor.B)
                    {
                        sb.Append(",\"fs\":[").Append(mi.rcMonitor.L).Append(',').Append(mi.rcMonitor.T).Append(',')
                          .Append(mi.rcMonitor.R).Append(',').Append(mi.rcMonitor.B).Append(']');
                    }
                }
            }
            sb.Append('}');

            try { stdout.WriteLine(sb.ToString()); stdout.Flush(); }
            catch { return; }
            Thread.Sleep(33);
        }
    }
}
