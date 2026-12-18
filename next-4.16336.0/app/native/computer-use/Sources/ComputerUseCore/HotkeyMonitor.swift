import Foundation
import CoreGraphics
import ApplicationServices
import AppKit

/// Global listen-only modifier-hold and double-tap monitor for desktop voice shortcuts
/// (official Claude Desktop 19.39161.1: Quick Entry double-tap Option, Quick Entry Caps Lock
/// hold / double-tap dictation, and Sable Otter hold-to-dictate / hold-to-talk modifier keys).
///
/// Runs a passive `kCGEventTapOptionListenOnly` CGEventTap on a dedicated CFRunLoop thread
/// (same architecture as `WatchRecorder`), observing `.flagsChanged` and `.keyDown`.
/// Events queue into a lock-protected ring buffer that the Electron main process drains via
/// `hotkeyMonitorDrain`.
public final class HotkeyMonitor: @unchecked Sendable {
    public static let shared = HotkeyMonitor()

    // macOS virtual key codes for side-specific modifiers & Escape.
    private static let kVK_RightCommand: Int64 = 54
    private static let kVK_Command: Int64 = 55
    private static let kVK_CapsLock: Int64 = 57
    private static let kVK_Option: Int64 = 58
    private static let kVK_RightOption: Int64 = 61
    private static let kVK_Function: Int64 = 63
    private static let kVK_Escape: Int64 = 53

    // IOKit / NSEvent device-dependent modifier masks (distinguish left vs right Cmd/Opt).
    private static let NX_DEVICELCMDKEYMASK: UInt64 = 0x0000_0008
    private static let NX_DEVICERCMDKEYMASK: UInt64 = 0x0000_0010
    private static let NX_DEVICELALTKEYMASK: UInt64 = 0x0000_0020
    private static let NX_DEVICERALTKEYMASK: UInt64 = 0x0000_0040

    private static let doubleTapWindowSec: TimeInterval = 0.45
    private static let capsDoubleTapWindowSec: TimeInterval = 0.60
    private static let maxBuffered = 512

    public struct Config {
        public var doubleTapOption: Bool = false
        public var quickEntryDictation: String = "off" // "off" | "capslock" | "double-tap-capslock"
        public var holdDictate: String = "off"         // "off" | "right-command" | "right-option" | "fn" | "capslock" | "right-command+right-option"
        public var holdTalk: String = "off"            // same values

        public init(doubleTapOption: Bool = false, quickEntryDictation: String = "off", holdDictate: String = "off", holdTalk: String = "off") {
            self.doubleTapOption = doubleTapOption
            self.quickEntryDictation = quickEntryDictation
            self.holdDictate = holdDictate
            self.holdTalk = holdTalk
        }

        var needsTap: Bool {
            doubleTapOption
                || quickEntryDictation == "capslock"
                || quickEntryDictation == "double-tap-capslock"
                || (holdDictate != "off" && !holdDictate.isEmpty)
                || (holdTalk != "off" && !holdTalk.isEmpty)
        }
    }

    private let lock = NSLock()
    private var config = Config()
    private var running = false
    private var tap: CFMachPort?
    private var runLoop: CFRunLoop?
    private var thread: Thread?
    private var buffer: [[String: Any]] = []

    // Live modifier state tracked across events.
    private var rightCommandDown = false
    private var rightOptionDown = false
    private var fnDown = false
    private var capsLockOn = false
    private var optionDown = false
    private var optionUsedWithOtherKey = false
    private var lastOptionTapAt: TimeInterval = 0
    private var lastCapsToggleAt: TimeInterval = 0

    // Active logical hold states so we emit clean paired down/up edges.
    private var activeHoldAction: String? = nil // "dictate" | "talk" | "quickEntryDictation"
    private var activeHoldKey: String? = nil

    public var isRunning: Bool {
        lock.lock(); defer { lock.unlock() }
        return running
    }

    public func configure(_ next: Config) throws -> [String: Any] {
        if !next.needsTap {
            stop()
            lock.lock()
            config = next
            lock.unlock()
            return ["running": false, "needsTap": false]
        }
        lock.lock()
        let wasRunning = running
        config = next
        lock.unlock()
        if wasRunning {
            return ["running": true, "needsTap": true]
        }
        return try startTap()
    }

    public func stop() {
        lock.lock()
        let port = tap
        let loop = runLoop
        tap = nil
        runLoop = nil
        thread = nil
        running = false
        activeHoldAction = nil
        activeHoldKey = nil
        rightCommandDown = false
        rightOptionDown = false
        fnDown = false
        optionDown = false
        lock.unlock()
        if let port { CGEvent.tapEnable(tap: port, enable: false) }
        if let loop { CFRunLoopStop(loop) }
    }

    public func drain() -> [String: Any] {
        lock.lock()
        let events = buffer
        buffer.removeAll(keepingCapacity: true)
        let isLive = running
        let active = activeHoldAction
        lock.unlock()
        return [
            "running": isLive,
            "activeHold": (active as Any?) ?? NSNull(),
            "events": events,
        ]
    }

    private func startTap() throws -> [String: Any] {
        lock.lock()
        if running {
            lock.unlock()
            return ["running": true, "needsTap": true]
        }
        buffer.removeAll(keepingCapacity: true)
        activeHoldAction = nil
        activeHoldKey = nil
        running = true
        lock.unlock()

        let ready = DispatchSemaphore(value: 0)
        var installed = false
        let worker = Thread { [weak self] in
            guard let self else { ready.signal(); return }
            let mask = (CGEventMask(1) << CGEventType.flagsChanged.rawValue) | (CGEventMask(1) << CGEventType.keyDown.rawValue)
            let info = Unmanaged.passUnretained(self).toOpaque()
            guard let port = CGEvent.tapCreate(
                tap: .cgSessionEventTap,
                place: .tailAppendEventTap,
                options: .listenOnly,
                eventsOfInterest: mask,
                callback: hotkeyMonitorTapCallback,
                userInfo: info
            ) else {
                ready.signal()
                return
            }
            let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, port, 0)
            let loop = CFRunLoopGetCurrent()
            CFRunLoopAddSource(loop, source, .commonModes)
            CGEvent.tapEnable(tap: port, enable: true)
            self.lock.lock()
            self.tap = port
            self.runLoop = loop
            self.lock.unlock()
            installed = true
            ready.signal()
            CFRunLoopRun()
            CFRunLoopRemoveSource(loop, source, .commonModes)
        }
        worker.name = "openclaude-hotkey-monitor"
        worker.start()
        ready.wait()

        if !installed {
            lock.lock()
            running = false
            lock.unlock()
            throw CUError("input_monitoring_denied", "Global hold-to-talk shortcuts require Input Monitoring or Accessibility permission.")
        }
        lock.lock()
        thread = worker
        lock.unlock()
        return ["running": true, "needsTap": true]
    }

    fileprivate func handle(type: CGEventType, event: CGEvent) {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            lock.lock()
            let port = tap
            lock.unlock()
            if let port { CGEvent.tapEnable(tap: port, enable: true) }
            return
        }
        let now = ProcessInfo.processInfo.systemUptime
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
        let keyCode = event.getIntegerValueField(.keyboardEventKeycode)
        let flags = event.flags.rawValue

        lock.lock()
        defer { lock.unlock() }
        guard running else { return }

        if type == .keyDown {
            if optionDown { optionUsedWithOtherKey = true }
            if keyCode == Self.kVK_Escape, let action = activeHoldAction {
                activeHoldAction = nil
                activeHoldKey = nil
                enqueueLocked(["kind": "cancel", "action": action, "at": nowMs])
            }
            return
        }

        guard type == .flagsChanged else { return }

        let cmdMask = (flags & CGEventFlags.maskCommand.rawValue) != 0
        let altMask = (flags & CGEventFlags.maskAlternate.rawValue) != 0
        let fnMask = (flags & CGEventFlags.maskSecondaryFn.rawValue) != 0
        let capsMask = (flags & CGEventFlags.maskAlphaShift.rawValue) != 0
        let otherNonHoldMask = (flags & (CGEventFlags.maskControl.rawValue | CGEventFlags.maskShift.rawValue)) != 0

        let prevRightCmd = rightCommandDown
        let prevRightOpt = rightOptionDown
        let prevFn = fnDown
        let prevCaps = capsLockOn
        let prevOption = optionDown

        if (flags & Self.NX_DEVICERCMDKEYMASK) != 0 {
            rightCommandDown = true
        } else if !cmdMask || keyCode == Self.kVK_RightCommand {
            rightCommandDown = false
        }

        if (flags & Self.NX_DEVICERALTKEYMASK) != 0 {
            rightOptionDown = true
        } else if !altMask || keyCode == Self.kVK_RightOption {
            rightOptionDown = false
        }

        fnDown = fnMask
        capsLockOn = capsMask
        optionDown = altMask

        // 1. Double-tap Option → Quick Entry toggle.
        if config.doubleTapOption {
            if !prevOption && optionDown {
                optionUsedWithOtherKey = otherNonHoldMask || cmdMask
            } else if prevOption && !optionDown {
                if !optionUsedWithOtherKey && !otherNonHoldMask && !cmdMask && (keyCode == Self.kVK_Option || keyCode == Self.kVK_RightOption) {
                    if now - lastOptionTapAt <= Self.doubleTapWindowSec {
                        lastOptionTapAt = 0
                        enqueueLocked(["kind": "doubleTapOption", "at": nowMs])
                    } else {
                        lastOptionTapAt = now
                    }
                } else {
                    lastOptionTapAt = 0
                }
                optionUsedWithOtherKey = false
            }
        }

        // 2. Quick Entry Caps Lock dictation (hold / double-tap).
        if keyCode == Self.kVK_CapsLock && capsLockOn != prevCaps {
            if config.quickEntryDictation == "double-tap-capslock" {
                if now - lastCapsToggleAt <= Self.capsDoubleTapWindowSec {
                    lastCapsToggleAt = 0
                    enqueueLocked(["kind": "capsDoubleTap", "at": nowMs])
                } else {
                    lastCapsToggleAt = now
                }
            } else if config.quickEntryDictation == "capslock" && config.holdDictate != "capslock" && config.holdTalk != "capslock" {
                enqueueLocked(["kind": "capsLockChanged", "on": capsLockOn, "at": nowMs])
            }
        }

        // 3. Evaluate Sable Otter hold-to-talk / hold-to-dictate chord state.
        // Priority: two-key chord ("right-command+right-option") checked before single-key holds.
        let desired = evaluateHoldLocked(
            rightCmd: rightCommandDown,
            rightOpt: rightOptionDown,
            fn: fnDown,
            caps: capsLockOn,
            extraModifiers: otherNonHoldMask
        )

        if let active = activeHoldAction {
            if desired?.action != active {
                // Upgrade from single-key to two-key chord cleanly if both keys just went down.
                if let next = desired, activeHoldKey != next.key {
                    enqueueLocked(["kind": "hold", "action": active, "key": activeHoldKey ?? "", "down": false, "upgraded": true, "at": nowMs])
                    activeHoldAction = next.action
                    activeHoldKey = next.key
                    enqueueLocked(["kind": "hold", "action": next.action, "key": next.key, "down": true, "at": nowMs])
                } else {
                    enqueueLocked(["kind": "hold", "action": active, "key": activeHoldKey ?? "", "down": false, "at": nowMs])
                    activeHoldAction = nil
                    activeHoldKey = nil
                }
            }
        } else if let next = desired {
            let changed = (rightCommandDown != prevRightCmd) || (rightOptionDown != prevRightOpt) || (fnDown != prevFn) || (capsLockOn != prevCaps)
            if changed {
                activeHoldAction = next.action
                activeHoldKey = next.key
                enqueueLocked(["kind": "hold", "action": next.action, "key": next.key, "down": true, "at": nowMs])
            }
        }
    }

    private func evaluateHoldLocked(rightCmd: Bool, rightOpt: Bool, fn: Bool, caps: Bool, extraModifiers: Bool) -> (action: String, key: String)? {
        if extraModifiers { return nil }
        func matches(_ spec: String) -> Bool {
            switch spec {
            case "right-command+right-option": return rightCmd && rightOpt
            case "right-command": return rightCmd && !rightOpt
            case "right-option": return rightOpt && !rightCmd
            case "fn": return fn && !rightCmd && !rightOpt
            case "capslock": return caps
            default: return false
            }
        }
        // Check multi-key chords first so holding right-cmd+right-opt doesn't get shadowed by right-cmd alone.
        let candidates: [(String, String)] = [
            ("talk", config.holdTalk),
            ("dictate", config.holdDictate),
        ]
        for (action, spec) in candidates where spec.contains("+") {
            if matches(spec) { return (action, spec) }
        }
        for (action, spec) in candidates where !spec.contains("+") && spec != "off" && !spec.isEmpty {
            if matches(spec) { return (action, spec) }
        }
        return nil
    }

    private func enqueueLocked(_ event: [String: Any]) {
        if buffer.count >= Self.maxBuffered { buffer.removeFirst() }
        buffer.append(event)
    }

    /// Insert dictated text directly into the frontmost macOS app at the active text cursor.
    /// Tries Accessibility `kAXSelectedTextAttribute` first (zero clipboard mutation, instant),
    /// then falls back to `GlobalKeys.type` Unicode CGEvent typing.
    public static func insertTextAtCursor(_ text: String) throws -> [String: Any] {
        guard !text.isEmpty else { return ["inserted": false, "method": "empty"] }
        if SessionState.screenLocked {
            return ["inserted": false, "reason": "screen_locked"]
        }
        if SessionState.secureInputPid != 0 {
            return ["inserted": false, "reason": "secure_input"]
        }

        // 1. Accessibility focused element direct replacement at caret (fastest & cleanest).
        if AXIsProcessTrusted() {
            let systemWide = AXUIElementCreateSystemWide()
            var focusedRef: CFTypeRef?
            if AXUIElementCopyAttributeValue(systemWide, kAXFocusedUIElementAttribute as CFString, &focusedRef) == .success,
               let focused = focusedRef {
                let element = focused as! AXUIElement
                var settable = DarwinBoolean(false)
                if AXUIElementIsAttributeSettable(element, kAXSelectedTextAttribute as CFString, &settable) == .success, settable.boolValue {
                    if AXUIElementSetAttributeValue(element, kAXSelectedTextAttribute as CFString, text as CFTypeRef) == .success {
                        return ["inserted": true, "method": "ax"]
                    }
                }
            }
        }

        // 2. Fallback: Unicode CGEvent typing at the active keyboard focus.
        _ = try GlobalKeys.type(text, frontPid: nil, opId: nil)
        return ["inserted": true, "method": "hid"]
    }
}

private func hotkeyMonitorTapCallback(
    proxy: CGEventTapProxy,
    type: CGEventType,
    event: CGEvent,
    userInfo: UnsafeMutableRawPointer?
) -> Unmanaged<CGEvent>? {
    if let userInfo {
        let monitor = Unmanaged<HotkeyMonitor>.fromOpaque(userInfo).takeUnretainedValue()
        monitor.handle(type: type, event: event)
    }
    return Unmanaged.passUnretained(event)
}
