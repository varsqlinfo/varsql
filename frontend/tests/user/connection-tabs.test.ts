import { describe, expect, it } from 'vitest';
import { moveTabParams, reorder } from '@/pages/user/main/apis';

const TABS = [{ conuid: 'a' }, { conuid: 'b' }, { conuid: 'c' }];

describe('DB 탭 옮기기', () => {
  it('끌어 놓은 탭 자리로 옮긴다', () => {
    expect(reorder(TABS, 'c', 'a').map((tab) => tab.conuid)).toEqual(['c', 'a', 'b']);
    expect(reorder(TABS, 'a', 'c').map((tab) => tab.conuid)).toEqual(['b', 'c', 'a']);
    expect(reorder(TABS, 'a', 'a')).toBe(TABS);
  });

  it('서버(moveTab)에 앞 탭과, 맨 앞이면 원래 첫 탭을 보낸다', () => {
    expect(moveTabParams(['c', 'a', 'b'], 'c')).toEqual({ prevConuid: '', firstConuid: 'a' });
    expect(moveTabParams(['b', 'c', 'a'], 'a')).toEqual({ prevConuid: 'c', firstConuid: 'b' });
  });
});
