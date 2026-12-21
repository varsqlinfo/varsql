import { describe, expect, it } from 'vitest';
import { unescapeHtml } from '@/common/utils/html';

describe('unescapeHtml', () => {
  it('알려진 엔티티를 문자로 되돌린다', () => {
    expect(unescapeHtml('Table &quot;DUAL_X&quot; not found &lt;a&gt; &amp; &#39;x&#39;')).toBe('Table "DUAL_X" not found <a> & \'x\'');
  });

  it('모르는 엔티티는 그대로 둔다', () => {
    expect(unescapeHtml('&nbsp;&copy;')).toBe('&nbsp;&copy;');
  });
});
