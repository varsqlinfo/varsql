import DOMPurify from 'dompurify';
import { describe, expect, it } from 'vitest';
import { codeBlockHtml, hasPendingImage, isBlankContent, isHtmlContent, renderBoardContent, sanitizeBoardHtml, toEditorHtml } from '@/common/board/content';
import { boardImageUrl, IMAGE_MAX_BYTES, imageUploadError } from '@/common/components/editor/imageUpload';

// happy-dom 21 은 Node.prototype.nodeName getter 가 요소 이름을 돌려주지 않아 DOMPurify 가 모든 요소를 지운다.
// 이 환경에서는 HTML 정리 검사를 건너뛰고, 브라우저(Chrome)에서 같은 검사를 따로 돌린다(docs/08 참고)
const purifyWorks = DOMPurify.sanitize('<p>a</p>') === '<p>a</p>';

describe('게시판 내용(HugeRTE HTML / 이전 markdown)', () => {
  it('SQL 을 코드 블록 HTML 로 바꾼다(게시판에 추가)', () => {
    const html = codeBlockHtml('select *\r\nfrom t where a < 1 and b = \'x\'');
    expect(html).toBe('<pre class="language-sql"><code>select *\nfrom t where a &lt; 1 and b = &#39;x&#39;</code></pre>');
    expect(isHtmlContent(html)).toBe(true);
    expect(isBlankContent(html)).toBe(false);
  });

  it('에디터 HTML 과 이전 markdown 글을 구별한다', () => {
    expect(isHtmlContent('<p>안녕</p>')).toBe(true);
    expect(isHtmlContent('  <h2>제목</h2><ul><li>a</li></ul>')).toBe(true);
    expect(isHtmlContent('# 제목\n- 목록')).toBe(false);
    expect(isHtmlContent('a < b 그리고 <p> 는 글자')).toBe(false);
    expect(isHtmlContent(null)).toBe(false);
  });

  it.skipIf(!purifyWorks)('HTML 은 허용 태그만 남기고 위험한 주소와 스크립트를 지운다', () => {
    const html = sanitizeBoardHtml('<p onclick="x()">본문<script>alert(1)</script><a href="javascript:alert(1)">나쁜</a> <a href="https://varsql.com">좋은</a></p><img src="data:image/png;base64,AAA"><iframe src="https://x"></iframe><table><tr><td colspan="2">셀</td></tr></table>');
    expect(html).not.toContain('script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('data:');
    expect(html).not.toContain('iframe');
    expect(html).toContain('<a href="https://varsql.com" target="_blank" rel="noopener noreferrer">좋은</a>');
    expect(html).toContain('<td colspan="2">셀</td>');
  });

  it.skipIf(!purifyWorks)('style 속성은 지우고 서식 태그(u, strike, pre)는 남긴다', () => {
    const html = renderBoardContent('<p style="color:red"><u>밑줄</u> <strike>취소</strike></p><pre class="language-sql"><code>select 1</code></pre>');
    expect(html).toBe('<p><u>밑줄</u> <strike>취소</strike></p><pre class="language-sql"><code>select 1</code></pre>');
  });

  it('이전 markdown 글은 변환하고, 서버가 entity 로 바꾼 글자는 되돌린다', () => {
    const html = renderBoardContent('# 공지\n\na &gt; b **굵게**');
    expect(html).toContain('<h1>공지</h1>');
    expect(html).toContain('a &gt; b <strong>굵게</strong>');
    // markdown 안의 태그는 글자로만 보인다
    expect(renderBoardContent('&lt;script&gt;x&lt;/script&gt;')).toContain('&lt;script&gt;');
    // 고칠 때는 HTML 로 바꿔 에디터에 넣는다
    expect(toEditorHtml('- 하나\n- 둘')).toBe('<ul><li>하나</li><li>둘</li></ul>');
  });

  it('빈 에디터 내용을 알아본다', () => {
    expect(isBlankContent('')).toBe(true);
    expect(isBlankContent('<p>&nbsp;</p><p><br></p>')).toBe(true);
    expect(isBlankContent('<p>댓글</p>')).toBe(false);
    expect(isBlankContent('<p><img src="https://x/a.png"></p>')).toBe(false);
  });

  it('붙여넣은 그림 : 올릴 수 있는 형식 / 크기, 본문에 넣는 주소, 아직 올라가지 않은 그림', () => {
    expect(imageUploadError({ type: 'image/png', size: 1000 })).toBeNull();
    expect(imageUploadError({ type: 'image/svg+xml', size: 1000 })).not.toBeNull();
    expect(imageUploadError({ type: 'text/html', size: 1000 })).not.toBeNull();
    expect(imageUploadError({ type: 'image/jpeg', size: IMAGE_MAX_BYTES + 1 })).not.toBeNull();
    expect(boardImageUrl('202612abcd')).toMatch(/\/api\/files\/images\/202612abcd$/);

    expect(hasPendingImage('<p><img src="data:image/png;base64,AAA"></p>')).toBe(true);
    expect(hasPendingImage('<p><img alt="a" src="blob:http://127.0.0.1/x"></p>')).toBe(true);
    expect(hasPendingImage('<p><img src="/varsql/api/files/images/202612abcd"> data: 글자</p>')).toBe(false);
    expect(hasPendingImage(null)).toBe(false);
  });

  it.skipIf(!purifyWorks)('서버에 올린 본문 그림 주소는 보여 줄 때 남긴다', () => {
    expect(sanitizeBoardHtml('<p><img src="/varsql/api/files/images/202612abcd" alt="a"></p>')).toContain('src="/varsql/api/files/images/202612abcd"');
  });
});
