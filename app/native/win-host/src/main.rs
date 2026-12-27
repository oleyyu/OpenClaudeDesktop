// win-host: the Windows native backend for the components that the macOS build gets from Swift
// (native/computer-use + native/sidebar-glass) and from macOS-only host commands (pmset / caffeinate).
//
// One small executable, no crates, no external runtime. Every command prints one JSON envelope:
//   {"ok":true,"result":...}   or   {"ok":false,"error":{"code":"...","message":"..."}}
// so electron/win-host.cjs and electron/computer-use/native.cjs can read it as the same call() contract
// the native .node addons use.
//
// Commands:
//   glass <hwnd> <on|off> [dark|light]   DWM system backdrop (acrylic) / blur-behind, the sidebar material
//   wake <on|off> [display]              keep the system / display awake (SetThreadExecutionState)
//   list-windows                         every top-level window: id, pid, app, title, bounds, visible, onScreen
//   front                                frontmost window (or null)
//   focus <hwnd>                         bring a window to the foreground
//   cursor                               pointer position
//   set-cursor <x> <y>                   move the pointer (absolute, virtual-desktop pixels)
//   click <x> <y> [left|right|middle] [count]
//   scroll <x> <y> <dy>
//   drag <x1> <y1> <x2> <y2>
//   key <combo>                          e.g. "ctrl+shift+a", "enter", "f5", a single character
//   type <text>                          type Unicode text
//   capture-screen <out.bw>              virtual desktop -> raw BGRA file + {width,height,x,y}
//   capture-window <hwnd> <out.bw>       one window -> raw BGRA file + {width,height,x,y,windowId}
//   displays                             monitors: id, x, y, width, height, primary
//   info                                 windows + cursor + displays + front in one call

use std::env;
use std::process::ExitCode;

mod win;

fn main() -> ExitCode {
    win::enable_dpi_awareness();
    let args: Vec<String> = env::args().skip(1).collect();
    let out = dispatch(&args);
    println!("{}", out);
    ExitCode::SUCCESS
}

fn err_json(code: &str, message: &str) -> String {
    format!("{{\"ok\":false,\"error\":{{\"code\":{},\"message\":{}}}}}", json_str(code), json_str(message))
}
fn ok_json(result: &str) -> String {
    format!("{{\"ok\":true,\"result\":{}}}", result)
}
fn json_str(value: &str) -> String {
    let mut out = String::with_capacity(value.len() + 2);
    out.push('"');
    for ch in value.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn parse_num(text: &str) -> Result<f64, String> {
    let v = text.trim().parse::<f64>().map_err(|_| format!("not a number: {text}"))?;
    if !v.is_finite() {
        return Err(format!("not a finite number: {text}"));
    }
    Ok(v)
}
fn parse_coord(text: &str) -> Result<i32, String> {
    let v = parse_num(text)?;
    Ok(v.round().clamp(i32::MIN as f64, i32::MAX as f64) as i32)
}
fn parse_hwnd(text: &str) -> Result<usize, String> {
    let t = text.trim();
    let v = if let Some(hex) = t.strip_prefix("0x") { usize::from_str_radix(hex, 16) } else { t.parse::<usize>() };
    v.map_err(|_| format!("not a window handle: {text}"))
}

// Key chord parsing: "ctrl+shift+a", "ctrl++", "+" -> modifier list + key token. Pure, unit-tested.
#[derive(Debug, PartialEq)]
struct Chord {
    ctrl: bool,
    alt: bool,
    shift: bool,
    win: bool,
    key: String,
}

fn parse_chord(text: &str) -> Chord {
    let mut chord = Chord { ctrl: false, alt: false, shift: false, win: false, key: String::new() };
    if text == "+" {
        chord.key = "+".to_string();
        return chord;
    }
    let (mod_slice, explicit_key): (&str, Option<&str>) = if let Some(prefix) = text.strip_suffix("++") {
        (prefix, Some("+"))
    } else {
        (text, None)
    };
    let parts: Vec<&str> = mod_slice.split('+').filter(|p| !p.is_empty()).collect();
    for (i, part) in parts.iter().enumerate() {
        let lower = part.to_ascii_lowercase();
        let is_key_slot = explicit_key.is_none() && i + 1 == parts.len();
        match lower.as_str() {
            "ctrl" | "control" if !is_key_slot => chord.ctrl = true,
            "alt" | "option" if !is_key_slot => chord.alt = true,
            "shift" if !is_key_slot => chord.shift = true,
            "win" | "super" | "cmd" | "meta" if !is_key_slot => chord.win = true,
            _ if explicit_key.is_none() => chord.key = (*part).to_string(),
            _ => {}
        }
    }
    if let Some(k) = explicit_key {
        chord.key = k.to_string();
    }
    if chord.key.is_empty() {
        // A lone "+" or modifier-only string: treat the raw text as the key.
        chord.key = text.to_string();
    }
    chord
}

fn dispatch(args: &[String]) -> String {
    let cmd = args.first().map(|s| s.to_ascii_lowercase()).unwrap_or_default();
    let rest = if args.is_empty() { &args[..] } else { &args[1..] };
    let outcome: Result<String, (String, String)> = match cmd.as_str() {
        "glass" => cmd_glass(rest),
        "wake" => cmd_wake(rest),
        "list-windows" | "windows" => win::list_windows().map(|s| format!("{{\"windows\":{s}}}")).map_err(internal),
        "front" => win::front_window_json().map_err(internal),
        "focus" => cmd_focus(rest),
        "cursor" => win::cursor().map(|(x, y)| format!("{{\"x\":{x},\"y\":{y}}}")).map_err(internal),
        "set-cursor" => cmd_set_cursor(rest),
        "click" => cmd_click(rest),
        "scroll" => cmd_scroll(rest),
        "drag" => cmd_drag(rest),
        "key" => cmd_key(rest),
        "type" => cmd_type(rest),
        "capture-screen" => cmd_capture_screen(rest),
        "capture-window" => cmd_capture_window(rest),
        "displays" => win::displays().map(|s| format!("{{\"displays\":{s}}}")).map_err(internal),
        "speech-availability" => win::speech_availability().map_err(internal),
        "speech-run" => match need(rest, 0, "dir") {
            Ok(dir) => win::speech_run(dir, rest.get(1).map(|s| s.as_str()).unwrap_or("")).map_err(internal),
            Err(error) => Err(error),
        },
        "info" => cmd_info().map_err(|e| ("internal".to_string(), e)),
        "ping" => Ok(format!("{{\"platform\":\"win32\",\"version\":{}}}", json_str(env!("CARGO_PKG_VERSION")))),
        other => Err(("unknown_command".into(), format!("Unknown win-host command: {other}"))),
    };
    match outcome {
        Ok(result) => ok_json(&result),
        Err((code, message)) => err_json(&code, &message),
    }
}

fn internal(message: String) -> (String, String) {
    ("internal".into(), message)
}

fn need<'a>(args: &'a [String], index: usize, name: &str) -> Result<&'a str, (String, String)> {
    args.get(index).map(|s| s.as_str()).ok_or(("invalid_argument".into(), format!("missing argument: {name}")))
}

fn cmd_glass(args: &[String]) -> Result<String, (String, String)> {
    let hwnd = parse_hwnd(need(args, 0, "hwnd")?).map_err(|e| ("invalid_argument".into(), e))?;
    let on = need(args, 1, "on|off")?.to_ascii_lowercase() != "off";
    let dark = args.get(2).map(|v| v.eq_ignore_ascii_case("dark")).unwrap_or(true);
    let applied = win::set_glass(hwnd, on, dark).map_err(|e| ("glass_failed".into(), e))?;
    Ok(format!("{{\"hwnd\":{hwnd},\"on\":{on},\"backdrop\":{}}}", json_str(&applied)))
}

// `wake on [display]` holds the system (or display) awake until its stdin closes or the process is stopped:
// SetThreadExecutionState is per-thread and cleared when the thread exits, so the helper stays alive while it holds.
fn cmd_wake(args: &[String]) -> Result<String, (String, String)> {
    let on = need(args, 0, "on|off")?.to_ascii_lowercase() != "off";
    let display = args.get(1).map(|v| v.eq_ignore_ascii_case("display")).unwrap_or(false);
    win::set_wake(on, display).map_err(|e| ("wake_failed".into(), e))?;
    if on {
        let mut sink = String::new();
        let _ = std::io::Read::read_to_string(&mut std::io::stdin(), &mut sink);
        let _ = win::set_wake(false, false);
    }
    Ok(format!("{{\"awake\":{on},\"display\":{display}}}"))
}

fn cmd_focus(args: &[String]) -> Result<String, (String, String)> {
    let hwnd = parse_hwnd(need(args, 0, "hwnd")?).map_err(|e| ("invalid_argument".into(), e))?;
    win::focus_window(hwnd).map(|_| format!("{{\"focused\":{hwnd}}}")).map_err(|e| ("focus_failed".into(), e))
}

fn cmd_set_cursor(args: &[String]) -> Result<String, (String, String)> {
    let x = parse_coord(need(args, 0, "x")?).map_err(|e| ("invalid_argument".into(), e))?;
    let y = parse_coord(need(args, 1, "y")?).map_err(|e| ("invalid_argument".into(), e))?;
    win::set_cursor(x, y).map(|_| format!("{{\"x\":{x},\"y\":{y}}}")).map_err(|e| ("input_failed".into(), e))
}

fn cmd_click(args: &[String]) -> Result<String, (String, String)> {
    let x = parse_coord(need(args, 0, "x")?).map_err(|e| ("invalid_argument".into(), e))?;
    let y = parse_coord(need(args, 1, "y")?).map_err(|e| ("invalid_argument".into(), e))?;
    let button = args.get(2).map(|s| s.to_ascii_lowercase()).unwrap_or_else(|| "left".into());
    let count = args.get(3).and_then(|s| s.parse::<u32>().ok()).unwrap_or(1).clamp(1, 3);
    win::click(x, y, &button, count).map(|_| format!("{{\"x\":{x},\"y\":{y},\"button\":{},\"count\":{count}}}", json_str(&button)))
        .map_err(|e| ("input_failed".into(), e))
}

fn cmd_scroll(args: &[String]) -> Result<String, (String, String)> {
    let x = parse_coord(need(args, 0, "x")?).map_err(|e| ("invalid_argument".into(), e))?;
    let y = parse_coord(need(args, 1, "y")?).map_err(|e| ("invalid_argument".into(), e))?;
    let dy = parse_coord(need(args, 2, "dy")?).map_err(|e| ("invalid_argument".into(), e))?;
    win::scroll(x, y, dy).map(|_| format!("{{\"x\":{x},\"y\":{y},\"dy\":{dy}}}")).map_err(|e| ("input_failed".into(), e))
}

fn cmd_drag(args: &[String]) -> Result<String, (String, String)> {
    let n = |i: usize, name: &str| -> Result<i32, (String, String)> {
        parse_coord(need(args, i, name)?).map_err(|e| ("invalid_argument".into(), e))
    };
    let (x1, y1, x2, y2) = (n(0, "x1")?, n(1, "y1")?, n(2, "x2")?, n(3, "y2")?);
    win::drag(x1, y1, x2, y2).map(|_| format!("{{\"from\":[{x1},{y1}],\"to\":[{x2},{y2}]}}")).map_err(|e| ("input_failed".into(), e))
}

fn cmd_key(args: &[String]) -> Result<String, (String, String)> {
    let combo = need(args, 0, "combo")?;
    let chord = parse_chord(combo);
    win::key_chord(&chord.key, chord.ctrl, chord.alt, chord.shift, chord.win).map(|_| format!("{{\"sent\":{}}}", json_str(combo)))
        .map_err(|e| ("input_failed".into(), e))
}

fn cmd_type(args: &[String]) -> Result<String, (String, String)> {
    let text = need(args, 0, "text")?;
    win::type_text(text).map(|_| format!("{{\"chars\":{}}}", text.chars().count())).map_err(|e| ("input_failed".into(), e))
}

fn cmd_capture_screen(args: &[String]) -> Result<String, (String, String)> {
    let out = need(args, 0, "out.bw")?;
    win::capture_screen(out).map_err(|e| ("capture_failed".into(), e))
}
fn cmd_capture_window(args: &[String]) -> Result<String, (String, String)> {
    let hwnd = parse_hwnd(need(args, 0, "hwnd")?).map_err(|e| ("invalid_argument".into(), e))?;
    let out = need(args, 1, "out.bw")?;
    win::capture_window(hwnd, out).map_err(|e| ("capture_failed".into(), e))
}

fn cmd_info() -> Result<String, String> {
    let windows = win::list_windows()?;
    let displays = win::displays()?;
    let front = win::front_window_json()?;
    let (cx, cy) = win::cursor()?;
    Ok(format!("{{\"windows\":{windows},\"displays\":{displays},\"front\":{front},\"cursor\":{{\"x\":{cx},\"y\":{cy}}}}}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chord_parses_modifiers_and_key() {
        let c = parse_chord("ctrl+shift+a");
        assert!(c.ctrl && c.shift && !c.alt && !c.win);
        assert_eq!(c.key, "a");
        let c = parse_chord("Alt+F4");
        assert!(c.alt && c.key.eq_ignore_ascii_case("F4"));
    }

    #[test]
    fn chord_keeps_plain_key_and_plus() {
        let c = parse_chord("enter");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (false, false, false, false, "enter"));
        let c = parse_chord("+");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (false, false, false, false, "+"));
        let c = parse_chord("ctrl++");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (true, false, false, false, "+"));
        let c = parse_chord("ctrl+shift++");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (true, false, true, false, "+"));
        let c = parse_chord("ctrl+-");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (true, false, false, false, "-"));
        let c = parse_chord("ctrl+=");
        assert_eq!((c.ctrl, c.alt, c.shift, c.win, c.key.as_str()), (true, false, false, false, "="));
    }

    #[test]
    fn coord_accepts_floats_and_rejects_non_finite() {
        assert_eq!(parse_coord("100.6").unwrap(), 101);
        assert_eq!(parse_coord("-12.4").unwrap(), -12);
        assert_eq!(parse_coord(" 42 ").unwrap(), 42);
        assert!(parse_coord("NaN").is_err());
        assert!(parse_coord("inf").is_err());
        assert!(parse_coord("abc").is_err());
    }

    #[test]
    fn vk_maps_punctuation_and_extended_keys() {
        assert_eq!(win::vk_for_key("-"), Some(0xBD));
        assert_eq!(win::vk_for_key("="), Some(0xBB));
        assert_eq!(win::vk_for_key("+"), Some(0xBB));
        assert_eq!(win::vk_for_key("/"), Some(0xBF));
        assert_eq!(win::vk_for_key("\\"), Some(0xDC));
        assert_eq!(win::vk_for_key("["), Some(0xDB));
        assert_eq!(win::vk_for_key("]"), Some(0xDD));
        assert_eq!(win::vk_for_key(";"), Some(0xBA));
        assert_eq!(win::vk_for_key("'"), Some(0xDE));
        assert_eq!(win::vk_for_key(","), Some(0xBC));
        assert_eq!(win::vk_for_key("."), Some(0xBE));
        assert_eq!(win::vk_for_key("`"), Some(0xC0));
        assert_eq!(win::vk_for_key("f12"), Some(0x7B));
        assert_eq!(win::vk_for_key("f24"), Some(0x87));
        assert!(win::is_extended_vk(0x26)); // Up
        assert!(win::is_extended_vk(0x2E)); // Delete
        assert!(win::is_extended_vk(0x24)); // Home
        assert!(win::is_extended_vk(0x5B)); // LWin
        assert!(!win::is_extended_vk(b'A' as u16));
        assert!(!win::is_extended_vk(0x0D)); // Return
    }

    #[test]
    fn type_plan_maps_newlines_and_tabs_to_vk() {
        let plan = win::plan_type_text("a\r\nb\nc\td");
        assert_eq!(
            plan,
            vec![
                win::TypeStep::Unicode(b'a' as u16),
                win::TypeStep::Vk(0x0D),
                win::TypeStep::Unicode(b'b' as u16),
                win::TypeStep::Vk(0x0D),
                win::TypeStep::Unicode(b'c' as u16),
                win::TypeStep::Vk(0x09),
                win::TypeStep::Unicode(b'd' as u16),
            ]
        );
    }

    #[test]
    fn scroll_wheel_steps_negates_dy_for_win32_direction() {
        assert_eq!(win::scroll_wheel_steps(0), (0, 0));
        // Positive dy scrolls DOWN -> Win32 MOUSEEVENTF_WHEEL expects negative delta.
        let (steps, delta) = win::scroll_wheel_steps(3);
        assert_eq!(steps, 3);
        assert_eq!(delta, -120);
        // Negative dy scrolls UP -> Win32 MOUSEEVENTF_WHEEL expects positive delta.
        let (steps_up, delta_up) = win::scroll_wheel_steps(-2);
        assert_eq!(steps_up, 2);
        assert_eq!(delta_up, 120);
    }

    #[test]
    fn speech_script_has_utf8_bom_async_recognition_and_no_quote_mangling() {
        let bytes = win::speech_script_bytes(r"C:\Users\张三\AppData\Local\Temp\o'clock", "en-US");
        assert_eq!(&bytes[..3], &[0xEF, 0xBB, 0xBF], "speech.ps1 must begin with UTF-8 BOM");
        let text = std::str::from_utf8(&bytes[3..]).expect("valid UTF-8");
        assert!(text.contains(r"C:\Users\张三\AppData\Local\Temp\o''clock\events.jsonl"), "single quotes escaped and UTF-8 preserved");
        assert!(text.contains("OPENCLAUDE_SPEECH_EVENTS"));
        assert!(text.contains("RecognizeAsync("));
        assert!(text.contains("SpeechHypothesized"));
        assert!(text.contains("SpeechRecognized"));
        assert!(text.contains("FileShare]::ReadWrite"));
        assert!(!text.contains("FromMilliseconds(200)"), "must not restart Recognize() every 200ms");
        assert!(!text.contains("BabbleTimeout = [TimeSpan]::FromSeconds(0)"), "BabbleTimeout must be finite");
        assert!(!text.contains("-replace '\\\\', '/'"), "must not mangle backslashes");
        assert!(!text.contains("-replace '\"', \"'\""), "must not mangle double quotes");
    }

    #[test]
    fn json_escapes_control_and_quotes() {
        assert_eq!(json_str("a\"b\\c\n"), "\"a\\\"b\\\\c\\n\"");
        assert_eq!(json_str("\u{1}"), "\"\\u0001\"");
    }

    #[test]
    fn errors_are_envelopes() {
        let out = dispatch(&["nope".into()]);
        assert!(out.starts_with("{\"ok\":false,\"error\":{\"code\":\"unknown_command\""));
    }

    #[test]
    fn ping_reports_platform() {
        let out = dispatch(&["ping".into()]);
        assert!(out.contains("\"platform\":\"win32\""));
    }
}
