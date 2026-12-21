import { describe, expect, it } from 'vitest';
import { escapeHtml } from '@/common/utils/html';
import { renderMarkdown } from '@/common/utils/markdown';

describe('escapeHtml', () => {
  it('HTML 특수 문자를 바꾼다', () => {
    expect(escapeHtml('<a href="x">\'&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('renderMarkdown', () => {
  it('글 안의 HTML / 스크립트는 글자로만 남긴다', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n<img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });

  it('제목, 목록, 굵게, 코드, 인용을 바꾼다', () => {
    const html = renderMarkdown('# 제목\n\n- 하나\n- **둘**\n\n1. 첫째\n\n> 인용\n\n`code` 와 ~~취소~~');
    expect(html).toContain('<h1>제목</h1>');
    expect(html).toContain('<ul><li>하나</li><li><strong>둘</strong></li></ul>');
    expect(html).toContain('<ol><li>첫째</li></ol>');
    expect(html).toContain('<blockquote>인용</blockquote>');
    expect(html).toContain('<code>code</code>');
    expect(html).toContain('<del>취소</del>');
  });

  it('코드 블록 안은 바꾸지 않는다', () => {
    expect(renderMarkdown('```\n**a** <b>\n```')).toBe('<pre><code>**a** &lt;b&gt;</code></pre>');
  });

  it('안전한 주소만 링크로 만든다', () => {
    expect(renderMarkdown('[x](https://a.b/?c=1&d=2)')).toContain('<a href="https://a.b/?c=1&amp;d=2" target="_blank" rel="noopener noreferrer">x</a>');
    const bad = renderMarkdown('[x](javascript:alert(1))');
    expect(bad).not.toContain('<a');
  });

  it('빈 값은 빈 글', () => {
    expect(renderMarkdown(null)).toBe('');
  });
});
