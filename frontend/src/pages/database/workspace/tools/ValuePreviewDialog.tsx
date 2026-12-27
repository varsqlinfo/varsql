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
export type PreviewMode = 'text' | 'json' | 'xml' | 'html';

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
  return column.lob === true || formatJson(value) !== null || looksLikeHtml(value) || formatXml(value) !== null;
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

/** XML 조각 : 선언 / 처리 명령, 주석, CDATA, DOCTYPE, 닫는 태그, 여는(또는 빈) 태그, 글 */
const XML_TOKEN = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/[^\s>]+\s*>|<[A-Za-z_][^\s/>]*(?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>|[^<]+/g;

/**
 * XML 이면 들여쓴 글, 아니면 null. 태그의 짝이 맞고 뿌리 요소가 하나일 때만 XML 로 본다.
 * 요소 안에 글만 있으면 한 줄로 두고, 그 밖에는 조각마다 줄을 바꿔 2칸씩 들여쓴다(주석 / CDATA 의 내용은 그대로 둔다).
 */
export function formatXml(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('<')) return null;
  const tokens = trimmed.match(XML_TOKEN) ?? [];
  // 조각으로 나누지 못한 글자가 있으면(따옴표 없는 속성, 닫히지 않은 < 등) XML 이 아니다
  if (tokens.join('').length !== trimmed.length) return null;

  const lines: string[] = [];
  const stack: string[] = [];
  let roots = 0;
  const push = (line: string) => lines.push(`${'  '.repeat(stack.length)}${line}`);

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith('<')) {
      const value = token.trim();
      if (value === '') continue;
      // 뿌리 요소 밖의 글은 XML 이 아니다
      if (stack.length === 0) return null;
      push(value);
    } else if (token.startsWith('<?') || token.startsWith('<!')) {
      if (token.startsWith('<![CDATA[') && stack.length === 0) return null;
      push(token);
    } else if (token.startsWith('</')) {
      const name = token.slice(2, -1).trim();
      if (stack.pop() !== name) return null;
      push(token);
    } else {
      const name = /^<([^\s/>]+)/.exec(token)?.[1] ?? '';
      if (stack.length === 0) roots += 1;
      if (token.endsWith('/>')) {
        push(token);
        continue;
      }
      // <a>글</a>, <a></a> 는 한 줄로 둔다
      const next = tokens[index + 1] ?? '';
      const after = tokens[index + 2] ?? '';
      const closes = (value: string) => value.startsWith('</') && value.slice(2, -1).trim() === name;
      if (closes(next)) {
        push(`${token}${next}`);
        index += 1;
      } else if (!next.startsWith('<') && closes(after)) {
        push(`${token}${next.trim()}${after}`);
        index += 2;
      } else {
        push(token);
        stack.push(name);
      }
    }
  }
  return stack.length === 0 && roots === 1 ? lines.join('\n') : null;
}

/** 뿌리 태그가 HTML 태그인지(이러면 XML 로 짝이 맞아도 HTML 화면으로 본다) */
const HTML_ROOT = /^(?:<!doctype\s+html|<(?:html|head|body|div|p|span|table|thead|tbody|tr|td|th|ul|ol|li|dl|h[1-6]|a|img|br|hr|section|article|header|footer|nav|main|aside|form|pre|blockquote|b|i|u|strong|em|small|font|center|style|label|input|button|select|textarea|figure|code)[\s>/])/i;

/** 값에 맞는 보기 형식들(원문은 항상 있다)과 처음 보여 줄 형식 */
export function previewModes(text: string): PreviewMode[] {
  const modes: PreviewMode[] = [];
  if (formatJson(text) !== null) modes.push('json');
  // HTML 태그로 시작하면 HTML, 그 밖에 태그의 짝이 맞으면 XML. 짝이 맞지 않아도 HTML 처럼 생겼으면 HTML 로 그려 본다
  else if (HTML_ROOT.test(text.trim()) && looksLikeHtml(text)) modes.push('html');
  else if (formatXml(text) !== null) modes.push('xml');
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

const MODE_LABEL: Record<PreviewMode, () => string> = { text: () => t('원문'), json: () => 'JSON', xml: () => 'XML', html: () => 'HTML' };

interface ValuePreviewDialogProps {
  /** 컬럼 이름 */
  name: string;
  value: string;
  onClose: () => void;
}

/**
 * 긴 글(CLOB 등) 값 미리보기 팝업.
 * JSON / XML 이면 들여쓴 모양으로, HTML 이면 화면으로 그려 보여 주고, 원문은 언제나 볼 수 있다.
 */
export function ValuePreviewDialog({ name, value, onClose }: ValuePreviewDialogProps) {
  const modes = useMemo(() => previewModes(value), [value]);
  const [mode, setMode] = useState<PreviewMode>(modes[0] ?? 'text');
  const json = useMemo(() => formatJson(value), [value]);
  const xml = useMemo(() => (modes.includes('xml') ? formatXml(value) : null), [modes, value]);
  const shown = mode === 'json' ? (json ?? value) : mode === 'xml' ? (xml ?? value) : value;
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
          : <LazyCodeViewer className="h-full rounded-md border" value={shown} language={xml !== null || looksLikeHtml(value) ? 'xml' : undefined} label={t('{0} 미리보기', name)} wordWrap />}
      </div>
    </Dialog>
  );
}
