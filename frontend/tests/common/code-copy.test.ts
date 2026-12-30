import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachCodeCopyButtons, codeBlockText } from '@/common/utils/codeCopy';

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => {}));
vi.mock('@/common/utils/clipboard', () => ({ copyText }));

function render(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

describe('코드 블록 복사 버튼', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    copyText.mockClear();
  });

  it('코드 블록마다 버튼을 붙이고 빈 블록과 인라인 코드는 건너뛴다', () => {
    const root = render('<p>글 <code>inline</code></p><pre><code>select 1</code></pre><pre>plain</pre><pre>  </pre>');
    attachCodeCopyButtons(root);
    expect(root.querySelectorAll('.code-copy-btn')).toHaveLength(2);
    expect(root.querySelectorAll('.code-copy-wrap > pre')).toHaveLength(2);
    expect(root.querySelector('p .code-copy-btn')).toBeNull();
  });

  it('버튼을 누르면 그 블록의 코드만 복사한다(버튼 글자는 뺀다)', () => {
    const root = render('<pre><code>select 1</code></pre><pre><code>a &lt; b\nc</code></pre>');
    attachCodeCopyButtons(root);
    root.querySelectorAll<HTMLButtonElement>('.code-copy-btn')[1].click();
    expect(copyText).toHaveBeenCalledTimes(1);
    expect(copyText).toHaveBeenCalledWith('a < b\nc');
    expect(codeBlockText(root.querySelectorAll('pre')[0])).toBe('select 1');
  });

  it('두 번 불러도 버튼이 겹치지 않고, 정리하면 원래 모습으로 돌아간다', () => {
    const html = '<pre><code>select 1</code></pre>';
    const root = render(html);
    const first = attachCodeCopyButtons(root);
    const second = attachCodeCopyButtons(root);
    expect(root.querySelectorAll('.code-copy-btn')).toHaveLength(1);
    second();
    first();
    expect(root.innerHTML).toBe(html);
    root.querySelector('pre')?.click();
    expect(copyText).not.toHaveBeenCalled();
  });
});
