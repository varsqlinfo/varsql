import type { DiffOnMount } from '@monaco-editor/react';
import { ChevronDown, ChevronUp, Database } from 'lucide-react';
import { useRef } from 'react';
import { LazyDiffViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { openWindow } from '@/common/utils/popup';
import { createUid } from '@/common/utils/uid';

type DiffEditor = Parameters<DiffOnMount>[0];

/** 기존 VarsqlInfoConstants(이름 / 메일 / 사이트). 버전은 빌드 버전 */
export const VARSQL_INFO = {
  name: 'varsql',
  version: __APP_VERSION__,
  email: 'varsqlinfo@gmail.com',
  homepage: 'https://varsql.com',
};

/** 도움말 > VARSQL 정보(기존 aboutVarsqlDialog) */
export function AboutVarsqlDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title={t('VARSQL 정보')} onClose={onClose} className="max-w-sm" footer={<Button onClick={onClose}>{t('확인')}</Button>}>
      <div className="flex gap-3 select-text">
        <Database className="size-8 shrink-0" aria-hidden="true" />
        <div className="space-y-2 text-sm">
          <div className="text-lg font-bold">{VARSQL_INFO.name}</div>
          <div>{`Version : ${VARSQL_INFO.version || '-'}`}</div>
          <div><a className="text-primary underline-offset-2 hover:underline" href={`mailto:${VARSQL_INFO.email}`}>{VARSQL_INFO.email}</a></div>
          <div>
            {'Site : '}
            <a className="text-primary underline-offset-2 hover:underline" href={VARSQL_INFO.homepage} target="_blank" rel="noopener noreferrer">{VARSQL_INFO.homepage}</a>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** 새 창에 넘길 원본 글을 잠깐 두는 곳(localStorage). 새 창이 읽으면 지운다 */
const DIFF_ORIGINAL_PREFIX = 'varsql.textDiff.';

/** Text Diff 새 창 주소. key 는 넘길 원본 글의 이름 */
export function textDiffWindowUrl(key?: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/database/text-diff${key ? `?key=${encodeURIComponent(key)}` : ''}`;
}

/**
 * Text Diff 새 창 열기(도구 > Text Diff, 편집기 메뉴의 Diff).
 * original 을 주면 새 창의 왼쪽에 채운다. 새 창은 이 창에 접근하지 못하므로(noopener) 글은 localStorage 로 넘긴다.
 * 창이 차단되면 null.
 */
export function openTextDiffWindow(original?: string): Window | null {
  if (!original) return openWindow(textDiffWindowUrl(), { width: 1400 });
  const key = createUid();
  try {
    localStorage.setItem(DIFF_ORIGINAL_PREFIX + key, original);
  } catch {
    // 저장하지 못하면(용량 초과 등) 빈 화면으로 연다
    return openWindow(textDiffWindowUrl(), { width: 1400 });
  }
  const opened = openWindow(textDiffWindowUrl(key), { width: 1400 });
  if (!opened) localStorage.removeItem(DIFF_ORIGINAL_PREFIX + key);
  return opened;
}

/** 새 창이 넘겨받은 원본 글을 꺼낸다(한 번만 읽고 지운다) */
export function takeTextDiffOriginal(key: string | null): string {
  if (!key) return '';
  try {
    const value = localStorage.getItem(DIFF_ORIGINAL_PREFIX + key) ?? '';
    localStorage.removeItem(DIFF_ORIGINAL_PREFIX + key);
    return value;
  } catch {
    return '';
  }
}

/**
 * Text Diff(기존 /database/utils/diff 창): 두 글을 붙여 넣고 차이를 본다. 이전 / 다음 차이로 이동.
 * original 을 주면 왼쪽에 채워 연다
 */
export function TextDiffView({ original = '' }: { original?: string }) {
  const editorRef = useRef<DiffEditor | null>(null);
  const move = (target: 'next' | 'previous') => editorRef.current?.goToDiff(target);
  return (
    <div className="flex h-full min-h-[24rem] flex-col gap-2">
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={() => move('previous')}>
          <ChevronUp />
          {t('이전')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => move('next')}>
          <ChevronDown />
          {t('다음')}
        </Button>
        <span className="ml-2 text-xs text-muted-foreground">{t('왼쪽에 원본, 오른쪽에 비교할 글을 붙여 넣으세요.')}</span>
      </div>
      <LazyDiffViewer
        className="min-h-0 flex-1 rounded border"
        original={original}
        modified=""
        label="Text Diff"
        editable
        onMount={(editor) => { editorRef.current = editor; }}
      />
    </div>
  );
}
