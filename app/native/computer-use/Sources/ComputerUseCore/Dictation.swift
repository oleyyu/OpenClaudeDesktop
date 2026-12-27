import Foundation
import AVFoundation
import AudioToolbox
import Speech

/// Composer dictation (the official chin's Dictate button, c47a58ae1 mS). The original streams the microphone to
/// claude.ai's `/api/ws/speech_to_text/voice_stream`; this build transcribes **on the device** with no audio leaving
/// the computer:
///   - On macOS 26+, prefers **SpeechAnalyzer + SpeechTranscriber** (`.volatileResults` + `.fastResults`, lingering
///     model retention, `AnalysisContext.contextualStrings`, continuous `AsyncStream<AnalyzerInput>` with no 60s task
///     limit) whenever the requested locale is already installed on disk.
///   - Falls back to **SFSpeechRecognizer** (`requiresOnDeviceRecognition`, with `contextualStrings`) on older macOS
///     or when the locale is not installed in `SpeechTranscriber`.
///
/// The language is the caller's (the composer's Dictation menu), not the system locale: a Mac set to en_TW whose user
/// speaks Mandarin wants zh-CN.
///
/// One session at a time, shared with watch-record narration (the same microphone and recognizer): each refuses to
/// start while the other runs. State (`drain` / event-driven `wait`): idle | recording | finishing | error, `committed`
/// + `partial` + script-aware `text`, `level`, `engine`, `rev`, and `session` so stale updates are ignored.
///
/// `file` (tests only): an audio file is fed to the recognizer at its own pace instead of the microphone, so the real
/// on-device recognizer can be checked with `say -o` output and no one speaking.

/// Accumulates on-device transcripts across pauses, buffer resets, and task rotations without letting empty or
/// truncated callbacks wipe words that were already heard, and joins mixed CJK/Latin segments with script-aware spacing
/// (mirroring official Claude Desktop `g2`).
struct DictationTranscript {
    private(set) var committed: [String] = []
    private(set) var partial = ""
    private var partialStartTime: TimeInterval?
    private var partialEndTime: TimeInterval?
    private var partialHadConfidence = false
    var separator: String

    init(separator: String = " ") {
        self.separator = separator
    }

    /// Finalized text joined with script-aware spacing.
    var committedText: String {
        Self.joinAll(committed, fallbackSeparator: separator)
    }

    /// Full transcript (committed segments + live partial) joined with script-aware spacing.
    var text: String {
        let parts = partial.isEmpty ? committed : committed + [partial]
        return Self.joinAll(parts, fallbackSeparator: separator)
    }

    /// Append a finalized segment directly (used by SpeechAnalyzer / SpeechTranscriber).
    @discardableResult
    mutating func appendFinal(_ rawText: String) -> Bool {
        let next = Self.cleanCjkPunctuationSpacing(rawText.trimmingCharacters(in: .whitespacesAndNewlines))
        partial = ""
        partialStartTime = nil
        partialEndTime = nil
        partialHadConfidence = false
        guard !next.isEmpty else { return false }
        committed.append(next)
        return true
    }

    /// Replace the volatile live partial directly (used by SpeechAnalyzer / SpeechTranscriber).
    @discardableResult
    mutating func setVolatile(_ rawText: String) -> Bool {
        let next = Self.cleanCjkPunctuationSpacing(rawText.trimmingCharacters(in: .whitespacesAndNewlines))
        guard next != partial else { return false }
        partial = next
        partialStartTime = nil
        partialEndTime = nil
        partialHadConfidence = false
        return true
    }

    /// SpeechTranscriber zh-CN occasionally emits spaces before/after fullwidth punctuation (e.g. "你好 ，请").
    static func cleanCjkPunctuationSpacing(_ text: String) -> String {
        guard !text.isEmpty, text.contains(" ") else { return text }
        return text.replacingOccurrences(
            of: #"[ \t]+([，。！？；：、）】》」』”’])|([（【《「『“‘])[ \t]+"#,
            with: "$1$2",
            options: .regularExpression
        )
    }

    /// Update the live partial from an SFSpeechRecognizer result. Returns true when `rawText` contained non-empty speech.
    @discardableResult
    mutating func apply(
        text rawText: String,
        startTime: TimeInterval?,
        endTime: TimeInterval?,
        hasConfidence: Bool,
        isFinal: Bool
    ) -> Bool {
        let next = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        if next.isEmpty {
            if isFinal { commitPartial() }
            return false
        }
        if !partial.isEmpty && shouldCommitPreviousPartial(next: next, startTime: startTime) {
            commitPartial()
        }
        partial = next
        partialStartTime = startTime
        partialEndTime = endTime
        partialHadConfidence = hasConfidence
        if isFinal { commitPartial() }
        return true
    }

    mutating func commitPartial() {
        if !partial.isEmpty { committed.append(partial) }
        partial = ""
        partialStartTime = nil
        partialEndTime = nil
        partialHadConfidence = false
    }

    mutating func reset(separator: String) {
        self.separator = separator
        committed = []
        commitPartial()
    }

    // MARK: - Script-aware joining (mirrors official Claude Desktop c6cf8f08a `g2`)

    static func joinAll(_ segments: [String], fallbackSeparator: String) -> String {
        guard let first = segments.first else { return "" }
        if segments.count == 1 { return first }
        var out = first
        for seg in segments.dropFirst() {
            out = joinSegments(out, seg, preferUnspaced: fallbackSeparator.isEmpty)
        }
        return out
    }

    static func joinSegments(_ left: String, _ right: String, preferUnspaced: Bool = false) -> String {
        if left.isEmpty { return right }
        if right.isEmpty { return left }
        guard let lastScalar = left.unicodeScalars.last, let firstScalar = right.unicodeScalars.first else {
            return left + right
        }
        if isWhitespace(lastScalar) || isWhitespace(firstScalar) {
            return left + right
        }
        if isUnspacedScript(lastScalar) || isUnspacedScript(firstScalar) {
            return left + right
        }
        if isLeadingPunctuation(right) || isNumericContinuation(left, right) {
            return left + right
        }
        if preferUnspaced && (isCjkPunctuation(lastScalar) || isCjkPunctuation(firstScalar)) {
            return left + right
        }
        return left + " " + right
    }

    private static func isWhitespace(_ scalar: Unicode.Scalar) -> Bool {
        CharacterSet.whitespacesAndNewlines.contains(scalar)
    }

    private static func isCjkPunctuation(_ scalar: Unicode.Scalar) -> Bool {
        let v = scalar.value
        return (0x3000...0x303F).contains(v) || (0xFF00...0xFFEF).contains(v)
    }

    private static func isUnspacedScript(_ scalar: Unicode.Scalar) -> Bool {
        let v = scalar.value
        return (0x0E00...0x0EFF).contains(v) // Thai, Lao
            || (0x1000...0x109F).contains(v) // Myanmar
            || (0x1780...0x17FF).contains(v) // Khmer
            || (0x3040...0x312F).contains(v) // Hiragana, Katakana, Bopomofo
            || (0x3190...0x9FFF).contains(v) // CJK Unified Ideographs & extensions
            || (0xF900...0xFAFF).contains(v) // CJK Compatibility Ideographs
            || (0x20000...0x3FFFF).contains(v) // CJK Extensions B–I
            || isCjkPunctuation(scalar)
    }

    private static func isLeadingPunctuation(_ right: String) -> Bool {
        let punct = Set(".,!?;:\u{060C}\u{061B}\u{061F}\u{06D4}")
        var count = 0
        for ch in right {
            if punct.contains(ch) { count += 1 } else { break }
        }
        guard count > 0 else { return false }
        if count == right.count { return true }
        let idx = right.index(right.startIndex, offsetBy: count)
        guard let scalar = right[idx].unicodeScalars.first else { return true }
        return isWhitespace(scalar)
    }

    private static func isNumericContinuation(_ left: String, _ right: String) -> Bool {
        guard let last = left.last, last.isASCII && last.isNumber else { return false }
        let chars = Array(right.prefix(2))
        guard chars.count == 2 else { return false }
        return ".,;:".contains(chars[0]) && chars[1].isASCII && chars[1].isNumber
    }

    // MARK: - SFSpeechRecognizer rotation heuristics

    private func shouldCommitPreviousPartial(next: String, startTime: TimeInterval?) -> Bool {
        let prevNorm = Self.normalize(partial)
        let nextNorm = Self.normalize(next)
        if let prevStart = partialStartTime, let newStart = startTime, newStart >= prevStart + 0.75 {
            // A disjoint later segment (started after the previous phrase ended) is a new utterance even if it begins
            // with similar words, unless the recognizer actually emitted the earlier text inside it.
            if let prevEnd = partialEndTime, newStart >= prevEnd - 0.25, !nextNorm.contains(prevNorm) {
                return true
            }
            if !Self.looksLikeRevision(prevNorm: prevNorm, nextNorm: nextNorm, hasSpaces: partial.contains(" ")) {
                return true
            }
        }
        // macOS on-device recognizer can finalize a chunk (confidence > 0) and then reset its buffer mid-task.
        if partialHadConfidence && !Self.looksLikeRevision(prevNorm: prevNorm, nextNorm: nextNorm, hasSpaces: partial.contains(" ")) {
            return true
        }
        // Large non-prefix drop without timestamp metadata (e.g. engine reset timestamp to 0 mid-utterance).
        if partial.count >= 24 && next.count * 2 < partial.count && !Self.looksLikeRevision(prevNorm: prevNorm, nextNorm: nextNorm, hasSpaces: partial.contains(" ")) {
            return true
        }
        return false
    }

    private static func normalize(_ value: String) -> String {
        value.lowercased().filter { $0.isLetter || $0.isNumber }
    }

    private static func looksLikeRevision(prevNorm: String, nextNorm: String, hasSpaces: Bool) -> Bool {
        if prevNorm.isEmpty || nextNorm.isEmpty { return true }
        if nextNorm.hasPrefix(prevNorm) || nextNorm.contains(prevNorm) { return true }
        if prevNorm.hasPrefix(nextNorm) && nextNorm.count * 10 >= prevNorm.count * 7 { return true }
        // Spoken numbers converted to digits can shrink sharply while revising the same utterance.
        if prevNorm.count < 24 && !prevNorm.contains(where: { $0.isNumber }) && nextNorm.contains(where: { $0.isNumber }) { return true }
        let shared = zip(prevNorm, nextNorm).prefix { $0 == $1 }.count
        let minPrefix = min(prevNorm.count, nextNorm.count, hasSpaces ? 6 : 2)
        if shared >= minPrefix {
            // Even with the same starting words, a sharp length drop is likely a reset unless digits shortened it.
            let digitRevision = !prevNorm.contains(where: { $0.isNumber }) && nextNorm.contains(where: { $0.isNumber })
            if !digitRevision && prevNorm.count >= 30 && nextNorm.count * 5 < prevNorm.count * 2 { return false }
            return true
        }
        return false
    }
}

/// Converts AVAudioPCMBuffer streams to the target format requested by SpeechAnalyzer.
private final class AudioBufferResampler: @unchecked Sendable {
    private let targetFormat: AVAudioFormat
    private var converter: AVAudioConverter?
    private var sourceFormat: AVAudioFormat?

    init(targetFormat: AVAudioFormat) {
        self.targetFormat = targetFormat
    }

    func convert(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        if buffer.format == targetFormat { return buffer }
        if sourceFormat != buffer.format || converter == nil {
            sourceFormat = buffer.format
            converter = AVAudioConverter(from: buffer.format, to: targetFormat)
        }
        guard let converter else { return nil }
        let ratio = targetFormat.sampleRate / max(buffer.format.sampleRate, 1)
        let capacity = AVAudioFrameCount(max(64, Double(buffer.frameLength) * ratio + 64))
        guard let output = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: capacity) else { return nil }
        var supplied = false
        var error: NSError?
        let status = converter.convert(to: output, error: &error) { _, outStatus in
            if supplied {
                outStatus.pointee = .noDataNow
                return nil
            }
            supplied = true
            outStatus.pointee = .haveData
            return buffer
        }
        if status == .error || error != nil || output.frameLength == 0 { return nil }
        return output
    }
}

/// Accumulates script- and confidence-scored dual-locale lanes for `auto` mode (e.g. `zh-CN` + `en-US` running
/// concurrently on macOS 26+ SpeechAnalyzer). Each lane keeps its own continuous transcript so switching lanes never
/// duplicates earlier words.
///
/// Key empirical behavior of Apple's on-device `SpeechTranscriber`:
///   - Volatile (`isFinal == false`) results carry no `transcriptionConfidence`, so confidence-only arbitration leaves
///     whichever lane emitted the first volatile token stuck active for the entire utterance (often `en-US` garbling
///     Chinese into pseudo-pinyin like `"Sin Tiian..."`).
///   - The `zh-CN` / `zh-TW` model is bilingual ZH+EN: on pure English it outputs Latin-only text (with zero CJK
///     ideographs, sometimes with typos/missing punctuation yet higher raw confidence than `en-US`), while on Chinese
///     or mixed ZH+EN speech it emits CJK ideographs immediately from the first volatile syllable.
///   - `en-US` can never emit CJK ideographs.
struct DictationDualArbiter {
    struct Lane {
        let localeId: String
        let isCjk: Bool
        var transcript: DictationTranscript
        var recentConfidence: Double = 0
        var confidenceSum: Double = 0
        var confidenceCount: Int = 0
        var hasText: Bool { !transcript.text.isEmpty }
        var effectiveScore: Double {
            let avg = confidenceCount > 0 ? confidenceSum / Double(confidenceCount) : 0
            return confidenceCount > 0 ? (recentConfidence * 0.4 + avg * 0.6) : recentConfidence
        }
    }

    static let switchMargin: Double = 0.08
    private(set) var lanes: [Lane]
    private(set) var activeIndex: Int

    init(localeIds: [String], initialIndex: Int = 0) {
        self.lanes = localeIds.map { id in
            let lang = id.split(whereSeparator: { $0 == "-" || $0 == "_" }).first.map(String.init)?.lowercased() ?? ""
            let isCjk = ["zh", "ja", "ko", "yue"].contains(lang)
            let sep = (isCjk || lang == "th") ? "" : " "
            return Lane(localeId: id, isCjk: isCjk, transcript: DictationTranscript(separator: sep))
        }
        self.activeIndex = lanes.indices.contains(initialIndex) ? initialIndex : 0
    }

    var activeLane: Lane { lanes[activeIndex] }

    /// Count CJK ideographs, Kana, and Hangul syllables (explicitly excluding fullwidth punctuation like `。` or `，`).
    static func cjkScriptCount(_ text: String) -> Int {
        var count = 0
        for scalar in text.unicodeScalars {
            let v = scalar.value
            if (0x3400...0x4DBF).contains(v)       // CJK Extension A
                || (0x4E00...0x9FFF).contains(v)   // CJK Unified Ideographs
                || (0xF900...0xFAFF).contains(v)   // CJK Compatibility Ideographs
                || (0x20000...0x3FFFF).contains(v) // CJK Extensions B–I
                || (0x3040...0x30FF).contains(v)   // Hiragana & Katakana
                || (0xAC00...0xD7AF).contains(v)   // Hangul Syllables
            {
                count += 1
            }
        }
        return count
    }

    /// Count letters, ideographs, and digits (ignoring whitespace and punctuation).
    static func contentCharCount(_ text: String) -> Int {
        var count = 0
        for ch in text where ch.isLetter || ch.isNumber {
            count += 1
        }
        return count
    }

    @discardableResult
    mutating func apply(laneIndex: Int, text: String, isFinal: Bool, confidence: Double?) -> Bool {
        guard lanes.indices.contains(laneIndex) else { return false }
        let prevActiveText = lanes[activeIndex].transcript.text
        let prevActiveId = lanes[activeIndex].localeId
        let changed = isFinal
            ? lanes[laneIndex].transcript.appendFinal(text)
            : lanes[laneIndex].transcript.setVolatile(text)
        if let confidence, confidence > 0 {
            lanes[laneIndex].recentConfidence = confidence
            if isFinal {
                lanes[laneIndex].confidenceSum += confidence
                lanes[laneIndex].confidenceCount += 1
            } else if lanes[laneIndex].confidenceCount == 0 {
                // Keep live volatile confidence available before any final segment arrives.
                lanes[laneIndex].recentConfidence = confidence
            }
        }
        reselectActiveLane()
        return changed || lanes[activeIndex].localeId != prevActiveId || lanes[activeIndex].transcript.text != prevActiveText
    }

    mutating func commitAll() {
        for idx in lanes.indices { lanes[idx].transcript.commitPartial() }
        reselectActiveLane()
    }

    private mutating func reselectActiveLane() {
        guard lanes.count > 1 else { return }
        let cur = lanes[activeIndex]
        if !cur.hasText {
            if let fallback = lanes.firstIndex(where: { $0.hasText }) { activeIndex = fallback }
            return
        }

        // Script-aware arbitration for a CJK + non-CJK pair (e.g. zh-CN + en-US).
        if let cjkIdx = lanes.firstIndex(where: { $0.isCjk }),
           let latinIdx = lanes.firstIndex(where: { !$0.isCjk }),
           lanes[cjkIdx].hasText && lanes[latinIdx].hasText
        {
            let cjkLane = lanes[cjkIdx]
            let latinLane = lanes[latinIdx]
            let cjkText = cjkLane.transcript.text
            let cjkChars = Self.cjkScriptCount(cjkText)
            let cjkTotal = Self.contentCharCount(cjkText)
            let bothFinalized = cjkLane.confidenceCount > 0 && latinLane.confidenceCount > 0

            if cjkChars == 0 {
                // Zero CJK ideographs in the CJK lane → pure English/Latin speech; prefer the native English lane.
                if bothFinalized && latinLane.effectiveScore < 0.35 && cjkLane.effectiveScore > latinLane.effectiveScore + 0.25 {
                    activeIndex = cjkIdx
                } else {
                    activeIndex = latinIdx
                }
                return
            }

            let hasSubstantialCjk = cjkChars >= 2 || (cjkChars >= 1 && cjkTotal <= 8)
            if hasSubstantialCjk {
                // Genuine Chinese / mixed ZH+EN speech: prefer the CJK lane immediately (including live volatile text),
                // unless finalized confidence overwhelmingly proves a tiny hallucination during clean English.
                if bothFinalized && cjkLane.effectiveScore < 0.45 && latinLane.effectiveScore >= 0.80 && cjkChars < 4 {
                    activeIndex = latinIdx
                } else {
                    activeIndex = cjkIdx
                }
                return
            }

            // Single stray CJK character inside a long Latin utterance: prefer the Latin lane unless CJK clearly wins.
            if bothFinalized && cjkLane.effectiveScore > latinLane.effectiveScore + Self.switchMargin {
                activeIndex = cjkIdx
            } else {
                activeIndex = latinIdx
            }
            return
        }

        var bestIdx = activeIndex
        var bestScore = cur.effectiveScore
        for idx in lanes.indices where idx != activeIndex && lanes[idx].hasText {
            let score = lanes[idx].effectiveScore
            if score > bestScore + Self.switchMargin {
                bestScore = score
                bestIdx = idx
            }
        }
        activeIndex = bestIdx
    }
}

public final class Dictation: @unchecked Sendable {
    public static let shared = Dictation()

    // Rotate continuous SFSpeechRecognizer tasks before Apple's ~60s on-device task limit resets or drops words.
    static let softRotateSeconds: TimeInterval = 45
    static let hardRotateSeconds: TimeInterval = 55
    static let rotatePauseSeconds: TimeInterval = 0.45
    static let silenceLevelThreshold: Double = 0.14
    private static let levelNotifyInterval: TimeInterval = 0.033
    private static let localeCacheTTL: TimeInterval = 30

    private let condition = NSCondition()
    private var engine: AVAudioEngine?
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var activeEngine = "sf_speech"
    private var state = "idle"
    private var errorCode: String?
    private var errorDetail: String?
    private var transcript = DictationTranscript()
    private var dualArbiter: DictationDualArbiter?
    private var detectedLocale: String?
    private var level: Double = 0
    // Digital silence (no sample block above one 16-bit step) this long means the microphone delivers no sound at all; a
    // quiet room never does that. A session that has heard words is never called silent.
    static let micSilentSeconds: TimeInterval = 5
    private static let audibleRms: Double = 1.0 / 32768.0
    private var lastAudibleAt: TimeInterval = 0
    private var session = 0
    private var revision = 0
    private var lastLevelNotifiedAt: TimeInterval = 0
    private var lastNotifiedLevel: Double = 0
    private var taskGeneration = 0
    private var taskStartedAt: TimeInterval = 0
    private var lastSpeechAt: TimeInterval = 0
    private var failures = 0
    private var feeding = false
    private var currentTerms: [String] = []
    private let queue = OperationQueue()

    // SpeechAnalyzer (macOS 26+) session handles stored as AnyObject for macOS 14 deployment compatibility.
    private var analyzerContinuationBoxes: [AnyObject] = []
    private var analyzerRefBoxes: [AnyObject] = []
    private var analyzerTasks: [Task<Void, Never>] = []
    private var analyzerResultTasks: [Task<Void, Never>] = []
    private var analyzerActiveCount = 0
    private var analyzerFinishedLanes = Set<Int>()
    private var analyzerResampler: AudioBufferResampler?

    // Cached SpeechTranscriber installed locales (avoids spawning an async query on every availability call).
    private static let cacheLock = NSLock()
    private static var cachedInstalledLocales: [String] = []
    private static var cachedInstalledAt: TimeInterval = 0

    init() { queue.maxConcurrentOperationCount = 1; queue.name = "composer-dictation" }

    /// Recording or finishing (the microphone or the recognizer is still in use).
    public var isActive: Bool {
        condition.lock(); defer { condition.unlock() }
        return state == "recording" || state == "finishing"
    }

    static func recognizer(for identifier: String?) -> SFSpeechRecognizer? {
        if let identifier, !identifier.isEmpty { return SFSpeechRecognizer(locale: Locale(identifier: identifier)) }
        return SFSpeechRecognizer(locale: Locale.current) ?? SFSpeechRecognizer()
    }

    static func authorizationName(_ status: SFSpeechRecognizerAuthorizationStatus) -> String {
        switch status {
        case .authorized: return "authorized"
        case .denied: return "denied"
        case .restricted: return "restricted"
        case .notDetermined: return "notDetermined"
        @unknown default: return "unknown"
        }
    }

    static func sanitizeTerms(_ terms: [String]?) -> [String] {
        guard let terms, !terms.isEmpty else { return [] }
        var seen = Set<String>()
        var out: [String] = []
        for raw in terms {
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty, trimmed.count <= 60 else { continue }
            let key = trimmed.lowercased()
            if seen.insert(key).inserted { out.append(trimmed) }
            if out.count >= 200 { break }
        }
        return out
    }

    static func canonicalLocaleId(_ id: String) -> String {
        id.replacingOccurrences(of: "_", with: "-").lowercased()
    }

    private static func installedAnalyzerLocales() -> [String] {
        guard #available(macOS 26, *) else { return [] }
        let now = ProcessInfo.processInfo.systemUptime
        cacheLock.lock()
        if cachedInstalledAt > 0 && now - cachedInstalledAt < localeCacheTTL {
            let snapshot = cachedInstalledLocales
            cacheLock.unlock()
            return snapshot
        }
        cacheLock.unlock()

        var fetched: [String] = []
        let sem = DispatchSemaphore(value: 0)
        Task.detached(priority: .userInitiated) {
            let locales = await SpeechTranscriber.installedLocales
            fetched = locales.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }.sorted()
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 2.0)

        cacheLock.lock()
        if !fetched.isEmpty || cachedInstalledAt == 0 {
            cachedInstalledLocales = fetched
            cachedInstalledAt = now
        }
        let result = cachedInstalledLocales
        cacheLock.unlock()
        return result
    }

    /// Match a requested locale identifier (e.g. `zh-CN`, `en-US`, `zh_TW`) against installed SpeechTranscriber locales.
    static func matchedAnalyzerLocale(for identifier: String?, installed: [String]? = nil) -> Locale? {
        guard #available(macOS 26, *) else { return nil }
        let pool = installed ?? installedAnalyzerLocales()
        guard !pool.isEmpty else { return nil }
        let targetRaw = (identifier?.isEmpty == false ? identifier! : Locale.current.identifier)
        let target = canonicalLocaleId(targetRaw)
        if let exact = pool.first(where: { canonicalLocaleId($0) == target }) {
            return Locale(identifier: exact)
        }
        // Fallback: zh-HK → yue-CN only for Cantonese; otherwise match same base language if unambiguous.
        if target.hasPrefix("zh-hk") || target.hasPrefix("yue") {
            if let yue = pool.first(where: { canonicalLocaleId($0).hasPrefix("yue") }) { return Locale(identifier: yue) }
        }
        if target.hasPrefix("zh-hant") || target.hasPrefix("zh-tw") {
            if let tw = pool.first(where: { canonicalLocaleId($0) == "zh-tw" }) { return Locale(identifier: tw) }
        }
        if target.hasPrefix("zh-hans") || target.hasPrefix("zh-cn") || target == "zh" {
            if let cn = pool.first(where: { canonicalLocaleId($0) == "zh-cn" }) { return Locale(identifier: cn) }
        }
        let base = target.split(separator: "-").first.map(String.init) ?? target
        if base != "zh", let match = pool.first(where: { canonicalLocaleId($0).split(separator: "-").first.map(String.init) == base }) {
            return Locale(identifier: match)
        }
        return nil
    }

    /// Resolve the candidate locales for `auto` dual-locale mode on macOS 26+ (e.g. `zh-CN` + `en-US` when both are
    /// installed, picking `zh-TW` if Traditional Chinese precedes Simplified in preferred languages).
    static func autoAnalyzerLocales(installed: [String]? = nil, preferredLanguages: [String]? = nil) -> [Locale] {
        guard #available(macOS 26, *) else { return [] }
        let pool = installed ?? installedAnalyzerLocales()
        guard !pool.isEmpty else { return [] }
        let prefs = (preferredLanguages ?? Locale.preferredLanguages).map(canonicalLocaleId)
        let wantsTraditional = {
            let hant = prefs.firstIndex { $0.hasPrefix("zh-hant") || $0.hasPrefix("zh-tw") }
            let hans = prefs.firstIndex { $0.hasPrefix("zh-hans") || $0.hasPrefix("zh-cn") }
            if let hant, let hans { return hant < hans }
            return hant != nil
        }()
        let zhCandidate = wantsTraditional
            ? (matchedAnalyzerLocale(for: "zh-TW", installed: pool) ?? matchedAnalyzerLocale(for: "zh-CN", installed: pool))
            : (matchedAnalyzerLocale(for: "zh-CN", installed: pool) ?? matchedAnalyzerLocale(for: "zh-TW", installed: pool))
        let enCandidate = matchedAnalyzerLocale(for: "en-US", installed: pool)
            ?? pool.first(where: { canonicalLocaleId($0).hasPrefix("en") }).map { Locale(identifier: $0) }
        var out: [Locale] = []
        let firstPref = prefs.first ?? ""
        if firstPref.hasPrefix("zh") {
            if let zhCandidate { out.append(zhCandidate) }
            if let enCandidate { out.append(enCandidate) }
        } else {
            if let zhCandidate { out.append(zhCandidate) }
            if let enCandidate { out.append(enCandidate) }
        }
        return out
    }

    /// Whether dictation can run for `locale` (or `"auto"` for dual-locale ZH+EN auto-detection on macOS 26+).
    public static func availability(locale: String?) -> [String: Any] {
        let info = Bundle.main.infoDictionary ?? [:]
        let analyzerLocales = installedAnalyzerLocales()
        let isAuto = locale == nil || locale?.isEmpty == true || locale?.lowercased() == "auto"
        let autoLocales = isAuto ? autoAnalyzerLocales(installed: analyzerLocales) : []
        let analyzerLocale = isAuto ? autoLocales.first : matchedAnalyzerLocale(for: locale, installed: analyzerLocales)
        let useAnalyzer = analyzerLocale != nil
        let fallbackId = isAuto ? (autoLocales.first?.identifier ?? "zh-CN") : locale
        let sfRecognizer = useAnalyzer ? nil : recognizer(for: fallbackId)
        let sfUsable = sfRecognizer?.supportsOnDeviceRecognition == true
        let status = SFSpeechRecognizer.authorizationStatus()

        let reason: String? = info["NSMicrophoneUsageDescription"] == nil ? "no_microphone_usage_description"
            : info["NSSpeechRecognitionUsageDescription"] == nil ? "no_speech_usage_description"
            : (!useAnalyzer && sfRecognizer == nil) ? "no_recognizer"
            : (!useAnalyzer && !sfUsable) ? "no_on_device_recognition"
            : (status == .denied || status == .restricted) ? "speech_recognition_denied"
            : WatchRecordVoiceover.listInputDevices().isEmpty ? "no_input_device" : nil

        let resolvedLocale = isAuto && autoLocales.count >= 2
            ? "auto"
            : (analyzerLocale?.identifier.replacingOccurrences(of: "_", with: "-")
                ?? sfRecognizer?.locale.identifier.replacingOccurrences(of: "_", with: "-")
                ?? (locale ?? Locale.current.identifier))

        return [
            "available": reason == nil,
            "reason": reason ?? NSNull(),
            "authorization": authorizationName(status),
            "locale": resolvedLocale,
            "engine": useAnalyzer ? "speech_analyzer" : "sf_speech",
            "installedLocales": analyzerLocales,
        ]
    }

    /// Start a session: prefers macOS 26+ SpeechAnalyzer/SpeechTranscriber when the locale is installed, else falls
    /// back to on-device SFSpeechRecognizer. Accepts optional `terms` (contextual strings) and `engine` override.
    public func start(
        uid: String?,
        locale: String?,
        file: String?,
        terms: [String]? = nil,
        preferredEngine: String? = nil
    ) throws -> [String: Any] {
        let availability = Self.availability(locale: locale)
        if availability["available"] as? Bool != true {
            let reason = availability["reason"] as? String
            if !(file != nil && reason == "no_input_device") {
                throw CUError(reason ?? "dictation_unavailable", "Dictation is unavailable: \(reason ?? "unknown").")
            }
        }
        if SFSpeechRecognizer.authorizationStatus() == .notDetermined {
            let answered = DispatchSemaphore(value: 0)
            SFSpeechRecognizer.requestAuthorization { _ in answered.signal() }
            _ = answered.wait(timeout: .now() + 120)
        }
        guard SFSpeechRecognizer.authorizationStatus() == .authorized else {
            throw CUError("speech_recognition_denied", "Speech recognition is not allowed for this app.")
        }
        if WatchRecordVoiceover.shared.isActive {
            throw CUError("microphone_busy", "Screen-recording narration is using the microphone.")
        }

        let sanitizedTerms = Self.sanitizeTerms(terms)
        let wantSF = preferredEngine == "sf_speech"
        let isAuto = locale == nil || locale?.isEmpty == true || locale?.lowercased() == "auto"
        let targetLocales: [Locale] = {
            if wantSF { return [] }
            if isAuto { return Self.autoAnalyzerLocales() }
            if let one = Self.matchedAnalyzerLocale(for: locale) { return [one] }
            return []
        }()
        let sfRecognizer = Self.recognizer(for: isAuto ? (targetLocales.first?.identifier ?? "zh-CN") : locale)

        if #available(macOS 26, *), !targetLocales.isEmpty {
            let ids = targetLocales.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }
            let resolvedLabel = ids.count >= 2 ? "auto" : ids[0]
            let primaryLang = targetLocales[0].language.languageCode?.identifier ?? ""
            let separator = ["zh", "ja", "ko", "yue", "th"].contains(primaryLang) ? "" : " "

            condition.lock()
            if state == "recording" || state == "finishing" {
                condition.unlock()
                throw CUError("already_active", "Dictation is already running.")
            }
            session += 1
            let gen = session
            activeEngine = "speech_analyzer"
            transcript.reset(separator: separator)
            dualArbiter = ids.count >= 2 ? DictationDualArbiter(localeIds: ids, initialIndex: 0) : nil
            detectedLocale = ids[0]
            level = 0; lastAudibleAt = ProcessInfo.processInfo.systemUptime; failures = 0; errorCode = nil; errorDetail = nil
            currentTerms = sanitizedTerms
            lastSpeechAt = ProcessInfo.processInfo.systemUptime
            lastLevelNotifiedAt = 0; lastNotifiedLevel = 0
            state = "recording"
            bumpRevisionLocked()
            condition.unlock()

            do {
                try startSpeechAnalyzers(gen: gen, locales: targetLocales, localeIds: ids, uid: uid, file: file, terms: sanitizedTerms)
                return ["session": gen, "locale": resolvedLabel, "engine": "speech_analyzer", "rev": currentRevision()]
            } catch {
                // Fall back cleanly to SFSpeechRecognizer if SpeechAnalyzer cannot initialize for this session.
                condition.lock()
                if session == gen {
                    cleanupAnalyzerLocked()
                    stopEngineLocked()
                    dualArbiter = nil
                    state = "idle"
                    bumpRevisionLocked()
                }
                condition.unlock()
                if preferredEngine == "speech_analyzer" || sfRecognizer?.supportsOnDeviceRecognition != true {
                    throw error
                }
            }
        }

        guard let recognizer = sfRecognizer, recognizer.supportsOnDeviceRecognition else {
            throw CUError("no_on_device_recognition", "No on-device speech recognizer for \(locale ?? "this language").")
        }
        condition.lock(); defer { condition.unlock() }
        if state == "recording" || state == "finishing" { throw CUError("already_active", "Dictation is already running.") }
        session += 1
        let gen = session
        activeEngine = "sf_speech"
        dualArbiter = nil
        let resolvedSfId = recognizer.locale.identifier.replacingOccurrences(of: "_", with: "-")
        detectedLocale = resolvedSfId
        let language = recognizer.locale.language.languageCode?.identifier ?? ""
        let separator = ["zh", "ja", "ko", "yue", "th"].contains(language) ? "" : " "
        transcript.reset(separator: separator)
        level = 0; lastAudibleAt = ProcessInfo.processInfo.systemUptime; failures = 0; errorCode = nil; errorDetail = nil
        currentTerms = sanitizedTerms
        lastSpeechAt = ProcessInfo.processInfo.systemUptime
        lastLevelNotifiedAt = 0; lastNotifiedLevel = 0
        recognizer.queue = queue
        self.recognizer = recognizer
        state = "recording"
        startTaskLocked()
        do {
            if let file { try feedFileLocked(path: file) } else { try startEngineLocked(uid: uid) }
        } catch {
            task?.cancel(); task = nil; request = nil; self.recognizer = nil
            state = "idle"
            bumpRevisionLocked()
            throw error
        }
        bumpRevisionLocked()
        return ["session": gen, "locale": resolvedSfId, "engine": "sf_speech", "rev": revision]
    }

    /// Stop listening: audio ends, the recognizer finalizes what it heard (`finishing`), then `idle` with final text.
    public func stop() {
        condition.lock()
        guard state == "recording" else { condition.unlock(); return }
        state = "finishing"
        let gen = session
        let isAnalyzer = activeEngine == "speech_analyzer"
        stopEngineLocked()
        if isAnalyzer {
            if #available(macOS 26, *) {
                finishAnalyzerInputLocked()
            }
        } else {
            request?.endAudio()
        }
        bumpRevisionLocked()
        condition.unlock()

        // Event-driven finish normally lands in 100–400ms; close the session either way after a safety deadline.
        DispatchQueue.global().asyncAfter(deadline: .now() + 3.0) { [weak self] in
            guard let self else { return }
            self.condition.lock(); defer { self.condition.unlock() }
            if self.session == gen && self.state == "finishing" { self.finishLocked() }
        }
    }

    /// Drop the session at once (the composer went away): no final result is waited for.
    public func cancel() {
        condition.lock(); defer { condition.unlock() }
        guard state == "recording" || state == "finishing" else { return }
        stopEngineLocked()
        if activeEngine == "speech_analyzer" {
            if #available(macOS 26, *) {
                cancelAnalyzerLocked()
            }
        } else {
            request?.endAudio()
        }
        finishLocked()
    }

    /// Snapshot the current session without consuming anything.
    public func drain() -> [String: Any] {
        condition.lock(); defer { condition.unlock() }
        return snapshotLocked()
    }

    /// Block on a libuv worker thread until `revision > afterRev`, the session ends/changes, or `timeoutMs` elapses.
    /// Gives main process near-zero-latency push updates without polling loops or N-API ABI changes.
    public func wait(session expectedSession: Int?, afterRev: Int, timeoutMs: Int) -> [String: Any] {
        let clampedMs = max(20, min(timeoutMs, 2000))
        let deadline = Date(timeIntervalSinceNow: Double(clampedMs) / 1000.0)
        condition.lock(); defer { condition.unlock() }
        while true {
            let sessionMismatch = expectedSession != nil && expectedSession != session
            let settled = state != "recording" && state != "finishing"
            if sessionMismatch || revision > afterRev || settled {
                return snapshotLocked()
            }
            if !condition.wait(until: deadline) {
                return snapshotLocked()
            }
        }
    }

    // MARK: - Snapshot & signalling

    private func currentRevision() -> Int {
        condition.lock(); defer { condition.unlock() }
        return revision
    }

    private func bumpRevisionLocked() {
        revision += 1
        condition.broadcast()
    }

    private func updateLevelLocked(_ nextLevel: Double) {
        level = nextLevel
        let now = ProcessInfo.processInfo.systemUptime
        if now - lastLevelNotifiedAt >= Self.levelNotifyInterval || abs(nextLevel - lastNotifiedLevel) >= 0.08 {
            lastLevelNotifiedAt = now
            lastNotifiedLevel = nextLevel
            bumpRevisionLocked()
        }
    }

    private func snapshotLocked() -> [String: Any] {
        let activeText: String
        let activeCommitted: String
        let activePartial: String
        let activeLocale: String?
        if let dual = dualArbiter {
            let lane = dual.activeLane
            activeText = lane.transcript.text
            activeCommitted = lane.transcript.committedText
            activePartial = lane.transcript.partial
            activeLocale = lane.localeId
        } else {
            activeText = transcript.text
            activeCommitted = transcript.committedText
            activePartial = transcript.partial
            activeLocale = detectedLocale
        }
        var result: [String: Any] = [
            "state": state,
            "session": session,
            "rev": revision,
            "engine": activeEngine,
            "text": activeText,
            "committed": activeCommitted,
            "partial": activePartial,
            "level": level,
            "silent": state == "recording" && activeText.isEmpty && lastAudibleAt > 0 && ProcessInfo.processInfo.systemUptime - lastAudibleAt >= Self.micSilentSeconds,
        ]
        if let activeLocale { result["detectedLocale"] = activeLocale }
        if let errorCode { result["error"] = errorCode }
        if let errorDetail { result["errorDetail"] = errorDetail }
        return result
    }

    private func finishLocked() {
        taskGeneration += 1
        if dualArbiter != nil {
            dualArbiter?.commitAll()
        } else {
            transcript.commitPartial()
        }
        task?.cancel(); task = nil; request = nil; recognizer = nil
        cleanupAnalyzerLocked()
        feeding = false
        level = 0
        taskStartedAt = 0
        if state != "error" { state = "idle" }
        bumpRevisionLocked()
    }

    // MARK: - SpeechAnalyzer (macOS 26+)

    @available(macOS 26, *)
    private final class ContinuationBox: @unchecked Sendable {
        var continuation: AsyncStream<AnalyzerInput>.Continuation?
        var finished = false
        init(_ continuation: AsyncStream<AnalyzerInput>.Continuation) { self.continuation = continuation }
        func finish() {
            guard !finished else { return }
            finished = true
            continuation?.finish()
            continuation = nil
        }
    }

    @available(macOS 26, *)
    private final class AnalyzerBox: @unchecked Sendable {
        let analyzer: SpeechAnalyzer
        init(_ analyzer: SpeechAnalyzer) { self.analyzer = analyzer }
    }

    @available(macOS 26, *)
    private func finishAnalyzerInputLocked() {
        for box in analyzerContinuationBoxes {
            (box as? ContinuationBox)?.finish()
        }
    }

    @available(macOS 26, *)
    private func cancelAnalyzerLocked() {
        for box in analyzerContinuationBoxes {
            (box as? ContinuationBox)?.finish()
        }
        let boxes = analyzerRefBoxes.compactMap { $0 as? AnalyzerBox }
        analyzerRefBoxes = []
        analyzerContinuationBoxes = []
        for t in analyzerResultTasks { t.cancel() }
        analyzerResultTasks = []
        for t in analyzerTasks { t.cancel() }
        analyzerTasks = []
        analyzerActiveCount = 0
        analyzerFinishedLanes.removeAll()
        if !boxes.isEmpty {
            Task.detached(priority: .userInitiated) {
                for box in boxes { await box.analyzer.cancelAndFinishNow() }
            }
        }
    }

    private func cleanupAnalyzerLocked() {
        if #available(macOS 26, *) {
            for box in analyzerContinuationBoxes {
                (box as? ContinuationBox)?.finish()
            }
        }
        analyzerContinuationBoxes = []
        analyzerRefBoxes = []
        analyzerResampler = nil
        for t in analyzerResultTasks { t.cancel() }
        analyzerResultTasks = []
        for t in analyzerTasks { t.cancel() }
        analyzerTasks = []
        analyzerActiveCount = 0
        analyzerFinishedLanes.removeAll()
    }

    @available(macOS 26, *)
    private func startSpeechAnalyzers(gen: Int, locales: [Locale], localeIds: [String], uid: String?, file: String?, terms: [String]) throws {
        var transcribers: [SpeechTranscriber] = []
        var analyzers: [SpeechAnalyzer] = []
        let options = SpeechAnalyzer.Options(priority: .userInitiated, modelRetention: .lingering)
        let attrs: Set<SpeechTranscriber.ResultAttributeOption> = locales.count >= 2 ? [.transcriptionConfidence] : []
        for locale in locales {
            let t = SpeechTranscriber(
                locale: locale,
                transcriptionOptions: [.etiquetteReplacements],
                reportingOptions: [.volatileResults, .fastResults],
                attributeOptions: attrs
            )
            transcribers.append(t)
            analyzers.append(SpeechAnalyzer(modules: [t], options: options))
        }

        var compatibleFormat: AVAudioFormat?
        let formatSem = DispatchSemaphore(value: 0)
        Task.detached(priority: .userInitiated) {
            if !terms.isEmpty {
                for analyzer in analyzers {
                    let ctx = AnalysisContext()
                    ctx.contextualStrings[.general] = terms
                    try? await analyzer.setContext(ctx)
                }
            }
            compatibleFormat = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: transcribers)
            formatSem.signal()
        }
        _ = formatSem.wait(timeout: .now() + 3.0)

        var streams: [AsyncStream<AnalyzerInput>] = []
        var contBoxes: [ContinuationBox] = []
        for _ in locales {
            var captured: AsyncStream<AnalyzerInput>.Continuation?
            let stream = AsyncStream<AnalyzerInput> { captured = $0 }
            guard let captured else { throw CUError("engine_failed", "SpeechAnalyzer failed to create input stream.") }
            streams.append(stream)
            contBoxes.append(ContinuationBox(captured))
        }
        let analyzerBoxes = analyzers.map { AnalyzerBox($0) }

        condition.lock()
        guard session == gen, state == "recording" else {
            condition.unlock()
            for box in contBoxes { box.finish() }
            return
        }
        analyzerContinuationBoxes = contBoxes
        analyzerRefBoxes = analyzerBoxes
        analyzerActiveCount = locales.count
        analyzerFinishedLanes.removeAll()
        if let compatibleFormat {
            analyzerResampler = AudioBufferResampler(targetFormat: compatibleFormat)
        }
        condition.unlock()

        var resultTasks: [Task<Void, Never>] = []
        var runTasks: [Task<Void, Never>] = []
        for idx in locales.indices {
            let transcriber = transcribers[idx]
            let analyzer = analyzers[idx]
            let stream = streams[idx]
            let laneIndex = idx
            let resultTask = Task.detached(priority: .userInitiated) { [weak self] in
                do {
                    for try await result in transcriber.results {
                        guard let self else { break }
                        let piece = String(result.text.characters)
                        var confSum = 0.0
                        var confCount = 0
                        for run in result.text.runs {
                            if let c = run.transcriptionConfidence {
                                confSum += Double(c)
                                confCount += 1
                            }
                        }
                        let meanConf: Double? = confCount > 0 ? confSum / Double(confCount) : nil
                        if !self.applyAnalyzerResult(gen: gen, laneIndex: laneIndex, piece: piece, isFinal: result.isFinal, confidence: meanConf) {
                            break
                        }
                    }
                } catch {
                    self?.handleAnalyzerError(gen: gen, laneIndex: laneIndex, error: error, onlyIfEmpty: true)
                }
            }
            let runTask = Task.detached(priority: .userInitiated) { [weak self] in
                do {
                    if let compatibleFormat {
                        try await analyzer.prepareToAnalyze(in: compatibleFormat)
                    }
                    try await analyzer.start(inputSequence: stream)
                    try await analyzer.finalizeAndFinishThroughEndOfInput()
                } catch is CancellationError {
                    return
                } catch {
                    self?.handleAnalyzerError(gen: gen, laneIndex: laneIndex, error: error, onlyIfEmpty: true)
                    return
                }
                // Wait for resultTask to finish draining transcriber.results before closing the session.
                await resultTask.value
                self?.handleAnalyzerFinished(gen: gen, laneIndex: laneIndex)
            }
            resultTasks.append(resultTask)
            runTasks.append(runTask)
        }

        condition.lock()
        analyzerResultTasks = resultTasks
        analyzerTasks = runTasks
        do {
            if let file { try feedFileLocked(path: file) } else { try startEngineLocked(uid: uid) }
        } catch {
            condition.unlock()
            throw error
        }
        condition.unlock()
    }

    private func enqueueAudioBufferLocked(_ buffer: AVAudioPCMBuffer) {
        if activeEngine == "speech_analyzer" {
            if #available(macOS 26, *) {
                let converted = analyzerResampler?.convert(buffer) ?? buffer
                let input = AnalyzerInput(buffer: converted)
                for box in analyzerContinuationBoxes {
                    (box as? ContinuationBox)?.continuation?.yield(input)
                }
            }
        } else {
            request?.append(buffer)
        }
    }

    private func applyAnalyzerResult(gen: Int, laneIndex: Int, piece: String, isFinal: Bool, confidence: Double?) -> Bool {
        condition.lock(); defer { condition.unlock() }
        guard session == gen, state == "recording" || state == "finishing" else { return false }
        let changed: Bool
        if dualArbiter != nil {
            changed = dualArbiter?.apply(laneIndex: laneIndex, text: piece, isFinal: isFinal, confidence: confidence) ?? false
            detectedLocale = dualArbiter?.activeLane.localeId
        } else {
            changed = isFinal ? transcript.appendFinal(piece) : transcript.setVolatile(piece)
        }
        if changed { bumpRevisionLocked() }
        return true
    }

    private func handleAnalyzerError(gen: Int, laneIndex: Int, error: Error, onlyIfEmpty: Bool) {
        condition.lock(); defer { condition.unlock() }
        guard session == gen, state == "recording" || state == "finishing" else { return }
        errorDetail = "\(error)"
        guard analyzerFinishedLanes.insert(laneIndex).inserted else { return }
        analyzerActiveCount = max(0, analyzerActiveCount - 1)
        let hasAnyText = dualArbiter?.activeLane.hasText ?? !transcript.text.isEmpty
        if analyzerActiveCount == 0 {
            if state == "recording" && (!onlyIfEmpty || !hasAnyText) {
                state = "error"
                errorCode = "recognition_failed"
                stopEngineLocked()
            }
            finishLocked()
        }
    }

    private func handleAnalyzerFinished(gen: Int, laneIndex: Int) {
        condition.lock(); defer { condition.unlock() }
        guard session == gen else { return }
        guard analyzerFinishedLanes.insert(laneIndex).inserted else { return }
        analyzerActiveCount = max(0, analyzerActiveCount - 1)
        if state == "finishing" && analyzerActiveCount == 0 {
            finishLocked()
        }
    }

    // MARK: - SFSpeechRecognizer fallback

    private func rotateTaskLocked(now: TimeInterval) {
        guard state == "recording", recognizer != nil else { return }
        transcript.commitPartial()
        lastSpeechAt = now
        startTaskLocked()
    }

    private func maybeRotateTaskLocked(level: Double) {
        guard activeEngine == "sf_speech", state == "recording", taskStartedAt > 0 else { return }
        let now = ProcessInfo.processInfo.systemUptime
        if level >= Self.silenceLevelThreshold { lastSpeechAt = now }
        let age = now - taskStartedAt
        let paused = now - lastSpeechAt >= Self.rotatePauseSeconds
        if (age >= Self.softRotateSeconds && paused) || age >= Self.hardRotateSeconds {
            rotateTaskLocked(now: now)
        }
    }

    private func startTaskLocked() {
        guard let recognizer else { return }
        // Invalidate and close any previous task so late callbacks from it can never overwrite the new task's words.
        taskGeneration += 1
        let taskGen = taskGeneration
        let oldRequest = request
        let oldTask = task
        oldRequest?.endAudio()
        oldTask?.cancel()

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        request.requiresOnDeviceRecognition = true
        request.taskHint = .dictation
        if !currentTerms.isEmpty { request.contextualStrings = currentTerms }
        if #available(macOS 13, *) { request.addsPunctuation = true }
        self.request = request
        taskStartedAt = ProcessInfo.processInfo.systemUptime
        let gen = session
        task = recognizer.recognitionTask(with: request) { [weak self] result, error in
            guard let self else { return }
            self.condition.lock(); defer { self.condition.unlock() }
            guard self.session == gen, self.taskGeneration == taskGen, self.state == "recording" || self.state == "finishing" else { return }
            if let result {
                let segments = result.bestTranscription.segments
                let prevText = self.transcript.text
                let hasWords = self.transcript.apply(
                    text: result.bestTranscription.formattedString,
                    startTime: segments.first?.timestamp,
                    endTime: segments.last.map { $0.timestamp + $0.duration },
                    hasConfidence: segments.first.map { $0.confidence > 0 } ?? false,
                    isFinal: result.isFinal
                )
                if hasWords { self.failures = 0 }
                if self.transcript.text != prevText || result.isFinal {
                    self.bumpRevisionLocked()
                }
                if result.isFinal {
                    if self.state == "recording" { self.startTaskLocked() } else { self.finishLocked() }
                }
            } else if let error {
                let ns = error as NSError
                self.errorDetail = "\(ns.domain) \(ns.code): \(ns.localizedDescription)"
                if ns.domain == "kLSRErrorDomain" && ns.code == 201 {
                    self.state = "error"
                    self.errorCode = "dictation_disabled"
                    self.request?.endAudio()
                    self.stopEngineLocked()
                    self.finishLocked()
                    return
                }
                self.transcript.commitPartial()
                if self.state == "finishing" { self.finishLocked(); return }
                self.failures += 1
                if self.failures <= 3 { self.startTaskLocked() } else {
                    self.state = "error"
                    self.errorCode = "recognition_failed"
                    self.request?.endAudio()
                    self.stopEngineLocked()
                    self.finishLocked()
                }
            }
        }
    }

    // MARK: - audio

    private func startEngineLocked(uid: String?) throws {
        let engine = AVAudioEngine()
        let input = engine.inputNode
        if let uid, !uid.isEmpty, let device = WatchRecordVoiceover.deviceId(forUID: uid), let unit = input.audioUnit {
            var id = device
            AudioUnitSetProperty(unit, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &id, UInt32(MemoryLayout<AudioDeviceID>.size))
        }
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else {
            throw CUError("no_input_format", "Dictation: the microphone has no usable input format.")
        }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            guard let self else { return }
            let rms = WatchRecordVoiceover.rms(buffer)
            self.condition.lock(); defer { self.condition.unlock() }
            guard self.state == "recording" else { return }
            if Double(rms) > Self.audibleRms { self.lastAudibleAt = ProcessInfo.processInfo.systemUptime }
            let nextLevel = max(0, min(1, (20 * log10(max(rms, 1e-7)) + 50) / 50))
            self.updateLevelLocked(nextLevel)
            self.maybeRotateTaskLocked(level: nextLevel)
            self.enqueueAudioBufferLocked(buffer)
        }
        engine.prepare()
        do { try engine.start() } catch {
            input.removeTap(onBus: 0)
            throw CUError("engine_failed", "Dictation: the microphone did not start: \(error.localizedDescription)")
        }
        self.engine = engine
    }

    private func stopEngineLocked() {
        feeding = false
        guard let engine else { return }
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        self.engine = nil
    }

    /// Tests: feed the file's audio in 100 ms buffers at real-time pace.
    private func feedFileLocked(path: String) throws {
        let file: AVAudioFile
        do { file = try AVAudioFile(forReading: URL(fileURLWithPath: path)) } catch {
            throw CUError("invalid_params", "Dictation: cannot read \(path): \(error.localizedDescription)")
        }
        feeding = true
        let gen = session
        DispatchQueue.global().async { [weak self] in
            let format = file.processingFormat
            let frames = AVAudioFrameCount(max(1, format.sampleRate / 10))
            while true {
                guard let self else { return }
                guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { break }
                do { try file.read(into: buffer, frameCount: frames) } catch { break }
                if buffer.frameLength == 0 { break }
                self.condition.lock()
                let live = self.session == gen && self.feeding && self.state == "recording"
                if live {
                    let rms = WatchRecordVoiceover.rms(buffer)
                    if Double(rms) > Self.audibleRms { self.lastAudibleAt = ProcessInfo.processInfo.systemUptime }
                    let nextLevel = max(0, min(1, (20 * log10(max(rms, 1e-7)) + 50) / 50))
                    self.updateLevelLocked(nextLevel)
                    self.maybeRotateTaskLocked(level: nextLevel)
                    self.enqueueAudioBufferLocked(buffer)
                }
                self.condition.unlock()
                if !live { return }
                Thread.sleep(forTimeInterval: Double(buffer.frameLength) / format.sampleRate)
            }
        }
    }
}
