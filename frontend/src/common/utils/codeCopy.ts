import { toast } from 'sonner';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';

/*
 * HTML 로 그린 내용(게시판 글 / 댓글 등)의 코드 블록(<pre>)에 [복사] 버튼을 붙인다.
 * 버튼은 코드 블록에 마우스를 올렸을 때만 보인다(스타일: index.css 의 .code-copy-*).
 * 내용을 다시 그릴 때마다 부르고, 돌려받은 함수로 정리한다.
 */

const WRAP_CLASS = 'code-copy-wrap';
const BUTTON_CLASS = 'code-copy-btn';

/** 코드 블록의 글자(버튼 글자는 뺀다) */
export function codeBlockText(pre: Element): string {
  return (pre.querySelector('code') ?? pre).textContent ?? '';
}

/** root 안의 코드 블록마다 복사 버튼을 붙인다. 돌려주는 함수는 버튼과 감싼 요소를 치운다 */
export function attachCodeCopyButtons(root: HTMLElement): () => void {
  const wraps: HTMLElement[] = [];
  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains(WRAP_CLASS) || !codeBlockText(pre).trim()) return;
    const wrap = document.createElement('div');
    wrap.className = WRAP_CLASS;
    pre.replaceWith(wrap);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = BUTTON_CLASS;
    button.textContent = t('복사');
    button.setAttribute('aria-label', t('코드 복사'));
    wrap.append(pre, button);
    wraps.push(wrap);
  });

  const onClick = (event: MouseEvent) => {
    const button = (event.target as Element | null)?.closest?.(`.${BUTTON_CLASS}`);
    const pre = button?.parentElement?.querySelector('pre');
    if (!button || !pre || !root.contains(button)) return;
    event.preventDefault();
    copyText(codeBlockText(pre))
      .then(() => toast.success(t('복사했습니다.')))
      .catch(() => toast.error(t('복사하지 못했습니다.')));
  };
  root.addEventListener('click', onClick);

  return () => {
    root.removeEventListener('click', onClick);
    wraps.forEach((wrap) => {
      const pre = wrap.querySelector('pre');
      if (wrap.isConnected && pre) wrap.replaceWith(pre);
    });
  };
}
