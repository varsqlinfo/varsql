import type { DiffOnMount } from '@monaco-editor/react';
import { ChevronDown, ChevronUp, Database } from 'lucide-react';
import { useRef } from 'react';
import { LazyDiffViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';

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

/**
 * 도구 > Text Diff(기존 /database/utils/diff 창): 두 글을 붙여 넣고 차이를 본다. 이전 / 다음 차이로 이동.
 * original 을 주면 왼쪽에 채워 연다(편집기 메뉴의 Diff)
 */
export function TextDiffDialog({ open, onClose, original = '' }: { open: boolean; onClose: () => void; original?: string }) {
  const editorRef = useRef<DiffEditor | null>(null);
  const move = (target: 'next' | 'previous') => editorRef.current?.goToDiff(target);
  return (
    <Dialog open={open} title="Text Diff" onClose={onClose} className="h-[85vh] max-w-6xl">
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
    </Dialog>
  );
}
