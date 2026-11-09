import XCTest
import AppKit
import CoreGraphics
@testable import ComputerUseCore

/// The display-scope hit test's decision (PointOwner.pick) over recorded window lists, and the system-process
/// classification by executable path. Pure: nothing asks the window server.
final class PointOwnerTests: XCTestCase {
    static let screen = CGRect(x: 0, y: 0, width: 1470, height: 956)
    // macOS 27, recorded 2026-11-08: the Dock's full-screen, opaque, layer-20 window above every app window.
    let dock = PointOwner.Candidate(windowId: 95941, pid: 44805, alpha: 1, bounds: screen, layer: 20, ownerName: "Dock")
    let menuBar = PointOwner.Candidate(windowId: 103480, pid: 404, alpha: 1, bounds: CGRect(x: 0, y: 0, width: 1470, height: 33), layer: 24, ownerName: "Window Server")
    let textEdit = PointOwner.Candidate(windowId: 500, pid: 10, alpha: 1, bounds: CGRect(x: 100, y: 100, width: 800, height: 600), layer: 0, ownerName: "TextEdit")
    let system: Set<pid_t> = [44805, 404, 96917]

    func pick(_ windows: [PointOwner.Candidate], _ x: CGFloat, _ y: CGFloat, ignoring: Set<UInt32> = [], target: UInt32?,
              asked: UnsafeMutablePointer<Int>? = nil) -> PointOwner.Candidate? {
        PointOwner.pick(windows, at: CGPoint(x: x, y: y), ignoring: ignoring, isSystemProcess: { self.system.contains($0) },
                        eventTarget: { asked?.pointee += 1; return target })
    }

    func testTheDockOverlayThatLetsTheEventThroughIsPassedOver() {
        XCTAssertEqual(pick([menuBar, dock, textEdit], 400, 400, target: 500), textEdit, "the click lands on TextEdit, not the Dock")
    }

    func testTheDockTilesThatTakeTheEventAreTheDock() {
        XCTAssertEqual(pick([menuBar, dock, textEdit], 735, 940, target: 95941), dock)
    }

    func testNoEventTargetEndsWithNothing() {
        // Official appUnderPoint: windowNumber(at:) == 0 → null (the desktop shell's in the main process).
        XCTAssertNil(pick([dock, textEdit], 400, 400, target: nil))
    }

    func testTheDesktopUnderTheOverlayIsNothing() {
        XCTAssertNil(pick([dock, textEdit], 1400, 900, target: 43000), "the Dock passed over, nothing else at the point")
    }

    func testTheMenuBarIsNotCheckedAgainstTheEventTarget() {
        var asked = 0
        XCTAssertEqual(pick([menuBar, dock, textEdit], 735, 20, target: 500, asked: &asked), menuBar)
        XCTAssertEqual(asked, 0)
    }

    func testAppWindowsAreNotCheckedAndTheTargetIsAskedOnce() {
        var asked = 0
        XCTAssertEqual(pick([textEdit, dock], 400, 400, target: 95941, asked: &asked), textEdit)
        XCTAssertEqual(asked, 0, "an app window on top answers without the window server")
        let notificationCenter = PointOwner.Candidate(windowId: 46258, pid: 96917, alpha: 1, bounds: Self.screen, layer: 21, ownerName: "Notification Center")
        XCTAssertEqual(pick([notificationCenter, dock, textEdit], 400, 400, target: 500, asked: &asked), textEdit)
        XCTAssertEqual(asked, 1, "two system overlays, one question")
    }

    func testIgnoredFaintAndMissedWindowsAreSkipped() {
        let faint = PointOwner.Candidate(windowId: 7, pid: 11, alpha: 0.1, bounds: Self.screen, layer: 0, ownerName: "Faint")
        let overlay = PointOwner.Candidate(windowId: 8, pid: 12, alpha: 1, bounds: Self.screen, layer: 0, ownerName: "Glow")
        XCTAssertEqual(pick([overlay, faint, textEdit], 400, 400, ignoring: [8], target: nil), textEdit)
        XCTAssertNil(pick([textEdit], 50, 50, target: nil))
        let visible = PointOwner.Candidate(windowId: 9, pid: 13, alpha: 0.11, bounds: Self.screen, layer: 0, ownerName: "Visible")
        XCTAssertEqual(pick([visible, textEdit], 400, 400, target: nil), visible)
    }

    func testSystemProcessesByExecutablePath() {
        for path in ["/System/Library/CoreServices/Dock.app/Contents/MacOS/Dock",
                     "/System/Library/CoreServices/NotificationCenter.app/Contents/MacOS/NotificationCenter",
                     "/System/Library/CoreServices/WindowManager.app/Contents/MacOS/WindowManager",
                     "/System/Library/CoreServices/ControlCenter.app/Contents/MacOS/ControlCenter",
                     "/System/Library/CoreServices/SystemUIServer.app/Contents/MacOS/SystemUIServer",
                     "/System/Library/CoreServices/Spotlight.app/Contents/MacOS/Spotlight",
                     "/System/Library/CoreServices/screencaptureui.app/Contents/MacOS/screencaptureui",
                     "/System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer"] {
            XCTAssertTrue(SystemProcess.isShell(path: path), path)
        }
        for path in ["/System/Applications/TextEdit.app/Contents/MacOS/TextEdit",
                     "/System/Library/CoreServices/Finder.app/Contents/MacOS/Finder",
                     "/Applications/Dock.app/Contents/MacOS/Dock",
                     "/System/Library/CoreServices/Dock.app/Contents/MacOS/Helper", ""] {
            XCTAssertFalse(SystemProcess.isShell(path: path), path)
        }
    }

    func testTheRunningDockIsASystemProcessAndThisProcessIsNot() {
        XCTAssertFalse(SystemProcess.isShell(pid: getpid()))
        XCTAssertFalse(SystemProcess.isShell(pid: 0))
        if let dock = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first {
            XCTAssertTrue(SystemProcess.isShell(pid: dock.processIdentifier))
        }
    }
}
