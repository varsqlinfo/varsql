import { describe, expect, it } from 'vitest';
import { listGridHeight } from '@/common/components/grid/gridHeight';

describe('listGridHeight', () => {
  it('toolbar 38 + 제목 28 + 행 26 × 건수 + 테두리 1 + 페이지 줄 35', () => {
    expect(listGridHeight(20)).toBe(622);
    expect(listGridHeight(10)).toBe(362);
  });

  it('toolbar / 페이지 줄이 없으면 그만큼 뺀다', () => {
    expect(listGridHeight(20, { toolbar: false })).toBe(584);
    expect(listGridHeight(20, { footer: false })).toBe(587);
  });

  it('가로 스크롤 막대가 생기는 grid 는 막대 높이를 더한다', () => {
    expect(listGridHeight(20, { scrollX: true })).toBe(634);
  });
});
