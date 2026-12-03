// Test-only (transcript lane, U-ALL-FIX-1126 r4-06): the Chat answer body is the generated chat-renderer-v4 (ca2ef848d EP →
// c89efce1a Mu), whose ca129fbf3 builds hast-util-from-dom's parser at module load (`var pe = new DOMParser()`). For tests
// that already install their own `document` stand-in and only lack the parser. SSR never parses HTML through it (tests that
// do install katex-mini-dom's parser). Import it before any graph module.
globalThis.DOMParser ??= class DOMParser { parseFromString() { throw Error("DOMParser.parseFromString used"); } };
