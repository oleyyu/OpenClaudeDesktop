// Win32 bindings for win-host. No crates: raw extern "system" declarations against user32, gdi32, dwmapi
// and kernel32. Every function returns Result<_, String> with a short message on failure.
#![allow(non_snake_case, non_camel_case_types)]

// --- Pure cross-platform helpers (shared with #[cfg(windows)] and unit-tested on every host OS) ---

#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn vk_for_key(key: &str) -> Option<u16> {
    let lower = key.to_ascii_lowercase();
    let named: Option<u16> = match lower.as_str() {
        "enter" | "return" => Some(0x0D),
        "tab" => Some(0x09),
        "escape" | "esc" => Some(0x1B),
        "space" => Some(0x20),
        "backspace" | "back" => Some(0x08),
        "delete" | "del" => Some(0x2E),
        "insert" | "ins" => Some(0x2D),
        "home" => Some(0x24),
        "end" => Some(0x23),
        "pageup" | "page_up" => Some(0x21),
        "pagedown" | "page_down" => Some(0x22),
        "up" | "arrowup" => Some(0x26),
        "down" | "arrowdown" => Some(0x28),
        "left" | "arrowleft" => Some(0x25),
        "right" | "arrowright" => Some(0x27),
        "printscreen" => Some(0x2C),
        "capslock" => Some(0x14),
        "numlock" => Some(0x90),
        "scrolllock" => Some(0x91),
        "minus" | "-" => Some(0xBD),
        "equals" | "equal" | "plus" | "=" | "+" => Some(0xBB),
        "comma" | "," => Some(0xBC),
        "period" | "." => Some(0xBE),
        "slash" | "/" => Some(0xBF),
        "backslash" | "\\" => Some(0xDC),
        "semicolon" | ";" => Some(0xBA),
        "quote" | "'" => Some(0xDE),
        "bracketleft" | "[" => Some(0xDB),
        "bracketright" | "]" => Some(0xDD),
        "grave" | "`" => Some(0xC0),
        "ctrl" | "control" => Some(0x11),
        "alt" | "option" => Some(0x12),
        "shift" => Some(0x10),
        "win" | "super" | "cmd" | "meta" => Some(0x5B),
        _ => None,
    };
    if named.is_some() {
        return named;
    }
    if key == " " {
        return Some(0x20);
    }
    if let Some(rest) = lower.strip_prefix('f') {
        if let Ok(n) = rest.parse::<u16>() {
            if (1..=24).contains(&n) {
                return Some(0x70 + n - 1);
            }
        }
    }
    let chars: Vec<char> = key.chars().collect();
    if chars.len() == 1 {
        let c = chars[0].to_ascii_uppercase();
        if c.is_ascii_uppercase() || c.is_ascii_digit() {
            return Some(c as u16);
        }
    }
    None
}

#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn is_extended_vk(vk: u16) -> bool {
    matches!(
        vk,
        0x21..=0x28 // PageUp, PageDown, End, Home, Left, Up, Right, Down
        | 0x2C      // PrintScreen
        | 0x2D      // Insert
        | 0x2E      // Delete
        | 0x5B      // LWin
        | 0x5C      // RWin
        | 0x5D      // Apps
        | 0x6F      // Numpad Divide
        | 0x90      // NumLock
        | 0xA3      // RControl
        | 0xA5      // RMenu
    )
}

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum TypeStep {
    Vk(u16),
    Unicode(u16),
}

#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn plan_type_text(text: &str) -> Vec<TypeStep> {
    let mut out = Vec::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '\r' => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                out.push(TypeStep::Vk(0x0D));
            }
            '\n' => out.push(TypeStep::Vk(0x0D)),
            '\t' => out.push(TypeStep::Vk(0x09)),
            other => {
                let mut units = [0u16; 2];
                for unit in other.encode_utf16(&mut units) {
                    out.push(TypeStep::Unicode(*unit));
                }
            }
        }
    }
    out
}

/// Convert Computer Use vertical scroll `dy` (positive = scroll down, negative = scroll up)
/// into `(steps, per_step_win32_wheel_delta)` where Win32 `MOUSEEVENTF_WHEEL` uses negative values for down.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn scroll_wheel_steps(dy: i32) -> (i32, i32) {
    if dy == 0 {
        return (0, 0);
    }
    let wheel_delta = -(dy as i64);
    let steps = wheel_delta.unsigned_abs().clamp(1, 40) as i32;
    let step = (wheel_delta as f64 / steps as f64 * 120.0).round() as i32;
    (steps, step)
}

#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn ps_quote(text: &str) -> String {
    text.replace('\'', "''")
}

/// Build the UTF-8-with-BOM PowerShell 5.1 dictation script bytes.
/// The leading UTF-8 BOM (`0xEF 0xBB 0xBF`) guarantees Windows PowerShell 5.1 parses non-ASCII profile paths
/// as UTF-8 instead of the system ANSI code page, and runtime env vars (`OPENCLAUDE_SPEECH_*`) also pass raw
/// UTF-16 paths directly via `CreateProcessW`.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn speech_script_bytes(dir: &str, locale: &str) -> Vec<u8> {
    let events = ps_quote(&format!("{dir}\\events.jsonl"));
    let control = ps_quote(&format!("{dir}\\control"));
    let trimmed_locale = locale.trim();
    let culture = if trimmed_locale.is_empty() {
        "[System.Globalization.CultureInfo]::CurrentUICulture.Name".to_string()
    } else {
        format!("'{}'", ps_quote(trimmed_locale))
    };
    let script = format!(
        "$ErrorActionPreference = 'Stop'\n\
try {{ [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) }} catch {{}}\n\
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)\n\
$events = if ($env:OPENCLAUDE_SPEECH_EVENTS) {{ $env:OPENCLAUDE_SPEECH_EVENTS }} else {{ '{events}' }}\n\
$control = if ($env:OPENCLAUDE_SPEECH_CONTROL) {{ $env:OPENCLAUDE_SPEECH_CONTROL }} else {{ '{control}' }}\n\
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)\n\
function Emit($j) {{\n\
  $bytes = $utf8NoBom.GetBytes($j + \"`n\")\n\
  for ($attempt = 0; $attempt -lt 6; $attempt++) {{\n\
    $fs = $null\n\
    try {{\n\
      $fs = New-Object System.IO.FileStream(\n\
        $events,\n\
        [System.IO.FileMode]::Append,\n\
        [System.IO.FileAccess]::Write,\n\
        [System.IO.FileShare]::ReadWrite\n\
      )\n\
      $fs.Write($bytes, 0, $bytes.Length)\n\
      $fs.Flush()\n\
      return\n\
    }} catch {{\n\
      if ($attempt -ge 5) {{ throw }}\n\
      Start-Sleep -Milliseconds 20\n\
    }} finally {{\n\
      if ($null -ne $fs) {{ $fs.Dispose() }}\n\
    }}\n\
  }}\n\
}}\n\
function Clean($t) {{\n\
  if ($null -eq $t) {{ return '' }}\n\
  return ([string]$t -replace '[\\r\\n]+', ' ').Trim()\n\
}}\n\
$engine = $null\n\
try {{\n\
  Add-Type -AssemblyName System.Speech\n\
  $localeName = if ($env:OPENCLAUDE_SPEECH_LOCALE) {{ $env:OPENCLAUDE_SPEECH_LOCALE }} else {{ {culture} }}\n\
  $engine = New-Object -TypeName System.Speech.Recognition.SpeechRecognitionEngine -ArgumentList ([System.Globalization.CultureInfo]::new($localeName))\n\
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))\n\
  $engine.SetInputToDefaultAudioDevice()\n\
  $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(60)\n\
  $engine.BabbleTimeout = [TimeSpan]::FromSeconds(15)\n\
  $engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(650)\n\
  $engine.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromMilliseconds(900)\n\
  $null = Register-ObjectEvent -InputObject $engine -EventName SpeechHypothesized -SourceIdentifier 'OC.Hyp'\n\
  $null = Register-ObjectEvent -InputObject $engine -EventName SpeechRecognized -SourceIdentifier 'OC.Rec'\n\
  $null = Register-ObjectEvent -InputObject $engine -EventName RecognizeCompleted -SourceIdentifier 'OC.Done'\n\
  $completed = $false\n\
  $doneError = $null\n\
  $engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)\n\
  function DrainEvents {{\n\
    foreach ($ev in @(Get-Event -ErrorAction SilentlyContinue)) {{\n\
      try {{\n\
        if ($ev.SourceIdentifier -eq 'OC.Hyp') {{\n\
          if ($null -ne $ev.SourceEventArgs -and $null -ne $ev.SourceEventArgs.Result) {{\n\
            $t = Clean $ev.SourceEventArgs.Result.Text\n\
            if ($t) {{ Emit (@{{kind='partial'; text=$t}} | ConvertTo-Json -Compress) }}\n\
          }}\n\
        }} elseif ($ev.SourceIdentifier -eq 'OC.Rec') {{\n\
          if ($null -ne $ev.SourceEventArgs -and $null -ne $ev.SourceEventArgs.Result) {{\n\
            $t = Clean $ev.SourceEventArgs.Result.Text\n\
            if ($t) {{ Emit (@{{kind='final'; text=$t}} | ConvertTo-Json -Compress) }}\n\
          }}\n\
        }} elseif ($ev.SourceIdentifier -eq 'OC.Done') {{\n\
          $script:completed = $true\n\
          if ($null -ne $ev.SourceEventArgs -and $null -ne $ev.SourceEventArgs.Error) {{\n\
            $script:doneError = Clean $ev.SourceEventArgs.Error.Message\n\
          }}\n\
        }}\n\
      }} finally {{\n\
        Remove-Event -EventIdentifier $ev.EventIdentifier -ErrorAction SilentlyContinue\n\
      }}\n\
    }}\n\
  }}\n\
  while (-not $completed -and -not (Test-Path -LiteralPath $control)) {{\n\
    DrainEvents\n\
    if (-not $completed) {{ Start-Sleep -Milliseconds 40 }}\n\
  }}\n\
  if (-not $completed) {{\n\
    $mode = ''\n\
    try {{ $mode = (Get-Content -LiteralPath $control -Raw -ErrorAction SilentlyContinue).Trim().ToLowerInvariant() }} catch {{}}\n\
    if ($mode -eq 'cancel') {{\n\
      $engine.RecognizeAsyncCancel()\n\
    }} else {{\n\
      $engine.RecognizeAsyncStop()\n\
      $deadline = [DateTime]::UtcNow.AddMilliseconds(2000)\n\
      while (-not $completed -and [DateTime]::UtcNow -lt $deadline) {{\n\
        DrainEvents\n\
        if (-not $completed) {{ Start-Sleep -Milliseconds 30 }}\n\
      }}\n\
      if (-not $completed) {{ $engine.RecognizeAsyncCancel() }}\n\
    }}\n\
  }}\n\
  DrainEvents\n\
  if ($doneError) {{\n\
    Emit (@{{kind='error'; message=$doneError}} | ConvertTo-Json -Compress)\n\
  }} else {{\n\
    Emit (@{{kind='idle'}} | ConvertTo-Json -Compress)\n\
  }}\n\
}} catch {{\n\
  $m = Clean $_.Exception.Message\n\
  try {{ Emit (@{{kind='error'; message=$m}} | ConvertTo-Json -Compress) }} catch {{}}\n\
}} finally {{\n\
  foreach ($id in @('OC.Hyp', 'OC.Rec', 'OC.Done')) {{\n\
    Unregister-Event -SourceIdentifier $id -ErrorAction SilentlyContinue\n\
  }}\n\
  Get-Event -ErrorAction SilentlyContinue | Remove-Event -ErrorAction SilentlyContinue\n\
  if ($null -ne $engine) {{ try {{ $engine.Dispose() }} catch {{}} }}\n\
}}\n"
    );
    let mut bytes = Vec::with_capacity(3 + script.len());
    bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    bytes.extend_from_slice(script.as_bytes());
    bytes
}

#[cfg(not(windows))]
mod imp {
    pub fn enable_dpi_awareness() {}
    pub fn list_windows() -> Result<String, String> { Err("Windows only".into()) }
    pub fn front_window_json() -> Result<String, String> { Err("Windows only".into()) }
    pub fn cursor() -> Result<(i32, i32), String> { Err("Windows only".into()) }
    pub fn set_cursor(_x: i32, _y: i32) -> Result<(), String> { Err("Windows only".into()) }
    pub fn click(_x: i32, _y: i32, _b: &str, _n: u32) -> Result<(), String> { Err("Windows only".into()) }
    pub fn scroll(_x: i32, _y: i32, _dy: i32) -> Result<(), String> { Err("Windows only".into()) }
    pub fn drag(_x1: i32, _y1: i32, _x2: i32, _y2: i32) -> Result<(), String> { Err("Windows only".into()) }
    pub fn key_chord(_key: &str, _c: bool, _a: bool, _s: bool, _w: bool) -> Result<(), String> { Err("Windows only".into()) }
    pub fn type_text(_text: &str) -> Result<(), String> { Err("Windows only".into()) }
    pub fn set_glass(_hwnd: usize, _on: bool, _dark: bool) -> Result<String, String> { Err("Windows only".into()) }
    pub fn set_wake(_on: bool, _display: bool) -> Result<(), String> { Err("Windows only".into()) }
    pub fn focus_window(_hwnd: usize) -> Result<(), String> { Err("Windows only".into()) }
    pub fn displays() -> Result<String, String> { Err("Windows only".into()) }
    pub fn capture_screen(_out: &str) -> Result<String, String> { Err("Windows only".into()) }
    pub fn capture_window(_hwnd: usize, _out: &str) -> Result<String, String> { Err("Windows only".into()) }
    pub fn speech_availability() -> Result<String, String> { Err("Windows only".into()) }
    pub fn speech_run(_dir: &str, _locale: &str) -> Result<String, String> { Err("Windows only".into()) }
}
#[cfg(not(windows))]
pub use imp::*;

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::Command;
    use std::sync::OnceLock;
    use std::thread;
    use std::time::Duration;

    use super::{is_extended_vk, plan_type_text, scroll_wheel_steps, speech_script_bytes, vk_for_key, TypeStep};
    use super::super::json_str;

    type HWND = isize;
    type BOOL = i32;
    type HDC = isize;
    type HBITMAP = isize;
    type HGDIOBJ = isize;
    type HANDLE = isize;
    type HMONITOR = isize;
    type LPARAM = isize;
    type WNDENUMPROC = unsafe extern "system" fn(HWND, LPARAM) -> BOOL;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct RECT { left: i32, top: i32, right: i32, bottom: i32 }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct POINT { x: i32, y: i32 }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct MOUSEINPUT { dx: i32, dy: i32, mouse_data: u32, flags: u32, time: u32, extra: usize }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KEYBDINPUT { vk: u16, scan: u16, flags: u32, time: u32, extra: usize }
    #[repr(C)]
    union INPUTUNION { mi: MOUSEINPUT, ki: KEYBDINPUT }
    #[repr(C)]
    struct INPUT { kind: u32, u: INPUTUNION }

    #[repr(C)]
    struct ACCENTPOLICY { state: u32, flags: u32, color: u32, anim: u32 }
    #[repr(C)]
    struct WINCOMPATTRDATA { attr: u32, data: *mut c_void, size: usize }

    #[repr(C)]
    struct BITMAPINFOHEADER {
        size: u32, width: i32, height: i32, planes: u16, bitcount: u16, compression: u32,
        size_image: u32, xppm: i32, yppm: i32, clr_used: u32, clr_important: u32,
    }
    #[repr(C)]
    struct BITMAPINFO { header: BITMAPINFOHEADER, colors: [u32; 1] }

    #[repr(C)]
    struct MONITORINFOEXW { cb_size: u32, rc_monitor: RECT, rc_work: RECT, flags: u32, device: [u16; 32] }

    #[repr(C)]
    struct JOBOBJECT_BASIC_LIMIT_INFORMATION {
        per_process_user_time_limit: i64,
        per_job_user_time_limit: i64,
        limit_flags: u32,
        minimum_working_set_size: usize,
        maximum_working_set_size: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    #[repr(C)]
    struct IO_COUNTERS {
        read_operation_count: u64,
        write_operation_count: u64,
        other_operation_count: u64,
        read_transfer_count: u64,
        write_transfer_count: u64,
        other_transfer_count: u64,
    }

    #[repr(C)]
    struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION {
        basic_limit_information: JOBOBJECT_BASIC_LIMIT_INFORMATION,
        io_info: IO_COUNTERS,
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(cb: WNDENUMPROC, lparam: LPARAM) -> BOOL;
        fn IsWindowVisible(hwnd: HWND) -> BOOL;
        fn IsIconic(hwnd: HWND) -> BOOL;
        fn IsWindow(hwnd: HWND) -> BOOL;
        fn GetWindowTextW(hwnd: HWND, buf: *mut u16, len: i32) -> i32;
        fn GetWindowTextLengthW(hwnd: HWND) -> i32;
        fn GetWindowRect(hwnd: HWND, rect: *mut RECT) -> BOOL;
        fn GetWindowThreadProcessId(hwnd: HWND, pid: *mut u32) -> u32;
        fn GetWindowLongPtrW(hwnd: HWND, index: i32) -> isize;
        fn GetForegroundWindow() -> HWND;
        fn SetForegroundWindow(hwnd: HWND) -> BOOL;
        fn BringWindowToTop(hwnd: HWND) -> BOOL;
        fn AttachThreadInput(id_attach: u32, id_attach_to: u32, f_attach: BOOL) -> BOOL;
        fn ShowWindow(hwnd: HWND, cmd: i32) -> BOOL;
        fn GetCursorPos(point: *mut POINT) -> BOOL;
        fn SetCursorPos(x: i32, y: i32) -> BOOL;
        fn SendInput(count: u32, inputs: *const INPUT, size: i32) -> u32;
        fn VkKeyScanW(ch: u16) -> i16;
        fn GetSystemMetrics(index: i32) -> i32;
        fn GetDC(hwnd: HWND) -> HDC;
        fn ReleaseDC(hwnd: HWND, hdc: HDC) -> i32;
        fn PrintWindow(hwnd: HWND, hdc_blt: HDC, flags: u32) -> BOOL;
        fn SetProcessDPIAware() -> BOOL;
        fn EnumDisplayMonitors(hdc: HDC, clip: *const RECT, cb: unsafe extern "system" fn(HMONITOR, HDC, *mut RECT, LPARAM) -> BOOL, lparam: LPARAM) -> BOOL;
        fn GetMonitorInfoW(monitor: HMONITOR, info: *mut MONITORINFOEXW) -> BOOL;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: HDC) -> HDC;
        fn CreateCompatibleBitmap(hdc: HDC, w: i32, h: i32) -> HBITMAP;
        fn SelectObject(hdc: HDC, obj: HGDIOBJ) -> HGDIOBJ;
        fn BitBlt(dst: HDC, x: i32, y: i32, w: i32, h: i32, src: HDC, sx: i32, sy: i32, rop: u32) -> BOOL;
        fn GetDIBits(hdc: HDC, bmp: HBITMAP, start: u32, lines: u32, bits: *mut c_void, info: *mut BITMAPINFO, usage: u32) -> i32;
        fn GetDeviceCaps(hdc: HDC, index: i32) -> i32;
        fn DeleteObject(obj: HGDIOBJ) -> BOOL;
        fn DeleteDC(hdc: HDC) -> BOOL;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: HWND, attr: u32, value: *const c_void, size: u32) -> i32;
        fn DwmGetWindowAttribute(hwnd: HWND, attr: u32, value: *mut c_void, size: u32) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: BOOL, pid: u32) -> HANDLE;
        fn QueryFullProcessImageNameW(process: HANDLE, flags: u32, name: *mut u16, size: *mut u32) -> BOOL;
        fn CloseHandle(handle: HANDLE) -> BOOL;
        fn SetThreadExecutionState(flags: u32) -> u32;
        fn GetLastError() -> u32;
        fn GetCurrentThreadId() -> u32;
        fn GetModuleHandleW(name: *const u16) -> isize;
        fn LoadLibraryW(name: *const u16) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> *const c_void;
        fn CreateJobObjectW(attrs: *const c_void, name: *const u16) -> HANDLE;
        fn SetInformationJobObject(job: HANDLE, info_class: u32, info: *const c_void, len: u32) -> BOOL;
        fn AssignProcessToJobObject(job: HANDLE, process: HANDLE) -> BOOL;
    }

    const INPUT_MOUSE: u32 = 0;
    const INPUT_KEYBOARD: u32 = 1;
    const MOUSEEVENTF_MOVE: u32 = 0x0001;
    const MOUSEEVENTF_LEFTDOWN: u32 = 0x0002;
    const MOUSEEVENTF_LEFTUP: u32 = 0x0004;
    const MOUSEEVENTF_RIGHTDOWN: u32 = 0x0008;
    const MOUSEEVENTF_RIGHTUP: u32 = 0x0010;
    const MOUSEEVENTF_MIDDLEDOWN: u32 = 0x0020;
    const MOUSEEVENTF_MIDDLEUP: u32 = 0x0040;
    const MOUSEEVENTF_WHEEL: u32 = 0x0800;
    const MOUSEEVENTF_ABSOLUTE: u32 = 0x8000;
    const MOUSEEVENTF_VIRTUALDESK: u32 = 0x4000;
    const KEYEVENTF_EXTENDEDKEY: u32 = 0x0001;
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    const KEYEVENTF_UNICODE: u32 = 0x0004;
    const ES_CONTINUOUS: u32 = 0x8000_0000;
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    const ES_DISPLAY_REQUIRED: u32 = 0x0000_0002;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOOLWINDOW: isize = 0x0000_0080;
    const SW_SHOW: i32 = 5;
    const SW_RESTORE: i32 = 9;
    const DWMWA_EXTENDED_FRAME_BOUNDS: u32 = 9;
    const DWMWA_CLOAKED: u32 = 14;
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;
    const WCA_ACCENT_POLICY: u32 = 19;
    const SRCCOPY: u32 = 0x00CC_0020;
    const CAPTUREBLT: u32 = 0x4000_0000;
    const PW_RENDERFULLCONTENT: u32 = 0x0000_0002;
    const SM_XVIRTUALSCREEN: i32 = 76;
    const SM_YVIRTUALSCREEN: i32 = 77;
    const SM_CXVIRTUALSCREEN: i32 = 78;
    const SM_CYVIRTUALSCREEN: i32 = 79;
    const LOGPIXELSX: i32 = 88;
    const MDT_EFFECTIVE_DPI: u32 = 0;
    const PROCESS_PER_MONITOR_DPI_AWARE: i32 = 2;
    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS: u32 = 9;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x0000_2000;

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }
    fn from_wide(buf: &[u16]) -> String {
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        String::from_utf16_lossy(&buf[..end])
    }
    fn last_error(what: &str) -> String {
        format!("{what} failed (Win32 error {})", unsafe { GetLastError() })
    }

    /// Enable Per-Monitor DPI Awareness v2 at startup so DWMWA_EXTENDED_FRAME_BOUNDS, GetWindowRect,
    /// GetMonitorInfoW, GetSystemMetrics, cursor coordinates, and screen/window captures all share one physical space.
    pub fn enable_dpi_awareness() {
        unsafe {
            let user32_name = wide("user32.dll");
            let user32 = GetModuleHandleW(user32_name.as_ptr());
            if user32 != 0 {
                let p = GetProcAddress(user32, b"SetProcessDpiAwarenessContext\0".as_ptr());
                if !p.is_null() {
                    let f: unsafe extern "system" fn(*const c_void) -> BOOL = std::mem::transmute(p);
                    // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = ((DPI_AWARENESS_CONTEXT)-4)
                    if f((-4isize) as *const c_void) != 0 {
                        return;
                    }
                }
            }
            let shcore_name = wide("shcore.dll");
            let shcore = LoadLibraryW(shcore_name.as_ptr());
            if shcore != 0 {
                let p = GetProcAddress(shcore, b"SetProcessDpiAwareness\0".as_ptr());
                if !p.is_null() {
                    let f: unsafe extern "system" fn(i32) -> i32 = std::mem::transmute(p);
                    if f(PROCESS_PER_MONITOR_DPI_AWARE) == 0 {
                        return;
                    }
                }
            }
            let _ = SetProcessDPIAware();
        }
    }

    type GetDpiForMonitorFn = unsafe extern "system" fn(HMONITOR, u32, *mut u32, *mut u32) -> i32;

    fn get_dpi_for_monitor_fn() -> Option<GetDpiForMonitorFn> {
        static FN: OnceLock<Option<usize>> = OnceLock::new();
        let addr = *FN.get_or_init(|| unsafe {
            let shcore_name = wide("shcore.dll");
            let m = LoadLibraryW(shcore_name.as_ptr());
            if m == 0 { return None; }
            let p = GetProcAddress(m, b"GetDpiForMonitor\0".as_ptr());
            if p.is_null() { None } else { Some(p as usize) }
        });
        addr.map(|p| unsafe { std::mem::transmute::<usize, GetDpiForMonitorFn>(p) })
    }

    fn monitor_scale(monitor: HMONITOR) -> f64 {
        if let Some(get_dpi) = get_dpi_for_monitor_fn() {
            let mut dpi_x: u32 = 0;
            let mut dpi_y: u32 = 0;
            if unsafe { get_dpi(monitor, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y) } == 0 && dpi_x > 0 {
                return ((dpi_x as f64 / 96.0) * 10000.0).round() / 10000.0;
            }
        }
        unsafe {
            let dc = GetDC(0);
            if dc != 0 {
                let dpi = GetDeviceCaps(dc, LOGPIXELSX);
                ReleaseDC(0, dc);
                if dpi > 0 {
                    return ((dpi as f64 / 96.0) * 10000.0).round() / 10000.0;
                }
            }
        }
        1.0
    }

    // SetWindowCompositionAttribute is undocumented and not in user32.lib: resolve it from user32.dll at run time.
    fn set_window_composition_attribute(hwnd: HWND, data: *mut WINCOMPATTRDATA) -> BOOL {
        let module = wide("user32.dll");
        unsafe {
            let m = GetModuleHandleW(module.as_ptr());
            if m == 0 { return 0; }
            let p = GetProcAddress(m, b"SetWindowCompositionAttribute\0".as_ptr());
            if p.is_null() { return 0; }
            let f: unsafe extern "system" fn(HWND, *mut WINCOMPATTRDATA) -> BOOL = std::mem::transmute(p);
            f(hwnd, data)
        }
    }

    struct WindowRow {
        hwnd: HWND,
        pid: u32,
        app: String,
        title: String,
        rect: RECT,
        visible: bool,
        minimized: bool,
        on_screen: bool,
    }

    fn process_name(pid: u32) -> String {
        unsafe {
            let handle = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, 0, pid);
            if handle == 0 { return String::new(); }
            let mut buf = vec![0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
            CloseHandle(handle);
            if ok == 0 { return String::new(); }
            let full = from_wide(&buf[..len as usize]);
            Path::new(&full).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
        }
    }

    fn window_rect(hwnd: HWND) -> RECT {
        let mut frame = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        let ok = unsafe { DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut frame as *mut _ as *mut c_void, std::mem::size_of::<RECT>() as u32) };
        if ok == 0 { return frame; }
        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        unsafe { GetWindowRect(hwnd, &mut rect) };
        rect
    }

    fn is_cloaked(hwnd: HWND) -> bool {
        let mut cloaked: u32 = 0;
        let ok = unsafe {
            DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut c_void, std::mem::size_of::<u32>() as u32)
        };
        ok == 0 && cloaked != 0
    }

    fn collect_windows() -> Vec<WindowRow> {
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let rows = &mut *(lparam as *mut Vec<WindowRow>);
            if is_cloaked(hwnd) {
                return 1;
            }
            let visible = IsWindowVisible(hwnd) != 0;
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as isize;
            if (ex & WS_EX_TOOLWINDOW) == 0 {
                let mut title_buf = vec![0u16; 512];
                let len = GetWindowTextLengthW(hwnd).clamp(0, 511);
                if GetWindowTextW(hwnd, title_buf.as_mut_ptr(), len + 1) > 0 || visible {
                    let mut pid = 0u32;
                    GetWindowThreadProcessId(hwnd, &mut pid);
                    let rect = window_rect(hwnd);
                    let w = (rect.right - rect.left).max(0);
                    let h = (rect.bottom - rect.top).max(0);
                    let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
                    let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
                    let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN);
                    let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN);
                    let on_screen = visible && w > 0 && h > 0 && rect.right > vx && rect.bottom > vy && rect.left < vx + vw && rect.top < vy + vh;
                    rows.push(WindowRow {
                        hwnd, pid, app: process_name(pid), title: from_wide(&title_buf),
                        rect, visible, minimized: IsIconic(hwnd) != 0, on_screen,
                    });
                }
            }
            1
        }
        let mut rows: Vec<WindowRow> = Vec::new();
        unsafe { EnumWindows(visit, &mut rows as *mut Vec<WindowRow> as LPARAM) };
        rows
    }

    fn row_json(row: &WindowRow) -> String {
        format!(
            "{{\"windowId\":{},\"id\":{},\"pid\":{},\"app\":{},\"bundleId\":{},\"title\":{},\"x\":{},\"y\":{},\"width\":{},\"height\":{},\"visible\":{},\"minimized\":{},\"onScreen\":{},\"layer\":0}}",
            row.hwnd, row.hwnd, row.pid, json_str(&row.app), json_str(&row.app), json_str(&row.title),
            row.rect.left, row.rect.top,
            row.rect.right - row.rect.left, row.rect.bottom - row.rect.top,
            row.visible, row.minimized, row.on_screen
        )
    }

    pub fn list_windows() -> Result<String, String> {
        let rows: Vec<String> = collect_windows().iter().filter(|r| r.visible).map(row_json).collect();
        Ok(format!("[{}]", rows.join(",")))
    }

    pub fn front_window_json() -> Result<String, String> {
        let hwnd = unsafe { GetForegroundWindow() };
        if hwnd == 0 { return Ok("null".into()); }
        Ok(collect_windows().iter().find(|r| r.hwnd == hwnd).map(row_json).unwrap_or_else(|| "null".into()))
    }

    pub fn focus_window(hwnd: usize) -> Result<(), String> {
        let h = hwnd as HWND;
        if unsafe { IsWindow(h) } == 0 { return Err("no such window".into()); }
        unsafe {
            // Only restore minimized windows; calling SW_RESTORE unconditionally un-maximizes maximized windows.
            if IsIconic(h) != 0 {
                ShowWindow(h, SW_RESTORE);
            } else if IsWindowVisible(h) == 0 {
                ShowWindow(h, SW_SHOW);
            }
            if SetForegroundWindow(h) != 0 || GetForegroundWindow() == h {
                return Ok(());
            }
            // Background helper processes hit Windows' Foreground Lock; temporarily attach to the foreground
            // and target input threads to bring the window cleanly to the front.
            let fg = GetForegroundWindow();
            let cur_tid = GetCurrentThreadId();
            let fg_tid = if fg != 0 { GetWindowThreadProcessId(fg, std::ptr::null_mut()) } else { 0 };
            let target_tid = GetWindowThreadProcessId(h, std::ptr::null_mut());
            let attached_fg = fg_tid != 0 && fg_tid != cur_tid && AttachThreadInput(cur_tid, fg_tid, 1) != 0;
            let attached_target = target_tid != 0 && target_tid != cur_tid && target_tid != fg_tid && AttachThreadInput(cur_tid, target_tid, 1) != 0;
            let _ = BringWindowToTop(h);
            let ok = SetForegroundWindow(h);
            if attached_target {
                AttachThreadInput(cur_tid, target_tid, 0);
            }
            if attached_fg {
                AttachThreadInput(cur_tid, fg_tid, 0);
            }
            if ok == 0 && GetForegroundWindow() != h {
                return Err(last_error("SetForegroundWindow"));
            }
        }
        Ok(())
    }

    pub fn cursor() -> Result<(i32, i32), String> {
        let mut p = POINT { x: 0, y: 0 };
        if unsafe { GetCursorPos(&mut p) } == 0 { return Err(last_error("GetCursorPos")); }
        Ok((p.x, p.y))
    }
    pub fn set_cursor(x: i32, y: i32) -> Result<(), String> {
        if unsafe { SetCursorPos(x, y) } == 0 { return Err(last_error("SetCursorPos")); }
        Ok(())
    }

    fn mouse_input(flags: u32, dx: i32, dy: i32, data: u32) -> INPUT {
        INPUT { kind: INPUT_MOUSE, u: INPUTUNION { mi: MOUSEINPUT { dx, dy, mouse_data: data, flags, time: 0, extra: 0 } } }
    }
    fn send(inputs: &[INPUT]) -> Result<(), String> {
        if inputs.is_empty() { return Ok(()); }
        let sent = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), std::mem::size_of::<INPUT>() as i32) };
        if sent as usize != inputs.len() { return Err(last_error("SendInput")); }
        Ok(())
    }
    fn abs_coords(x: i32, y: i32) -> (i32, i32) {
        unsafe {
            let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
            let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
            let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN).max(2);
            let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN).max(2);
            ((((x - vx) as i64 * 65535) / (vw as i64 - 1)) as i32, (((y - vy) as i64 * 65535) / (vh as i64 - 1)) as i32)
        }
    }
    fn move_abs(x: i32, y: i32) -> Result<(), String> {
        let (nx, ny) = abs_coords(x, y);
        send(&[mouse_input(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, nx, ny, 0)])
    }

    pub fn click(x: i32, y: i32, button: &str, count: u32) -> Result<(), String> {
        let (down, up) = match button {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
        };
        set_cursor(x, y)?;
        thread::sleep(Duration::from_millis(15));
        for _ in 0..count.clamp(1, 3) {
            send(&[mouse_input(down, 0, 0, 0)])?;
            thread::sleep(Duration::from_millis(12));
            send(&[mouse_input(up, 0, 0, 0)])?;
            thread::sleep(Duration::from_millis(30));
        }
        Ok(())
    }

    pub fn scroll(x: i32, y: i32, dy: i32) -> Result<(), String> {
        let (steps, step) = scroll_wheel_steps(dy);
        if steps == 0 || step == 0 {
            return Ok(());
        }
        set_cursor(x, y)?;
        for _ in 0..steps {
            send(&[mouse_input(MOUSEEVENTF_WHEEL, 0, 0, step as u32)])?;
            thread::sleep(Duration::from_millis(8));
        }
        Ok(())
    }

    pub fn drag(x1: i32, y1: i32, x2: i32, y2: i32) -> Result<(), String> {
        set_cursor(x1, y1)?;
        thread::sleep(Duration::from_millis(20));
        send(&[mouse_input(MOUSEEVENTF_LEFTDOWN, 0, 0, 0)])?;
        let steps = 12;
        let mut move_err: Option<String> = None;
        for i in 1..=steps {
            let t = i as f64 / steps as f64;
            let x = x1 + ((x2 - x1) as f64 * t).round() as i32;
            let y = y1 + ((y2 - y1) as f64 * t).round() as i32;
            if let Err(err) = move_abs(x, y) {
                move_err = Some(err);
                break;
            }
            thread::sleep(Duration::from_millis(10));
        }
        // Always release the left mouse button even if SendInput fails mid-drag (e.g. crossing UIPI/elevated windows).
        let up_res = send(&[mouse_input(MOUSEEVENTF_LEFTUP, 0, 0, 0)]);
        if let Some(err) = move_err {
            return Err(err);
        }
        up_res?;
        Ok(())
    }

    fn key_event(vk: u16, up: bool) -> INPUT {
        let mut flags = if up { KEYEVENTF_KEYUP } else { 0 };
        if is_extended_vk(vk) {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        INPUT { kind: INPUT_KEYBOARD, u: INPUTUNION { ki: KEYBDINPUT { vk, scan: 0, flags, time: 0, extra: 0 } } }
    }
    fn unicode_event(unit: u16, up: bool) -> INPUT {
        INPUT { kind: INPUT_KEYBOARD, u: INPUTUNION { ki: KEYBDINPUT { vk: 0, scan: unit, flags: KEYEVENTF_UNICODE | if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, extra: 0 } } }
    }

    pub fn key_chord(key: &str, ctrl: bool, alt: bool, shift: bool, win: bool) -> Result<(), String> {
        let mut mods: Vec<u16> = Vec::new();
        if ctrl { mods.push(0x11); }
        if alt { mods.push(0x12); }
        if shift { mods.push(0x10); }
        if win { mods.push(0x5B); }

        let mut vk = vk_for_key(key);
        if vk.is_none() {
            let chars: Vec<char> = key.chars().collect();
            if chars.len() == 1 && (chars[0] as u32) <= 0xFFFF {
                let scanned = unsafe { VkKeyScanW(chars[0] as u16) };
                if scanned != -1 {
                    let code = (scanned & 0xFF) as u16;
                    let state = (scanned >> 8) & 0xFF;
                    if (state & 1) != 0 && !shift { mods.push(0x10); }
                    if (state & 2) != 0 && !ctrl { mods.push(0x11); }
                    if (state & 4) != 0 && !alt { mods.push(0x12); }
                    vk = Some(code);
                }
            }
        }

        let mut seq: Vec<INPUT> = Vec::new();
        for m in &mods { seq.push(key_event(*m, false)); }
        match vk {
            Some(code) => {
                seq.push(key_event(code, false));
                seq.push(key_event(code, true));
            }
            None => {
                let chars: Vec<char> = key.chars().collect();
                if chars.len() != 1 { return Err(format!("unknown key: {key}")); }
                let mut units = [0u16; 2];
                for unit in chars[0].encode_utf16(&mut units) {
                    seq.push(unicode_event(*unit, false));
                    seq.push(unicode_event(*unit, true));
                }
            }
        }
        for m in mods.iter().rev() { seq.push(key_event(*m, true)); }
        send(&seq)
    }

    pub fn type_text(text: &str) -> Result<(), String> {
        for step in plan_type_text(text) {
            match step {
                TypeStep::Vk(vk) => send(&[key_event(vk, false), key_event(vk, true)])?,
                TypeStep::Unicode(unit) => send(&[unicode_event(unit, false), unicode_event(unit, true)])?,
            }
            thread::sleep(Duration::from_millis(1));
        }
        Ok(())
    }

    pub fn set_glass(hwnd: usize, on: bool, dark: bool) -> Result<String, String> {
        let h = hwnd as HWND;
        if unsafe { IsWindow(h) } == 0 { return Err("no such window".into()); }
        unsafe {
            let dm: i32 = if dark { 1 } else { 0 };
            let _ = DwmSetWindowAttribute(h, DWMWA_USE_IMMERSIVE_DARK_MODE, &dm as *const _ as *const c_void, 4);
            if !on {
                let none: i32 = 1; // DWMSBT_NONE
                let _ = DwmSetWindowAttribute(h, DWMWA_SYSTEMBACKDROP_TYPE, &none as *const _ as *const c_void, 4);
                let mut accent = ACCENTPOLICY { state: 0, flags: 0, color: 0, anim: 0 };
                let mut data = WINCOMPATTRDATA { attr: WCA_ACCENT_POLICY, data: &mut accent as *mut _ as *mut c_void, size: std::mem::size_of::<ACCENTPOLICY>() };
                let _ = set_window_composition_attribute(h, &mut data);
                return Ok("none".into());
            }
            // Windows 11 22H2+: an acrylic system backdrop behind the transparent parts of the window (the sidebar).
            let acrylic: i32 = 3; // DWMSBT_TRANSIENTWINDOW
            if DwmSetWindowAttribute(h, DWMWA_SYSTEMBACKDROP_TYPE, &acrylic as *const _ as *const c_void, 4) == 0 {
                return Ok("acrylic".into());
            }
            // Windows 10: blur-behind (undocumented but stable since 1803), tinted with the window's own colour.
            let mut accent = ACCENTPOLICY { state: 4 /* ACCENT_ENABLE_ACRYLICBLURBEHIND */, flags: 2, color: if dark { 0xCC1E1F1F } else { 0xCCF5F7F7 }, anim: 0 };
            let mut data = WINCOMPATTRDATA { attr: WCA_ACCENT_POLICY, data: &mut accent as *mut _ as *mut c_void, size: std::mem::size_of::<ACCENTPOLICY>() };
            if set_window_composition_attribute(h, &mut data) != 0 { Ok("blur-behind".into()) }
            else { Err(last_error("SetWindowCompositionAttribute")) }
        }
    }

    pub fn set_wake(on: bool, display: bool) -> Result<(), String> {
        let flags = if on {
            ES_CONTINUOUS | ES_SYSTEM_REQUIRED | if display { ES_DISPLAY_REQUIRED } else { 0 }
        } else {
            ES_CONTINUOUS
        };
        if unsafe { SetThreadExecutionState(flags) } == 0 { return Err(last_error("SetThreadExecutionState")); }
        Ok(())
    }

    pub fn displays() -> Result<String, String> {
        unsafe extern "system" fn visit(monitor: HMONITOR, _hdc: HDC, _clip: *mut RECT, lparam: LPARAM) -> BOOL {
            let out = &mut *(lparam as *mut Vec<String>);
            let mut info = MONITORINFOEXW { cb_size: std::mem::size_of::<MONITORINFOEXW>() as u32, rc_monitor: RECT { left: 0, top: 0, right: 0, bottom: 0 }, rc_work: RECT { left: 0, top: 0, right: 0, bottom: 0 }, flags: 0, device: [0u16; 32] };
            if GetMonitorInfoW(monitor, &mut info) != 0 {
                let r = info.rc_monitor;
                let scale = monitor_scale(monitor);
                let device = from_wide(&info.device);
                out.push(format!(
                    "{{\"id\":{monitor},\"device\":{},\"x\":{},\"y\":{},\"width\":{},\"height\":{},\"workX\":{},\"workY\":{},\"workWidth\":{},\"workHeight\":{},\"primary\":{},\"scale\":{scale}}}",
                    json_str(&device),
                    r.left, r.top, r.right - r.left, r.bottom - r.top,
                    info.rc_work.left, info.rc_work.top, info.rc_work.right - info.rc_work.left, info.rc_work.bottom - info.rc_work.top,
                    (info.flags & 1) != 0
                ));
            }
            1
        }
        let mut out: Vec<String> = Vec::new();
        unsafe { EnumDisplayMonitors(0, std::ptr::null(), visit, &mut out as *mut Vec<String> as LPARAM) };
        Ok(format!("[{}]", out.join(",")))
    }

    fn read_dibits(mem: HDC, bmp: HBITMAP, width: i32, height: i32) -> Result<Vec<u8>, String> {
        let mut info = BITMAPINFO {
            header: BITMAPINFOHEADER {
                size: std::mem::size_of::<BITMAPINFOHEADER>() as u32, width, height: -height,
                planes: 1, bitcount: 32, compression: 0, size_image: 0, xppm: 0, yppm: 0, clr_used: 0, clr_important: 0,
            },
            colors: [0],
        };
        let mut pixels = vec![0u8; (width as usize) * (height as usize) * 4];
        let lines = unsafe { GetDIBits(mem, bmp, 0, height as u32, pixels.as_mut_ptr() as *mut c_void, &mut info, 0) };
        if lines == 0 { return Err("GetDIBits failed".into()); }
        Ok(pixels)
    }

    fn grab(dc_src: HDC, src_x: i32, src_y: i32, width: i32, height: i32, out_path: &str) -> Result<String, String> {
        if width <= 0 || height <= 0 { return Err("empty capture area".into()); }
        unsafe {
            let mem = CreateCompatibleDC(dc_src);
            if mem == 0 { return Err("CreateCompatibleDC failed".into()); }
            let bmp = CreateCompatibleBitmap(dc_src, width, height);
            if bmp == 0 {
                DeleteDC(mem);
                return Err("CreateCompatibleBitmap failed".into());
            }
            let old = SelectObject(mem, bmp);
            let copied = BitBlt(mem, 0, 0, width, height, dc_src, src_x, src_y, SRCCOPY | CAPTUREBLT);
            let pixels = if copied != 0 { read_dibits(mem, bmp, width, height) } else { Err("BitBlt failed".into()) };
            SelectObject(mem, old);
            DeleteObject(bmp);
            DeleteDC(mem);
            let pixels = pixels?;
            std::fs::write(out_path, &pixels).map_err(|e| format!("cannot write capture: {e}"))?;
            Ok(format!("{{\"width\":{width},\"height\":{height},\"bytes\":{}}}", pixels.len()))
        }
    }

    pub fn capture_screen(out_path: &str) -> Result<String, String> {
        unsafe {
            let x = GetSystemMetrics(SM_XVIRTUALSCREEN);
            let y = GetSystemMetrics(SM_YVIRTUALSCREEN);
            let w = GetSystemMetrics(SM_CXVIRTUALSCREEN);
            let h = GetSystemMetrics(SM_CYVIRTUALSCREEN);
            let screen = GetDC(0);
            let result = grab(screen, x, y, w, h, out_path);
            ReleaseDC(0, screen);
            match result {
                Ok(dims) => Ok(format!("{{\"x\":{x},\"y\":{y},{}}}", &dims[1..])),
                Err(e) => Err(e),
            }
        }
    }

    pub fn capture_window(hwnd: usize, out_path: &str) -> Result<String, String> {
        let h = hwnd as HWND;
        if unsafe { IsWindow(h) } == 0 { return Err("no such window".into()); }
        let ext = window_rect(h);
        let ext_w = ext.right - ext.left;
        let ext_h = ext.bottom - ext.top;
        if ext_w <= 0 || ext_h <= 0 { return Err("the window has no visible area".into()); }

        let mut wr = ext;
        unsafe { let _ = GetWindowRect(h, &mut wr); }
        let wr_w = wr.right - wr.left;
        let wr_h = wr.bottom - wr.top;

        // Prefer PrintWindow(PW_RENDERFULLCONTENT) so occluded/background windows capture their own surface
        // instead of whatever foreground window covers them on the desktop DC.
        if wr_w > 0 && wr_h > 0 {
            unsafe {
                let screen = GetDC(0);
                if screen != 0 {
                    let mem = CreateCompatibleDC(screen);
                    let bmp = if mem != 0 { CreateCompatibleBitmap(screen, wr_w, wr_h) } else { 0 };
                    let printed = if mem != 0 && bmp != 0 {
                        let old = SelectObject(mem, bmp);
                        let ok = PrintWindow(h, mem, PW_RENDERFULLCONTENT) != 0 || PrintWindow(h, mem, 0) != 0;
                        let pixels = if ok { read_dibits(mem, bmp, wr_w, wr_h).ok() } else { None };
                        SelectObject(mem, old);
                        pixels
                    } else {
                        None
                    };
                    if bmp != 0 { DeleteObject(bmp); }
                    if mem != 0 { DeleteDC(mem); }
                    ReleaseDC(0, screen);

                    if let Some(full_pixels) = printed {
                        let dx = (ext.left - wr.left).max(0);
                        let dy = (ext.top - wr.top).max(0);
                        let (out_x, out_y, out_w, out_h, out_bytes) =
                            if dx + ext_w <= wr_w && dy + ext_h <= wr_h && (dx > 0 || dy > 0 || ext_w != wr_w || ext_h != wr_h) {
                                let mut cropped = Vec::with_capacity((ext_w as usize) * (ext_h as usize) * 4);
                                let src_stride = (wr_w as usize) * 4;
                                let row_bytes = (ext_w as usize) * 4;
                                let x_off = (dx as usize) * 4;
                                for row in 0..(ext_h as usize) {
                                    let start = ((dy as usize) + row) * src_stride + x_off;
                                    cropped.extend_from_slice(&full_pixels[start..start + row_bytes]);
                                }
                                (ext.left, ext.top, ext_w, ext_h, cropped)
                            } else {
                                (wr.left, wr.top, wr_w, wr_h, full_pixels)
                            };
                        std::fs::write(out_path, &out_bytes).map_err(|e| format!("cannot write capture: {e}"))?;
                        return Ok(format!(
                            "{{\"windowId\":{hwnd},\"x\":{out_x},\"y\":{out_y},\"width\":{out_w},\"height\":{out_h},\"bytes\":{}}}",
                            out_bytes.len()
                        ));
                    }
                }
            }
        }

        // Fallback to desktop BitBlt if PrintWindow failed.
        unsafe {
            let screen = GetDC(0);
            let result = grab(screen, ext.left, ext.top, ext_w, ext_h, out_path);
            ReleaseDC(0, screen);
            match result {
                Ok(dims) => Ok(format!("{{\"windowId\":{hwnd},\"x\":{},\"y\":{},{}}}", ext.left, ext.top, &dims[1..])),
                Err(e) => Err(e),
            }
        }
    }

    // --- Windows speech recognition (dictation): System.Speech (SAPI) through powershell.exe, which ships with Windows.
    // Availability lists the installed recognizers (one per installed speech language); speech_run records one dictation
    // session into <dir>/events.jsonl until <dir>/control appears (“stop”, or “cancel” to drop the last words).
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    fn create_kill_on_close_job(child_handle: HANDLE) -> Option<HANDLE> {
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job == 0 {
                return None;
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.basic_limit_information.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let ok = SetInformationJobObject(
                job,
                JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS,
                &info as *const _ as *const c_void,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            if ok == 0 || AssignProcessToJobObject(job, child_handle) == 0 {
                CloseHandle(job);
                return None;
            }
            Some(job)
        }
    }

    pub fn speech_availability() -> Result<String, String> {
        let script = "try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}; $OutputEncoding = New-Object System.Text.UTF8Encoding($false); Add-Type -AssemblyName System.Speech; [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | ForEach-Object { $_.Culture.Name }";
        let out = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("cannot run powershell.exe: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout);
        let locales: Vec<String> = text.lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty() && l.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).collect();
        let items: Vec<String> = locales.iter().map(|l| json_str(l)).collect();
        Ok(format!("{{\"locales\":[{}]}}", items.join(",")))
    }

    pub fn speech_run(dir: &str, locale: &str) -> Result<String, String> {
        let script_path = format!("{dir}\\speech.ps1");
        let events_path = format!("{dir}\\events.jsonl");
        let control_path = format!("{dir}\\control");
        let script_bytes = speech_script_bytes(dir, locale);
        std::fs::write(&script_path, &script_bytes).map_err(|e| format!("cannot write the speech script: {e}"))?;

        let mut cmd = Command::new("powershell.exe");
        cmd.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", &script_path])
            .env("OPENCLAUDE_SPEECH_EVENTS", &events_path)
            .env("OPENCLAUDE_SPEECH_CONTROL", &control_path)
            .creation_flags(CREATE_NO_WINDOW);
        let trimmed_locale = locale.trim();
        if trimmed_locale.is_empty() {
            cmd.env_remove("OPENCLAUDE_SPEECH_LOCALE");
        } else {
            cmd.env("OPENCLAUDE_SPEECH_LOCALE", trimmed_locale);
        }

        let mut child = cmd.spawn().map_err(|e| format!("cannot run powershell.exe: {e}"))?;
        let job = create_kill_on_close_job(child.as_raw_handle() as HANDLE);
        let status_res = child.wait();
        if let Some(j) = job {
            unsafe { CloseHandle(j); }
        }
        let status = status_res.map_err(|e| format!("powershell.exe wait failed: {e}"))?;
        Ok(format!("{{\"exited\":{}}}", status.success()))
    }
}
#[cfg(windows)]
pub use imp::*;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speech_script_guards_console_output_encoding() {
        let bytes = speech_script_bytes(r"C:\Temp\speech", "en-US");
        let text = std::str::from_utf8(&bytes[3..]).expect("valid UTF-8");
        assert!(
            text.contains("try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}"),
            "Console::OutputEncoding must be wrapped in try/catch under ErrorActionPreference=Stop"
        );
        for line in text.lines() {
            assert!(
                !line.trim_start().starts_with("[Console]::OutputEncoding"),
                "found unguarded Console::OutputEncoding line: {line}"
            );
        }
    }
}
