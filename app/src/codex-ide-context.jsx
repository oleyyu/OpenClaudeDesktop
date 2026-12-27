import React, { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { CdsButton } from './cds-core.mjs';

const hint = () => t('Open this folder in VS Code and run “OpenClaude: Toggle Editor Context Sharing” first.');
const same = (a, b) => a && b && a.relative === b.relative && a.start === b.start && a.end === b.end;

// Share only within this view of this project. At submit, verify that the
// preview has not changed or been revoked before sending any file metadata.
export function useCodexEditor(call, cwd) {
  const [preview, setPreview] = useState(null);
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current++;
    setPreview(null);
  }, []);
  const current = cwd && preview?.cwd === cwd ? preview : null;
  useEffect(() => {
    stop();
  }, [cwd, stop]);
  const read = useCallback(async () => {
    if (!cwd) return null;
    const entry = await call('codex-ide-context', { cwd }).catch(() => null);
    return entry && { cwd, ...entry };
  }, [cwd, call]);
  const toggle = async () => {
    if (current) {
      stop();
      return;
    }
    const token = ++generation.current;
    const value = await read();
    if (generation.current !== token) return;
    if (!value) throw new Error(hint());
    setPreview(value);
  };
  useEffect(() => {
    if (!current) return;
    let live = true;
    const timer = setInterval(async () => {
      const value = await read();
      if (!live) return;
      if (!value) stop();
      else if (!same(value, current)) setPreview(value);
    }, 1500);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [current, read, stop]);
  const input = async () => {
    if (!current) return null;
    const token = generation.current;
    const next = await read();
    if (token !== generation.current || !same(next, current)) return null;
    const { relative, start, end } = next;
    return {
      type: 'text',
      text: 'IDE context (VS Code): ' + JSON.stringify({ file: relative, startLine: start, endLine: end }),
      text_elements: [],
    };
  };
  return { current, toggle, stop, input };
}

export function CodexEditorPreview({ editor }) {
  const { relative, start, end } = editor.current;
  const label = relative + ':' + start + (end === start ? '' : '–' + end);
  return (
    <div className="codex-ide-preview">
      <span>VS Code</span>
      <bdi title={label}>{label}</bdi>
      <CdsButton size="sm" variant="ghost" onClick={editor.stop}>
        {t('Stop sharing')}
      </CdsButton>
    </div>
  );
}
