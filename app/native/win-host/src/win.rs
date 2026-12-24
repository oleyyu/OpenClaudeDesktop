// Win32 bindings for win-host. No crates: raw extern "system" declarations against user32, gdi32, dwmapi
// and kernel32. Every function returns Result<_, String> with a short message on failure.
#![allow(non_snake_case, non_camel_case_types)]

#[cfg(not(windows))]
mod imp {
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
    use std::path::Path;
    use std::thread;
    use std::time::Duration;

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
        fn ShowWindow(hwnd: HWND, cmd: i32) -> BOOL;
        fn GetCursorPos(point: *mut POINT) -> BOOL;
        fn SetCursorPos(x: i32, y: i32) -> BOOL;
        fn SendInput(count: u32, inputs: *const INPUT, size: i32) -> u32;
        fn GetSystemMetrics(index: i32) -> i32;
        fn GetDC(hwnd: HWND) -> HDC;
        fn ReleaseDC(hwnd: HWND, hdc: HDC) -> i32;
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
        fn GetModuleHandleW(name: *const u16) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> *const c_void;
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
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    const KEYEVENTF_UNICODE: u32 = 0x0004;
    const ES_CONTINUOUS: u32 = 0x8000_0000;
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    const ES_DISPLAY_REQUIRED: u32 = 0x0000_0002;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOOLWINDOW: isize = 0x0000_0080;
    const DWMWA_EXTENDED_FRAME_BOUNDS: u32 = 9;
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;
    const WCA_ACCENT_POLICY: u32 = 19;
    const SRCCOPY: u32 = 0x00CC_0020;
    const CAPTUREBLT: u32 = 0x4000_0000;
    #[allow(dead_code)]
    const _UNUSED_CAPTUREBLT: u32 = CAPTUREBLT;
    const SM_XVIRTUALSCREEN: i32 = 76;
    const SM_YVIRTUALSCREEN: i32 = 77;
    const SM_CXVIRTUALSCREEN: i32 = 78;
    const SM_CYVIRTUALSCREEN: i32 = 79;

    // SetWindowCompositionAttribute is undocumented and not in user32.lib: resolve it from user32.dll at run time.
    fn set_window_composition_attribute(hwnd: HWND, data: *mut WINCOMPATTRDATA) -> BOOL {
        let module: Vec<u16> = "user32.dll\0".encode_utf16().collect();
        unsafe {
            let m = GetModuleHandleW(module.as_ptr());
            if m == 0 { return 0; }
            let p = GetProcAddress(m, b"SetWindowCompositionAttribute\0".as_ptr());
            if p.is_null() { return 0; }
            let f: unsafe extern "system" fn(HWND, *mut WINCOMPATTRDATA) -> BOOL = std::mem::transmute(p);
            f(hwnd, data)
        }
    }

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

    fn collect_windows() -> Vec<WindowRow> {
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let rows = &mut *(lparam as *mut Vec<WindowRow>);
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
        if unsafe { IsWindow(hwnd as HWND) } == 0 { return Err("no such window".into()); }
        unsafe { ShowWindow(hwnd as HWND, 9 /* SW_RESTORE */); }
        if unsafe { SetForegroundWindow(hwnd as HWND) } == 0 { return Err(last_error("SetForegroundWindow")); }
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
        set_cursor(x, y)?;
        let steps = dy.abs().clamp(1, 40);
        let step = (dy as f64 / steps as f64 * 120.0).round() as i32;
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
        for i in 1..=steps {
            let t = i as f64 / steps as f64;
            let x = x1 + ((x2 - x1) as f64 * t).round() as i32;
            let y = y1 + ((y2 - y1) as f64 * t).round() as i32;
            move_abs(x, y)?;
            thread::sleep(Duration::from_millis(10));
        }
        send(&[mouse_input(MOUSEEVENTF_LEFTUP, 0, 0, 0)])?;
        Ok(())
    }

    fn vk_for_key(key: &str) -> Option<u16> {
        let lower = key.to_ascii_lowercase();
        let named: Option<u16> = match lower.as_str() {
            "enter" | "return" => Some(0x0D), "tab" => Some(0x09), "escape" | "esc" => Some(0x1B),
            "space" => Some(0x20), "backspace" => Some(0x08), "delete" | "del" => Some(0x2E),
            "insert" | "ins" => Some(0x2D), "home" => Some(0x24), "end" => Some(0x23),
            "pageup" | "page_up" => Some(0x21), "pagedown" | "page_down" => Some(0x22),
            "up" | "arrowup" => Some(0x26), "down" | "arrowdown" => Some(0x28),
            "left" | "arrowleft" => Some(0x25), "right" | "arrowright" => Some(0x27),
            "printscreen" => Some(0x2C), "capslock" => Some(0x14), "numlock" => Some(0x90), "scrolllock" => Some(0x91),
            "minus" => Some(0xBD), "equals" | "equal" => Some(0xBB), "comma" => Some(0xBC), "period" => Some(0xBE),
            "slash" => Some(0xBF), "backslash" => Some(0xDC), "semicolon" => Some(0xBA), "quote" => Some(0xDE),
            "bracketleft" => Some(0xDB), "bracketright" => Some(0xDD), "grave" => Some(0xC0),
            _ => None,
        };
        if named.is_some() { return named; }
        if let Some(rest) = lower.strip_prefix('f') {
            if let Ok(n) = rest.parse::<u16>() { if (1..=12).contains(&n) { return Some(0x70 + n - 1); } }
        }
        let chars: Vec<char> = key.chars().collect();
        if chars.len() == 1 {
            let c = chars[0].to_ascii_uppercase();
            if c.is_ascii_uppercase() || c.is_ascii_digit() { return Some(c as u16); }
        }
        None
    }

    fn key_event(vk: u16, up: bool) -> INPUT {
        INPUT { kind: INPUT_KEYBOARD, u: INPUTUNION { ki: KEYBDINPUT { vk, scan: 0, flags: if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, extra: 0 } } }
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
        let vk = vk_for_key(key);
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
        for ch in text.chars() {
            let mut units = [0u16; 2];
            for unit in ch.encode_utf16(&mut units) {
                send(&[unicode_event(*unit, false), unicode_event(*unit, true)])?;
                thread::sleep(Duration::from_millis(1));
            }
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
                out.push(format!(
                    "{{\"id\":{monitor},\"x\":{},\"y\":{},\"width\":{},\"height\":{},\"workX\":{},\"workY\":{},\"workWidth\":{},\"workHeight\":{},\"primary\":{},\"scale\":1}}",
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

    fn grab(dc_src: HDC, src_x: i32, src_y: i32, width: i32, height: i32, out_path: &str) -> Result<String, String> {
        if width <= 0 || height <= 0 { return Err("empty capture area".into()); }
        unsafe {
            let mem = CreateCompatibleDC(dc_src);
            if mem == 0 { return Err("CreateCompatibleDC failed".into()); }
            let bmp = CreateCompatibleBitmap(dc_src, width, height);
            let old = SelectObject(mem, bmp);
            let copied = BitBlt(mem, 0, 0, width, height, dc_src, src_x, src_y, SRCCOPY | CAPTUREBLT);
            if copied == 0 {
                SelectObject(mem, old); DeleteObject(bmp); DeleteDC(mem);
                return Err("BitBlt failed".into());
            }
            let mut info = BITMAPINFO {
                header: BITMAPINFOHEADER {
                    size: std::mem::size_of::<BITMAPINFOHEADER>() as u32, width, height: -height,
                    planes: 1, bitcount: 32, compression: 0, size_image: 0, xppm: 0, yppm: 0, clr_used: 0, clr_important: 0,
                },
                colors: [0],
            };
            let mut pixels = vec![0u8; (width as usize) * (height as usize) * 4];
            let lines = GetDIBits(mem, bmp, 0, height as u32, pixels.as_mut_ptr() as *mut c_void, &mut info, 0);
            SelectObject(mem, old); DeleteObject(bmp); DeleteDC(mem);
            if lines == 0 { return Err("GetDIBits failed".into()); }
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

    // --- Windows speech recognition (dictation): System.Speech (SAPI) through powershell.exe, which ships with Windows.
    // Availability lists the installed recognizers (one per installed speech language); speech_run records one dictation
    // session into <dir>/events.jsonl until <dir>/control appears (“stop”, or “cancel” to drop the last words).
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    pub fn speech_availability() -> Result<String, String> {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let script = "Add-Type -AssemblyName System.Speech; [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | ForEach-Object { $_.Culture.Name }";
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

    fn ps_quote(text: &str) -> String {
        text.replace('\'', "''")
    }

    pub fn speech_run(dir: &str, locale: &str) -> Result<String, String> {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let events = ps_quote(&format!("{dir}\\events.jsonl"));
        let control = ps_quote(&format!("{dir}\\control"));
        let culture = if locale.trim().is_empty() { "[System.Globalization.CultureInfo]::CurrentUICulture.Name".to_string() } else { format!("'{}'", ps_quote(locale.trim())) };
        let script = format!(
            "$ErrorActionPreference = 'Stop'\n\
$events = '{events}'\n\
$control = '{control}'\n\
function Emit($j) {{ Add-Content -LiteralPath $events -Value $j -Encoding UTF8 }}\n\
function Clean($t) {{ return (($t -replace '[\\r\\n]+', ' ') -replace '\\\\', '/' -replace '\"', \"'\") }}\n\
try {{\n\
  Add-Type -AssemblyName System.Speech\n\
  $culture = {culture}\n\
  $engine = New-Object -TypeName System.Speech.Recognition.SpeechRecognitionEngine -ArgumentList ([System.Globalization.CultureInfo]::new($culture))\n\
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))\n\
  $engine.SetInputToDefaultAudioDevice()\n\
  $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(90)\n\
  $engine.BabbleTimeout = [TimeSpan]::FromSeconds(0)\n\
  $engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(650)\n\
  while (-not (Test-Path -LiteralPath $control)) {{\n\
    $r = $engine.Recognize([TimeSpan]::FromMilliseconds(200))\n\
    if ($null -ne $r -and $r.Text) {{ Emit (@{{kind='final'; text=(Clean $r.Text)}} | ConvertTo-Json -Compress) }}\n\
  }}\n\
  $engine.Dispose()\n\
  Emit (@{{kind='idle'}} | ConvertTo-Json -Compress)\n\
}} catch {{\n\
  $m = Clean $_.Exception.Message\n\
  Emit (@{{kind='error'; message=$m}} | ConvertTo-Json -Compress)\n\
}}\n"
        );
        let script_path = format!("{dir}\\speech.ps1");
        std::fs::write(&script_path, script).map_err(|e| format!("cannot write the speech script: {e}"))?;
        let status = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", &script_path])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| format!("cannot run powershell.exe: {e}"))?;
        Ok(format!("{{\"exited\":{}}}", status.success()))
    }

    pub fn capture_window(hwnd: usize, out_path: &str) -> Result<String, String> {
        let h = hwnd as HWND;
        if unsafe { IsWindow(h) } == 0 { return Err("no such window".into()); }
        let rect = window_rect(h);
        let x = rect.left; let y = rect.top;
        let w = rect.right - rect.left; let hgt = rect.bottom - rect.top;
        if w <= 0 || hgt <= 0 { return Err("the window has no visible area".into()); }
        unsafe {
            let screen = GetDC(0);
            let result = grab(screen, x, y, w, hgt, out_path);
            ReleaseDC(0, screen);
            match result {
                Ok(dims) => Ok(format!("{{\"windowId\":{hwnd},\"x\":{x},\"y\":{y},{}}}", &dims[1..])),
                Err(e) => Err(e),
            }
        }
    }
}
#[cfg(windows)]
pub use imp::*;
