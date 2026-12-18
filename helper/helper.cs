// Snejinka Helper: monitora janelas visíveis, velocidade/aceleração, tela cheia, energia e pastas/ícones do Desktop.
// Emite uma linha JSON no stdout a cada ~33 ms.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Automation;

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
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string clsName, string winName);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr childAfter, string clsName, string winName);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS sps);

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
    [StructLayout(LayoutKind.Sequential)]
    struct SYSTEM_POWER_STATUS
    {
        public byte ACLineStatus;
        public byte BatteryFlag;
        public byte BatteryLifePercent;
        public byte SystemStatusFlag;
        public int BatteryLifeTime;
        public int BatteryFullLifeTime;
    }

    class WinMotion
    {
        public int L, T;
        public double Vx, Vy, Ax, Ay;
        public long Tick;
    }

    const int GWL_STYLE = -16;
    const int GWL_EXSTYLE = -20;
    const int WS_CAPTION = 0x00C00000;
    const int WS_MAXIMIZE = 0x01000000;
    const int WS_EX_TOOLWINDOW = 0x80;
    const int WS_EX_NOACTIVATE = 0x08000000;
    const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    const int DWMWA_CLOAKED = 14;

    static uint ownPid;
    static StringBuilder sb = new StringBuilder(12288);
    static StringBuilder cls = new StringBuilder(256);
    static Dictionary<long, WinMotion> motions = new Dictionary<long, WinMotion>(64);
    static List<long> staleIds = new List<long>(16);
    static List<RECT> desktopIcons = new List<RECT>(64);
    static IntPtr foundDefView = IntPtr.Zero;
    static bool first;
    static long frameTick;
    static double dtSec = 0.033;

    static double Clamp(double v, double min, double max)
    {
        return v < min ? min : (v > max ? max : v);
    }

    static bool GetBounds(IntPtr h, out RECT r)
    {
        if (DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, out r, 16) == 0) return true;
        return GetWindowRect(h, out r);
    }

    static bool FindDefViewProc(IntPtr h, IntPtr l)
    {
        IntPtr dv = FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null);
        if (dv != IntPtr.Zero)
        {
            foundDefView = dv;
            return false;
        }
        return true;
    }

    static IntPtr FindDesktopListView()
    {
        IntPtr progman = FindWindow("Progman", null);
        IntPtr dv = progman != IntPtr.Zero ? FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null) : IntPtr.Zero;
        if (dv == IntPtr.Zero)
        {
            foundDefView = IntPtr.Zero;
            EnumWindows(FindDefViewProc, IntPtr.Zero);
            dv = foundDefView;
        }
        if (dv == IntPtr.Zero) return IntPtr.Zero;
        return FindWindowEx(dv, IntPtr.Zero, "SysListView32", null);
    }

    static void RefreshDesktopIcons()
    {
        desktopIcons.Clear();
        try
        {
            IntPtr lv = FindDesktopListView();
            if (lv == IntPtr.Zero) return;
            AutomationElement root = AutomationElement.FromHandle(lv);
            if (root == null) return;
            AutomationElementCollection items = root.FindAll(
                TreeScope.Children,
                new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.ListItem)
            );
            int limit = Math.Min(items.Count, 120);
            for (int i = 0; i < limit; i++)
            {
                Rect rc = items[i].Current.BoundingRectangle;
                if (rc.IsEmpty || rc.Width < 24 || rc.Height < 24 || rc.Width > 260 || rc.Height > 260) continue;
                desktopIcons.Add(new RECT
                {
                    L = (int)Math.Round(rc.Left),
                    T = (int)Math.Round(rc.Top),
                    R = (int)Math.Round(rc.Right),
                    B = (int)Math.Round(rc.Bottom)
                });
            }
        }
        catch { }
    }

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
        if (!GetBounds(h, out r)) return true;
        if (r.R - r.L < 60 || r.B - r.T < 30) return true;

        long id = h.ToInt64();
        double vx = 0, vy = 0, ax = 0, ay = 0;
        WinMotion m;
        if (motions.TryGetValue(id, out m))
        {
            double rawVx = (r.L - m.L) / dtSec;
            double rawVy = (r.T - m.T) / dtSec;
            vx = Clamp(m.Vx * 0.35 + rawVx * 0.65, -4500.0, 4500.0);
            vy = Clamp(m.Vy * 0.35 + rawVy * 0.65, -4500.0, 4500.0);
            double rawAx = (vx - m.Vx) / dtSec;
            double rawAy = (vy - m.Vy) / dtSec;
            ax = Clamp(m.Ax * 0.3 + rawAx * 0.7, -28000.0, 28000.0);
            ay = Clamp(m.Ay * 0.3 + rawAy * 0.7, -28000.0, 28000.0);
            m.L = r.L; m.T = r.T;
            m.Vx = vx; m.Vy = vy;
            m.Ax = ax; m.Ay = ay;
            m.Tick = frameTick;
        }
        else
        {
            m = new WinMotion { L = r.L, T = r.T, Tick = frameTick };
            motions[id] = m;
        }

        if (!first) sb.Append(',');
        first = false;
        sb.Append('[').Append(id).Append(',').Append(r.L).Append(',').Append(r.T).Append(',')
          .Append(r.R).Append(',').Append(r.B).Append(',').Append(taskbar ? 1 : 0);

        int ivx = (int)Math.Round(vx);
        int ivy = (int)Math.Round(vy);
        int iax = (int)Math.Round(ax);
        int iay = (int)Math.Round(ay);
        if (Math.Abs(ivx) >= 4 || Math.Abs(ivy) >= 4 || Math.Abs(iax) >= 20 || Math.Abs(iay) >= 20)
        {
            sb.Append(',').Append(ivx).Append(',').Append(ivy).Append(',').Append(iax).Append(',').Append(iay);
        }
        sb.Append(']');
        return true;
    }

    static bool IsFullscreenForeground(out RECT monitorRect)
    {
        monitorRect = new RECT();
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero || IsIconic(fg)) return false;

        uint pid; GetWindowThreadProcessId(fg, out pid);
        if (pid == ownPid) return false;

        cls.Clear(); GetClassName(fg, cls, 256);
        string c = cls.ToString();
        if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return false;

        RECT r;
        if (!GetBounds(fg, out r)) return false;
        RECT wr;
        if (GetWindowRect(fg, out wr))
        {
            if (wr.L < r.L) r.L = wr.L;
            if (wr.T < r.T) r.T = wr.T;
            if (wr.R > r.R) r.R = wr.R;
            if (wr.B > r.B) r.B = wr.B;
        }

        var mi = new MONITORINFO();
        mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
        if (!GetMonitorInfo(MonitorFromWindow(fg, 2), ref mi)) return false;

        bool coversMonitor = r.L <= mi.rcMonitor.L + 1 && r.T <= mi.rcMonitor.T + 1 &&
                             r.R >= mi.rcMonitor.R - 1 && r.B >= mi.rcMonitor.B - 1;
        if (!coversMonitor) return false;

        bool taskbarAutoHidden = mi.rcWork.L == mi.rcMonitor.L && mi.rcWork.T == mi.rcMonitor.T &&
                                 mi.rcWork.R == mi.rcMonitor.R && mi.rcWork.B == mi.rcMonitor.B;
        if (taskbarAutoHidden)
        {
            int style = GetWindowLong(fg, GWL_STYLE);
            bool normalMaximized = (style & WS_CAPTION) == WS_CAPTION && (style & WS_MAXIMIZE) != 0;
            if (normalMaximized) return false;
        }

        monitorRect = mi.rcMonitor;
        return true;
    }

    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        ownPid = args.Length > 0 ? uint.Parse(args[0]) : 0;
        int parentPid = args.Length > 1 ? int.Parse(args[1]) : 0;
        EnumProc proc = OnWindow;
        var parentWatch = Stopwatch.StartNew();
        var desktopWatch = Stopwatch.StartNew();
        var frameWatch = Stopwatch.StartNew();
        var stdout = Console.Out;
        bool batterySaver = false;

        RefreshDesktopIcons();

        while (true)
        {
            if (parentWatch.ElapsedMilliseconds > 1000)
            {
                parentWatch.Restart();
                if (parentPid != 0)
                {
                    try { if (Process.GetProcessById(parentPid).HasExited) return; } catch { return; }
                }
                SYSTEM_POWER_STATUS sps;
                if (GetSystemPowerStatus(out sps))
                {
                    batterySaver = (sps.SystemStatusFlag & 1) != 0;
                }
            }

            if (desktopWatch.ElapsedMilliseconds > 2500)
            {
                desktopWatch.Restart();
                RefreshDesktopIcons();
            }

            long elapsedTicks = frameWatch.ElapsedTicks;
            frameWatch.Restart();
            dtSec = Clamp(elapsedTicks / (double)Stopwatch.Frequency, 0.01, 0.25);
            frameTick++;

            sb.Clear();
            sb.Append("{\"w\":[");
            first = true;
            EnumWindows(proc, IntPtr.Zero);
            sb.Append("]");

            if (motions.Count > 0)
            {
                staleIds.Clear();
                foreach (KeyValuePair<long, WinMotion> kv in motions)
                {
                    if (kv.Value.Tick != frameTick) staleIds.Add(kv.Key);
                }
                for (int i = 0; i < staleIds.Count; i++) motions.Remove(staleIds[i]);
            }

            bool ctrl = (GetAsyncKeyState(0x11) & 0x8000) != 0;
            bool lmb = (GetAsyncKeyState(0x01) & 0x8000) != 0;
            sb.Append(",\"k\":").Append(ctrl ? 1 : 0)
              .Append(",\"m\":").Append(lmb ? 1 : 0)
              .Append(",\"bs\":").Append(batterySaver ? 1 : 0);

            if (desktopIcons.Count > 0)
            {
                sb.Append(",\"d\":[");
                for (int i = 0; i < desktopIcons.Count; i++)
                {
                    if (i > 0) sb.Append(',');
                    RECT ic = desktopIcons[i];
                    sb.Append('[').Append(ic.L).Append(',').Append(ic.T).Append(',').Append(ic.R).Append(',').Append(ic.B).Append(']');
                }
                sb.Append(']');
            }

            RECT fsRect;
            if (IsFullscreenForeground(out fsRect))
            {
                sb.Append(",\"fs\":[").Append(fsRect.L).Append(',').Append(fsRect.T).Append(',')
                  .Append(fsRect.R).Append(',').Append(fsRect.B).Append(']');
            }
            sb.Append('}');

            try { stdout.WriteLine(sb.ToString()); stdout.Flush(); }
            catch { return; }
            Thread.Sleep(33);
        }
    }
}
