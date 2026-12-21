import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, getLang, normalizeLang, setDictionary, t } from '@/common/i18n';
import en from '@/common/i18n/locales/en.json';
import ja from '@/common/i18n/locales/ja.json';
import zh from '@/common/i18n/locales/zh.json';

describe('화면 다국어', () => {
  afterEach(() => {
    setDictionary('ko', {});
    localStorage.clear();
  });

  it('원문(한국어)이 키이고, 사전에 없으면 원문을 쓴다', () => {
    expect(t('저장')).toBe('저장');
    setDictionary('en', { 저장: 'Save', '새 쪽지 {0}개': '{0} new notes' });
    expect(t('저장')).toBe('Save');
    expect(t('새 쪽지 {0}개', 3)).toBe('3 new notes');
    expect(t('사전에 없는 문구')).toBe('사전에 없는 문구');
  });

  it('값 자리는 JSX 처럼 true / false / null / undefined 를 빈 글자로', () => {
    expect(t('{0}-{1}-{2}-{3}', 0, false, null, undefined)).toBe('0---');
  });

  it('지원 언어(기존 ko / en / ja / zh)로 맞춘다', () => {
    expect(normalizeLang('ko-KR')).toBe('ko');
    expect(normalizeLang('EN')).toBe('en');
    expect(normalizeLang('zh_CN')).toBe('zh');
    expect(normalizeLang('fr')).toBeNull();
    expect(normalizeLang(null)).toBeNull();
  });

  it('언어를 바꾸면 저장하고 다시 읽는다. 같은 언어나 모르는 언어는 그대로', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload, assign: vi.fn() });
    expect(getLang()).toBe('ko');
    expect(changeLanguage('ko')).toBe(false);
    expect(changeLanguage('xx')).toBe(false);
    expect(changeLanguage('en')).toBe(true);
    expect(localStorage.getItem('varsql.lang')).toBe('en');
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('영어 / 일본어 / 중국어 사전은 같은 키를 가지고 값 자리 {n} 이 원문과 같다', () => {
    const keys = Object.keys(en);
    for (const dict of [ja, zh] as Record<string, string>[]) {
      expect(Object.keys(dict).sort()).toEqual([...keys].sort());
    }
    const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    for (const dict of [en, ja, zh] as Record<string, string>[]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim(), key).not.toBe('');
        expect(holes(value), key).toBe(holes(key));
      }
    }
  });

  it('소스의 t() / tn() 원문은 모두 사전에 있고, 원문은 글자 그대로 쓴다', () => {
    // 소스 글자를 그대로 읽는다(i18n 자신과 .d.ts 는 뺀다)
    const files = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/common/i18n/**', '!/src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(files).length).toBeGreaterThan(50);
    const missing: string[] = [];
    const nonLiteral: string[] = [];
    for (const [file, text] of Object.entries(files)) {
      const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['t', 'tn'].includes(node.expression.text)) {
          const arg = node.arguments[0];
          if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
            if (!(arg.text in en)) missing.push(arg.text);
          } else {
            nonLiteral.push(`${file}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(nonLiteral).toEqual([]);
    expect([...new Set(missing)]).toEqual([]);
  });
});
