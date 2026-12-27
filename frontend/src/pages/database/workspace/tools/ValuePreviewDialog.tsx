import DOMPurify from 'dompurify';
import { Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';

/** 보기 형식 */
export type PreviewMode = 'text' | 'json' | 'html';

/** 긴 글을 담는 타입(CLOB, TEXT, JSON, XML 등). H2 는 CLOB 을 CHARACTER LARGE OBJECT 로 알려 준다 */
const TEXT_LOB = /CLOB|TEXT|JSON|XML|CHARACTER LARGE OBJECT|LONG\s*N?VARCHAR|^LONG$|^STRING$/i;

/** 이진 타입(값 대신 자리 표시만 온다). Firebird 의 BLOB SUB_TYPE TEXT 는 글이다 */
const BINARY = /BLOB|BINARY|BYTEA|IMAGE|RAW|BYTE/i;

/**
 * 미리보기 버튼을 보여 줄 값인지.
 * 긴 글 타입이면 내용이 있을 때 항상 보여 준다. 드라이버가 긴 글을 VARCHAR 로 알려 주는 DB(MariaDB 의 TEXT / JSON, SQL Server 의 varchar(max) 등)가 있어
 * 그 밖의 문자열은 내용이 JSON / HTML 일 때 보여 준다.
 */
export function canPreview(column: { dbType?: string; lob?: boolean }, value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') return false;
  const dbType = column.dbType ?? '';
  if (TEXT_LOB.test(dbType)) return true;
  if (BINARY.test(dbType)) return false;
  return column.lob === true || formatJson(value) !== null || looksLikeHtml(value);
}

/** JSON 객체 / 배열이면 보기 좋게 들여쓴 글, 아니면 null */
export function formatJson(text: string): string | null {
  const trimmed = text.trim();
  if (!/^[[{]/.test(trimmed)) return null;
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return null;
  }
}

/** HTML 로 볼 만한 글인지(태그로 시작하고 닫는 태그나 문서 선언이 있다) */
export function looksLikeHtml(text: string): boolean {
  const trimmed = text.trim();
  return /^<(?:!doctype\s+html|[a-z][\w-]*[\s>/])/i.test(trimmed) && /<\/[a-z][\w-]*\s*>|^<!doctype\s+html/i.test(trimmed);
}

/** 값에 맞는 보기 형식들(원문은 항상 있다)과 처음 보여 줄 형식 */
export function previewModes(text: string): PreviewMode[] {
  const modes: PreviewMode[] = [];
  if (formatJson(text) !== null) modes.push('json');
  else if (looksLikeHtml(text)) modes.push('html');
  modes.push('text');
  return modes;
}

/**
 * HTML 미리보기 문서. DOMPurify 로 스크립트 등을 걸러 낸 뒤, 바깥 자원(이미지, 글꼴, 스타일 파일)을 불러오지 못하게 CSP 를 넣는다.
 * 스크립트가 꺼진 iframe(sandbox) 안에서만 보여 준다.
 */
export function htmlPreviewDocument(html: string): string {
  const safe = DOMPurify.sanitize(html, { FORBID_TAGS: ['base', 'form', 'meta', 'link'] });
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>body{font:13px/1.5 system-ui,sans-serif;margin:12px;color:#111;background:#fff}</style></head><body>${safe}</body></html>`;
}

const MODE_LABEL: Record<PreviewMode, () => string> = { text: () => t('원문'), json: () => 'JSON', html: () => 'HTML' };

interface ValuePreviewDialogProps {
  /** 컬럼 이름 */
  name: string;
  value: string;
  onClose: () => void;
}

/**
 * 긴 글(CLOB 등) 값 미리보기 팝업.
 * JSON 이면 들여쓴 모양으로, HTML 이면 화면으로 그려 보여 주고, 원문은 언제나 볼 수 있다.
 */
export function ValuePreviewDialog({ name, value, onClose }: ValuePreviewDialogProps) {
  const modes = useMemo(() => previewModes(value), [value]);
  const [mode, setMode] = useState<PreviewMode>(modes[0] ?? 'text');
  const json = useMemo(() => formatJson(value), [value]);
  const shown = mode === 'json' ? (json ?? value) : value;
  const bodyHeight = Math.max(280, Math.round((typeof window === 'undefined' ? 800 : window.innerHeight) * 0.6));

  const copy = () => {
    copyText(shown).then(() => toast.success(t('복사했습니다.')), () => toast.error(t('복사하지 못했습니다.')));
  };

  return (
    <Dialog
      open
      title={t('{0} 미리보기', name)}
      onClose={onClose}
      className="max-w-4xl"
      headerActions={(
        <div className="flex items-center gap-1">
          {modes.length > 1 && (
            <div role="group" aria-label={t('보기 형식')} className="flex items-center gap-0.5">
              {modes.map((item) => (
                <Button key={item} size="sm" variant={mode === item ? 'default' : 'ghost'} aria-pressed={mode === item} onClick={() => setMode(item)}>
                  {MODE_LABEL[item]()}
                </Button>
              ))}
            </div>
          )}
          <Button size="icon" variant="ghost" aria-label={t('복사')} title={t('복사')} onClick={copy}>
            <Copy />
          </Button>
        </div>
      )}
      footer={<Button size="sm" onClick={onClose}>{t('닫기')}</Button>}
    >
      <div style={{ height: bodyHeight }} data-testid="value-preview" data-mode={mode}>
        {mode === 'html'
          ? <iframe title={t('{0} 미리보기', name)} sandbox="" srcDoc={htmlPreviewDocument(value)} className="h-full w-full rounded-md border bg-white" />
          : <LazyCodeViewer className="h-full rounded-md border" value={shown} language={looksLikeHtml(value) ? 'xml' : undefined} label={t('{0} 미리보기', name)} wordWrap />}
      </div>
    </Dialog>
  );
}
