$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public class RootWin {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int index);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }

  public const int GWL_STYLE = -16;
  public const int GWL_EXSTYLE = -20;
  public const int WS_CAPTION = 0x00C00000;
  public const int WS_EX_TOOLWINDOW = 0x00000080;
  public const int SW_MINIMIZE = 6;
  public const uint SWP_MOVE_ONLY = 0x0001 | 0x0004 | 0x0010;
}
"@

function Get-Windows {
  $found = New-Object System.Collections.ArrayList
  $callback = [RootWin+EnumProc] {
    param($hWnd, $lParam)
    if (-not [RootWin]::IsWindowVisible($hWnd)) { return $true }
    if ([RootWin]::IsIconic($hWnd)) { return $true }

    $style = [RootWin]::GetWindowLong($hWnd, [RootWin]::GWL_STYLE)
    $ex = [RootWin]::GetWindowLong($hWnd, [RootWin]::GWL_EXSTYLE)

    if (($style -band [RootWin]::WS_CAPTION) -eq 0) { return $true }
    if (($ex -band [RootWin]::WS_EX_TOOLWINDOW) -ne 0) { return $true }

    $sb = New-Object System.Text.StringBuilder 256
    [void][RootWin]::GetWindowTextW($hWnd, $sb, 256)
    $title = $sb.ToString()
    if ([string]::IsNullOrWhiteSpace($title)) { return $true }
    if ($title -eq 'RootDesktop') { return $true }

    $r = New-Object RootWin+RECT
    if (-not [RootWin]::GetWindowRect($hWnd, [ref]$r)) { return $true }
    $w = $r.Right - $r.Left
    $h = $r.Bottom - $r.Top
    if ($w -lt 120 -or $h -lt 80) { return $true }

    [void]$found.Add([pscustomobject]@{
      id = [int64]$hWnd
      t = $title
      x = $r.Left
      y = $r.Top
      w = $w
      h = $h

      z = [bool][RootWin]::IsZoomed($hWnd)
    })
    return $true
  }
  [void][RootWin]::EnumWindows($callback, [IntPtr]::Zero)
  return $found
}

$interval = 250
if ($args.Count -ge 1) { $interval = [int]$args[0] }
$cmdFile = ''
if ($args.Count -ge 2) { $cmdFile = [string]$args[1] }

function Read-Commands {
  if (-not $cmdFile -or -not (Test-Path -LiteralPath $cmdFile)) { return @() }
  $taken = "$cmdFile.taken"
  try {
    Move-Item -LiteralPath $cmdFile -Destination $taken -Force
    $text = [System.IO.File]::ReadAllText($taken)
    Remove-Item -LiteralPath $taken -Force -ErrorAction SilentlyContinue
  } catch {
    return @()
  }
  return $text -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ }
}

function Invoke-Command2([string]$line) {
  $p = $line -split ' '
  if ($p.Count -lt 2) { return }
  $h = [IntPtr][int64]$p[1]
  switch ($p[0]) {
    'move' {
      if ($p.Count -lt 4) { return }
      [void][RootWin]::SetWindowPos($h, [IntPtr]::Zero, [int]$p[2], [int]$p[3], 0, 0, [RootWin]::SWP_MOVE_ONLY)
    }
    'minimize' { [void][RootWin]::ShowWindow($h, [RootWin]::SW_MINIMIZE) }
  }
}

$tick = 25
$sinceScan = $interval

while ($true) {
  foreach ($line in Read-Commands) { Invoke-Command2 $line }

  if ($sinceScan -ge $interval) {
    $sinceScan = 0
    $list = Get-Windows
    $payload = [pscustomobject]@{ t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); wins = $list }
    Write-Output ($payload | ConvertTo-Json -Compress -Depth 4)
    [Console]::Out.Flush()
  }

  Start-Sleep -Milliseconds $tick
  $sinceScan += $tick
}
