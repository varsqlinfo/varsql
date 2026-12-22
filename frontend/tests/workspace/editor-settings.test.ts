import { describe, expect, it } from 'vitest';
import { cleanFontFamily, DEFAULT_EDITOR_SETTINGS, normalizeEditorSettings, parseEditorSettings, toMonacoOptions } from '@/pages/database/workspace/tools/editorSettings';

describe('SQL 편집기 설정', () => {
  it('값이 없거나 JSON 이 아니면 기본값', () => {
    expect(parseEditorSettings('')).toEqual(DEFAULT_EDITOR_SETTINGS);
    expect(parseEditorSettings(null)).toEqual(DEFAULT_EDITOR_SETTINGS);
    expect(parseEditorSettings('{oops')).toEqual(DEFAULT_EDITOR_SETTINGS);
  });

  it('틀린 항목만 기본값으로 바꾸고 범위를 맞춘다', () => {
    expect(normalizeEditorSettings({ fontSize: 100, tabSize: 3, insertSpaces: 'yes', renderWhitespace: 'x', lineNumbers: false })).toEqual({
      ...DEFAULT_EDITOR_SETTINGS,
      fontSize: 40,
      lineNumbers: false,
    });
    expect(normalizeEditorSettings({ fontSize: 2 }).fontSize).toBe(8);
    expect(normalizeEditorSettings({ fontSize: 'abc' }).fontSize).toBe(13);
    expect(normalizeEditorSettings({ tabSize: 8, renderWhitespace: 'all' })).toMatchObject({ tabSize: 8, renderWhitespace: 'all' });
  });

  it('글꼴 이름에는 쓸 수 있는 글자만 남긴다', () => {
    expect(cleanFontFamily('D2Coding, \'Courier New\'')).toBe('D2Coding, \'Courier New\'');
    expect(cleanFontFamily('맑은 고딕')).toBe('맑은 고딕');
    expect(cleanFontFamily('a; background:url(x)')).toBe('a backgroundurlx');
    expect(cleanFontFamily(12)).toBe('');
  });

  it('Monaco 옵션으로 바꾼다', () => {
    expect(toMonacoOptions({ ...DEFAULT_EDITOR_SETTINGS, fontSize: 16, fontFamily: 'D2Coding', tabSize: 2, insertSpaces: false, lineNumbers: false, renderWhitespace: 'all' })).toEqual({
      fontSize: 16,
      fontFamily: 'D2Coding',
      tabSize: 2,
      insertSpaces: false,
      detectIndentation: false,
      lineNumbers: 'off',
      renderWhitespace: 'all',
    });
    // 글꼴을 비우면 기본 글꼴을 값으로 준다(이전 글꼴이 남지 않게)
    expect(toMonacoOptions(DEFAULT_EDITOR_SETTINGS).fontFamily).toContain('monospace');
  });
});
