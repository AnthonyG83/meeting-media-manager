param([string]$do, [string]$name, [int]$x, [int]$y, [int]$w, [int]$h, [string]$file)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class W {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int t, bool r);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  public struct R { public int l, t, r, b; }
  public static List<IntPtr> All() { var a = new List<IntPtr>(); EnumWindows((h, l) => { if (IsWindowVisible(h)) a.Add(h); return true; }, IntPtr.Zero); return a; }
}
"@
[void][W]::SetProcessDPIAware()
if ($do -eq 'shot') {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($i)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $i.Save($file); "screen $($b.Width)x$($b.Height)"; exit
}
foreach ($win in [W]::All()) {
  $s = New-Object System.Text.StringBuilder 300; [void][W]::GetWindowText($win, $s, 300); $t = $s.ToString()
  $p = 0; [void][W]::GetWindowThreadProcessId($win, [ref]$p)
  if (-not $t) { continue }
  if ($do -eq 'list') { $r = New-Object W+R; [void][W]::GetWindowRect($win, [ref]$r); "$((Get-Process -Id $p).ProcessName) | $t | $($r.l),$($r.t) $($r.r-$r.l)x$($r.b-$r.t)" }
  if ($t -match $name) {
    if ($do -eq 'move') { [void][W]::ShowWindow($win, 9); [void][W]::MoveWindow($win, $x, $y, $w, $h, $true); [void][W]::SetForegroundWindow($win) }
    if ($do -eq 'hide') { [void][W]::ShowWindow($win, 6) }
  }
}
