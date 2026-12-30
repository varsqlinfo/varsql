import DOMPurify from 'dompurify';
import { escapeHtml, unescapeHtml } from '@/common/utils/html';
import { renderMarkdown } from '@/common/utils/markdown';

/*
 * 게시판 글 / 댓글 내용.
 * 새 글은 HugeRTE 에디터의 HTML 로 저장하고, 이전 글(Toast UI Editor 의 markdown)은 그대로 둔다.
 * 보여 줄 때 HTML 이면 DOMPurify 로 허용 태그만 남기고, markdown 이면 기존 변환을 쓴다.
 * 서버(MarkdownXssUtils, jsoup Safelist)도 저장 / 읽기 때 한 번 더 걸러 낸다.
 */

/** 서버 Safelist 와 맞춘 허용 태그 */
const ALLOWED_TAGS = [
  'a',
  'b',
  'blockquote',
  'br',
  'cite',
  'code',
  'dd',
  'dl',
  'dt',
  'em',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  'q',
  'small',
  'span',
  'strike',
  'del',
  's',
  'strong',
  'sub',
  'sup',
  'u',
  'ul',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col',
];
const ALLOWED_ATTR = ['href', 'title', 'src', 'alt', 'class', 'colspan', 'rowspan', 'width', 'height'];
/** 링크 / 그림 주소: http, https, mailto, 절대 / 상대 경로만 */
const SAFE_URL = /^(?:https?:|mailto:|\/|\.{1,2}\/|#)/i;

/** 블록 태그로 시작하면 에디터가 만든 HTML 로 본다(이전 markdown 글과 구별) */
export function isHtmlContent(value: string | null | undefined): boolean {
  return /^\s*<(?:p|h[1-6]|ul|ol|table|div|blockquote|pre|hr|figure|img|br|strong|em|span|a)\b[^>]*>/i.test(value ?? '');
}

let hooked = false;
function purifier() {
  if (!hooked) {
    hooked = true;
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      for (const name of ['href', 'src']) {
        const url = node.getAttribute(name);
        if (url !== null && !SAFE_URL.test(url.trim())) node.removeAttribute(name);
      }
      // 링크는 새 창으로
      if (node.tagName === 'A' && node.hasAttribute('href')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
  }
  return DOMPurify;
}

/** HTML 을 허용 태그만 남겨 정리한다 */
export function sanitizeBoardHtml(html: string): string {
  return purifier().sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ADD_ATTR: ['target', 'rel'] });
}

/** 화면에 넣을 HTML(HTML 글은 정리, markdown 글은 변환) */
export function renderBoardContent(value: string | null | undefined): string {
  if (!value) return '';
  if (isHtmlContent(value)) return sanitizeBoardHtml(value);
  // 서버가 읽기 응답에서 jsoup 으로 &, <, > 를 entity 로 바꿔 보내므로 되돌린 뒤 markdown 으로 바꾼다
  return renderMarkdown(unescapeHtml(value));
}

/** 코드 블록 HTML(에디터의 코드 넣기와 같은 형식). SQL 편집기의 [게시판에 추가] 가 쓴다 */
export function codeBlockHtml(code: string, language = 'sql'): string {
  return `<pre class="language-${language}"><code>${escapeHtml(code.replace(/\r\n?/g, '\n'))}</code></pre>`;
}

/** 에디터에 넣을 HTML(이전 markdown 글은 HTML 로 바꿔 고친다) */
export function toEditorHtml(value: string | null | undefined): string {
  return renderBoardContent(value);
}

/** 글자도 그림도 없는 빈 내용인지 */
/** 아직 서버에 올라가지 않은 그림(data: / blob: 주소)이 본문에 있는지. 그대로 저장하면 서버가 그 그림을 지운다 */
export function hasPendingImage(html: string | null | undefined): boolean {
  return /<img\b[^>]*\ssrc\s*=\s*["']?(?:data|blob):/i.test(html ?? '');
}

export function isBlankContent(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<(?:img|hr|table)\b/i.test(html)) return false;
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00A0/g, ' ').trim() === '';
}
