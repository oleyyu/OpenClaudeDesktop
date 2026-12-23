import XCTest
@testable import ComputerUseCore

final class DictationTests: XCTestCase {
    func testEmptyFinalDoesNotErasePartial() {
        var transcript = DictationTranscript(separator: " ")
        XCTAssertTrue(transcript.apply(text: "Please refactor the authentication middleware", startTime: 0, endTime: 2.5, hasConfidence: false, isFinal: false))
        XCTAssertFalse(transcript.apply(text: "", startTime: nil, endTime: nil, hasConfidence: false, isFinal: true))
        XCTAssertEqual(transcript.text, "Please refactor the authentication middleware")
        XCTAssertEqual(transcript.committed, ["Please refactor the authentication middleware"])
    }

    func testEmptyMidTaskUpdateDoesNotErasePartial() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "First long sentence right here", startTime: 0, endTime: 2.0, hasConfidence: false, isFinal: false)
        XCTAssertFalse(transcript.apply(text: "   ", startTime: nil, endTime: nil, hasConfidence: false, isFinal: false))
        XCTAssertEqual(transcript.text, "First long sentence right here")
    }

    func testConfidenceFinalizedChunkResetCommitsEarlierWords() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "I want to build a new dashboard", startTime: 0, endTime: 2.4, hasConfidence: true, isFinal: false)
        transcript.apply(text: "and export the results as CSV", startTime: 3.1, endTime: 4.8, hasConfidence: false, isFinal: false)
        XCTAssertEqual(transcript.text, "I want to build a new dashboard and export the results as CSV")
        XCTAssertEqual(transcript.committed, ["I want to build a new dashboard"])
    }

    func testDisjointTimestampJumpWithSamePrefixCommitsBothChinesePhrases() {
        var transcript = DictationTranscript(separator: "")
        transcript.apply(text: "今天天气真不错", startTime: 0, endTime: 2.2, hasConfidence: false, isFinal: false)
        transcript.apply(text: "今天天气很冷", startTime: 3.0, endTime: 4.6, hasConfidence: false, isFinal: false)
        XCTAssertEqual(transcript.text, "今天天气真不错今天天气很冷")
    }

    func testNormalGrowingPartialAndPunctuationRevisionDoNotDuplicate() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "hello world", startTime: 0, endTime: 1.0, hasConfidence: false, isFinal: false)
        transcript.apply(text: "Hello, world, how are you?", startTime: 0, endTime: 2.1, hasConfidence: true, isFinal: false)
        transcript.apply(text: "Hello, world, how are you doing?", startTime: 0, endTime: 2.6, hasConfidence: false, isFinal: true)
        XCTAssertEqual(transcript.text, "Hello, world, how are you doing?")
        XCTAssertEqual(transcript.committed.count, 1)
    }

    func testLargeNonPrefixDropWithoutTimestampsCommitsPreviousPartial() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "We should update the backend handler and also add proper logging", startTime: nil, endTime: nil, hasConfidence: false, isFinal: false)
        transcript.apply(text: "then run the tests", startTime: nil, endTime: nil, hasConfidence: false, isFinal: true)
        XCTAssertEqual(transcript.text, "We should update the backend handler and also add proper logging then run the tests")
    }

    func testSpokenNumberNormalizedToDigitsDoesNotDuplicate() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "Set the timeout to one hundred and twenty seconds", startTime: 0, endTime: 2.8, hasConfidence: true, isFinal: false)
        transcript.apply(text: "Set the timeout to 120 seconds", startTime: 0, endTime: 2.8, hasConfidence: false, isFinal: true)
        XCTAssertEqual(transcript.text, "Set the timeout to 120 seconds")
        XCTAssertEqual(transcript.committed.count, 1)
    }

    func testLongResetWithoutTimestampWithDigitInNewPhraseStillCommitsWhenConfidenceFinalized() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "Open the settings panel and check the keyboard tab", startTime: nil, endTime: nil, hasConfidence: true, isFinal: false)
        transcript.apply(text: "step 2 is done", startTime: nil, endTime: nil, hasConfidence: false, isFinal: true)
        XCTAssertEqual(transcript.text, "Open the settings panel and check the keyboard tab step 2 is done")
    }

    func testMidUtteranceBufferResetDropsPrefixEvenWithoutConfidence() {
        var transcript = DictationTranscript(separator: " ")
        transcript.apply(text: "The first half of a very long dictation session should stay intact", startTime: 0.0, endTime: 18.0, hasConfidence: false, isFinal: false)
        transcript.apply(text: "and the second half continues here", startTime: 15.0, endTime: 21.0, hasConfidence: false, isFinal: true)
        XCTAssertEqual(transcript.text, "The first half of a very long dictation session should stay intact and the second half continues here")
    }

    func testScriptAwareJoinHandlesMixedCjkAndEnglish() {
        XCTAssertEqual(DictationTranscript.joinSegments("帮我查一下", "Deepgram"), "帮我查一下Deepgram")
        XCTAssertEqual(DictationTranscript.joinSegments("Deepgram", "的接口"), "Deepgram的接口")
        XCTAssertEqual(DictationTranscript.joinSegments("hello", "world"), "hello world")
        XCTAssertEqual(DictationTranscript.joinSegments("hello", ","), "hello,")
        XCTAssertEqual(DictationTranscript.joinSegments("3", ".14"), "3.14")
    }

    func testVolatileAndFinalTranscriptSplitCommittedFromPartial() {
        var transcript = DictationTranscript(separator: " ")
        XCTAssertTrue(transcript.setVolatile("hel"))
        XCTAssertEqual(transcript.committedText, "")
        XCTAssertEqual(transcript.partial, "hel")
        XCTAssertTrue(transcript.appendFinal("Hello"))
        XCTAssertEqual(transcript.committedText, "Hello")
        XCTAssertEqual(transcript.partial, "")
        XCTAssertTrue(transcript.setVolatile("world"))
        XCTAssertEqual(transcript.text, "Hello world")
        XCTAssertTrue(transcript.appendFinal("world!"))
        XCTAssertEqual(transcript.text, "Hello world!")
        XCTAssertEqual(transcript.committed.count, 2)
    }

    func testCjkPunctuationSpacingCleanup() {
        XCTAssertEqual(
            DictationTranscript.cleanCjkPunctuationSpacing("你好 ，请帮我检查一下 API接口是否正常运行 。"),
            "你好，请帮我检查一下 API接口是否正常运行。"
        )
        XCTAssertEqual(
            DictationTranscript.cleanCjkPunctuationSpacing("Hello, world."),
            "Hello, world."
        )
    }

    func testSanitizeTermsDeduplicatesTrimsAndCaps() {
        let terms = Dictation.sanitizeTerms(["  Deepgram ", "deepgram", "", String(repeating: "x", count: 65), "OpenClaude"])
        XCTAssertEqual(terms, ["Deepgram", "OpenClaude"])
    }

    func testMatchedAnalyzerLocaleMapsChineseVariants() {
        if #available(macOS 26, *) {
            let installed = ["en-US", "yue-CN", "zh-CN", "zh-TW"]
            XCTAssertEqual(Dictation.matchedAnalyzerLocale(for: "zh-CN", installed: installed)?.identifier.replacingOccurrences(of: "_", with: "-"), "zh-CN")
            XCTAssertEqual(Dictation.matchedAnalyzerLocale(for: "zh-Hans", installed: installed)?.identifier.replacingOccurrences(of: "_", with: "-"), "zh-CN")
            XCTAssertEqual(Dictation.matchedAnalyzerLocale(for: "zh-Hant", installed: installed)?.identifier.replacingOccurrences(of: "_", with: "-"), "zh-TW")
            XCTAssertEqual(Dictation.matchedAnalyzerLocale(for: "zh-HK", installed: installed)?.identifier.replacingOccurrences(of: "_", with: "-"), "yue-CN")
            XCTAssertEqual(Dictation.matchedAnalyzerLocale(for: "en-GB", installed: installed)?.identifier.replacingOccurrences(of: "_", with: "-"), "en-US")
            XCTAssertNil(Dictation.matchedAnalyzerLocale(for: "fr-FR", installed: installed))
        }
    }

    func testDualArbiterSelectsChineseOverEnglishGarbleAndBack() {
        var arbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        // Chinese utterance: zh-CN wins with high confidence while en-US emits low-confidence garble.
        arbiter.apply(laneIndex: 1, text: "Yan ho po yi Xian shi.", isFinal: true, confidence: 0.13)
        arbiter.apply(laneIndex: 0, text: "帮我检查一下 API。", isFinal: true, confidence: 0.94)
        XCTAssertEqual(arbiter.activeLane.localeId, "zh-CN")
        XCTAssertEqual(arbiter.activeLane.transcript.text, "帮我检查一下 API。")

        // English utterance in a fresh session: en-US beats zh-CN cleanly.
        var enArbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        enArbiter.apply(laneIndex: 0, text: "Please refactor the oftenicato", isFinal: true, confidence: 0.71)
        enArbiter.apply(laneIndex: 1, text: "Please refactor the authentication middleware.", isFinal: true, confidence: 0.91)
        XCTAssertEqual(enArbiter.activeLane.localeId, "en-US")
        XCTAssertEqual(enArbiter.activeLane.transcript.text, "Please refactor the authentication middleware.")
    }

    func testDualArbiterSwitchesToChineseImmediatelyDuringVolatileWhenEnglishFiresFirst() {
        // Real SpeechTranscriber behavior: volatile results have confidence == nil, and en-US often fires first.
        var arbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        arbiter.apply(laneIndex: 1, text: "Sin", isFinal: false, confidence: nil)
        XCTAssertEqual(arbiter.activeLane.localeId, "en-US")
        // As soon as zh-CN emits its first Chinese character, it must take over immediately without waiting for isFinal.
        arbiter.apply(laneIndex: 0, text: "今", isFinal: false, confidence: nil)
        XCTAssertEqual(arbiter.activeLane.localeId, "zh-CN")
        XCTAssertEqual(arbiter.activeLane.transcript.text, "今")
        arbiter.apply(laneIndex: 1, text: "Sin Tiian Tieniheno", isFinal: false, confidence: nil)
        arbiter.apply(laneIndex: 0, text: "今天天气很好", isFinal: false, confidence: nil)
        XCTAssertEqual(arbiter.activeLane.localeId, "zh-CN")
        XCTAssertEqual(arbiter.activeLane.transcript.text, "今天天气很好")
    }

    func testDualArbiterPrefersEnglishWhenChineseLaneEmitsLatinOnlyDespiteHigherConfidence() {
        // Real SpeechTranscriber behavior on short/technical English: zh-CN can emit misspelled Latin (even with `。`)
        // at higher raw confidence than en-US, while containing zero CJK ideographs.
        var shortArbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        shortArbiter.apply(laneIndex: 0, text: "Yes do it。", isFinal: true, confidence: 0.892)
        shortArbiter.apply(laneIndex: 1, text: "Yes, do it.", isFinal: true, confidence: 0.725)
        XCTAssertEqual(shortArbiter.activeLane.localeId, "en-US")
        XCTAssertEqual(shortArbiter.activeLane.transcript.text, "Yes, do it.")

        var techArbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        techArbiter.apply(laneIndex: 0, text: "Check itstadus", isFinal: true, confidence: 0.740)
        techArbiter.apply(laneIndex: 1, text: "Check get status.", isFinal: true, confidence: 0.555)
        XCTAssertEqual(techArbiter.activeLane.localeId, "en-US")
        XCTAssertEqual(techArbiter.activeLane.transcript.text, "Check get status.")
    }

    func testDualArbiterPreservesChineseWhenSessionSwitchesFromEnglishToChinese() {
        var arbiter = DictationDualArbiter(localeIds: ["zh-CN", "en-US"], initialIndex: 0)
        arbiter.apply(laneIndex: 1, text: "There is a problem in OpenClaude.", isFinal: true, confidence: 0.873)
        XCTAssertEqual(arbiter.activeLane.localeId, "en-US")
        arbiter.apply(laneIndex: 0, text: "The is a problem in OpenClaude今天天气很好", isFinal: true, confidence: 0.815)
        XCTAssertEqual(arbiter.activeLane.localeId, "zh-CN")
        XCTAssertTrue(arbiter.activeLane.transcript.text.contains("今天天气很好"))
    }

    func testAutoAnalyzerLocalesIncludesChineseAndEnglish() {
        if #available(macOS 26, *) {
            let installed = ["en-US", "zh-CN", "zh-TW"]
            let hans = Dictation.autoAnalyzerLocales(installed: installed, preferredLanguages: ["en-TW", "zh-Hans-TW", "zh-Hant-TW"])
            XCTAssertEqual(hans.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }, ["zh-CN", "en-US"])
            let hant = Dictation.autoAnalyzerLocales(installed: installed, preferredLanguages: ["en-US", "zh-Hant-TW"])
            XCTAssertEqual(hant.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }, ["zh-TW", "en-US"])
        }
    }
}
