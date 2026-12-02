using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

class MergenLauncher {
    [DllImport("shell32.dll", SetLastError = true)]
    static extern void SetCurrentProcessExplicitAppUserModelID([MarshalAs(UnmanagedType.LPWStr)] string AppID);

    [DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);

    static IntPtr foundWindow = IntPtr.Zero;

    static bool CheckWindow(IntPtr hWnd, IntPtr lParam) {
        if (!IsWindowVisible(hWnd)) return true;
        StringBuilder sb = new StringBuilder(256);
        GetWindowText(hWnd, sb, 256);
        string title = sb.ToString();
        if (title.IndexOf("Mergen", StringComparison.OrdinalIgnoreCase) >= 0) {
            foundWindow = hWnd;
            return false; // Dur
        }
        return true;
    }

    static bool ActivateExistingWindow() {
        foundWindow = IntPtr.Zero;
        EnumWindows(CheckWindow, IntPtr.Zero);
        if (foundWindow != IntPtr.Zero) {
            ShowWindow(foundWindow, 9); // SW_RESTORE
            SetForegroundWindow(foundWindow);
            return true;
        }
        return false;
    }

    static bool IsServerAlive(string url) {
        try {
            var request = (HttpWebRequest)WebRequest.Create(url + "/api/ops");
            request.Method = "GET";
            request.Timeout = 1200;
            using (var response = (HttpWebResponse)request.GetResponse()) {
                return response.StatusCode == HttpStatusCode.OK;
            }
        } catch {
            return false;
        }
    }

    static string FindNodePath() {
        string[] candidates = new string[] {
            @"C:\Program Files\nodejs\node.exe",
            @"C:\Program Files (x86)\nodejs\node.exe",
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\node\node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"npm\node.exe")
        };
        foreach (var p in candidates) {
            if (File.Exists(p)) return p;
        }
        return "node.exe";
    }

    static void StartNodeServer(string repoDir) {
        try {
            string nodePath = FindNodePath();
            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodePath;
            psi.Arguments = "app.js";
            psi.WorkingDirectory = repoDir;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.UseShellExecute = true;
            Process.Start(psi);
        } catch (Exception ex) {
            try {
                File.AppendAllText(Path.Combine(repoDir, "launcher_error.log"), DateTime.Now + " Node start error: " + ex.ToString() + "\r\n");
            } catch {}
        }
    }

    [STAThread]
    static void Main(string[] args) {
        bool createdNew;
        using (Mutex mutex = new Mutex(true, "Global\\MergenOS_SingleInstance_Mutex_2026", out createdNew)) {
            if (!createdNew) {
                // Zaten bir başlatıcı örneği çalışıyor veya az önce tetiklendi
                ActivateExistingWindow();
                return;
            }

            try {
                SetCurrentProcessExplicitAppUserModelID("Mergen.OS.CommandCenter");
            } catch {}

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            if (!File.Exists(Path.Combine(baseDir, "app.js"))) {
                baseDir = @"E:\MERGEN\mergen-os";
            }

            string url = "http://127.0.0.1:3000";
            if (args.Length > 0 && !string.IsNullOrEmpty(args[0]) && args[0].StartsWith("http")) {
                url = args[0];
            }

            // 1. Sunucu çalışmıyorsa arka planda başlat
            if (!IsServerAlive(url)) {
                StartNodeServer(baseDir);

                // Sunucunun ayağa kalkması için en fazla 15 saniye bekle
                int waited = 0;
                while (waited < 15000) {
                    Thread.Sleep(300);
                    waited += 300;
                    if (IsServerAlive(url)) break;
                }
            }

            // 1.5 Halihazırda açık bir Mergen uygulama penceresi varsa onu öne getir ve çık (asla çift pencere açma)
            if (ActivateExistingWindow()) {
                return;
            }

            // 2. İzole Mergen profili dizinini hazırla
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string profileDir = Path.Combine(localApp, "MergenOS", "Profile");
            try {
                if (!Directory.Exists(profileDir)) Directory.CreateDirectory(profileDir);
            } catch {}

            // 3. Chrome veya Edge'i bağımsız uygulama penceresinde başlat
            string[] candidates = new string[] {
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                Path.Combine(localApp, @"Google\Chrome\Application\chrome.exe"),
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
            };

            string browser = null;
            foreach (var p in candidates) {
                if (File.Exists(p)) { browser = p; break; }
            }

            if (browser != null) {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = browser;
                psi.Arguments = "--user-data-dir=\"" + profileDir + "\" --app=\"" + url + "\" --app-id=\"MergenOS\" --window-size=1480,940";
                psi.UseShellExecute = false;
                try {
                    Process.Start(psi);
                } catch {
                    Process.Start(url);
                }
            } else {
                Process.Start(url);
            }
        }
    }
}
