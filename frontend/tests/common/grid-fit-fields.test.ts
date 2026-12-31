import { describe, expect, it } from 'vitest';
import { fitFieldsToWidth, labelWidth } from '@/common/components/grid/fitFields';

const total = (fields: { width: number }[]) => fields.reduce((sum, field) => sum + field.width, 0);

describe('그리드 컬럼 넓이를 놓일 넓이에 맞추기', () => {
  const fields = [
    { name: 'name', label: '컬럼', width: 140 },
    { name: 'nullable', label: 'Null', width: 50 },
    { name: 'defaultVal', label: '기본값', width: 80 },
    { name: 'comment', label: '설명', width: 160 },
  ];

  it('넓으면 비율대로 늘려 놓일 넓이(줄 번호 · 스크롤 막대 자리 제외)를 꽉 채운다', () => {
    const fitted = fitFieldsToWidth(fields, 800);
    expect(total(fitted)).toBe(800 - 56);
    expect(fitted[3]!.width).toBeGreaterThan(fitted[0]!.width);
    expect(fitted[0]!.width).toBeGreaterThan(fitted[2]!.width);
    // 다른 값은 그대로
    expect(fitted.map((field) => field.name)).toEqual(['name', 'nullable', 'defaultVal', 'comment']);
  });

  it('좁으면 줄이되 머리글이 잘리는 넓이보다 좁게 하지 않는다', () => {
    const fitted = fitFieldsToWidth(fields, 330);
    expect(total(fitted)).toBe(330 - 56);
    fitted.forEach((field) => expect(field.width).toBeGreaterThanOrEqual(labelWidth(field.label)));
  });

  it('머리글만으로도 넘치면 머리글 넓이로 둔다(가로 스크롤)', () => {
    const fitted = fitFieldsToWidth(fields, 120);
    expect(fitted.map((field) => field.width)).toEqual(fields.map((field) => labelWidth(field.label)));
  });

  it('넓이를 모르면(0) 지정한 넓이를 쓰되 머리글보다 좁게 하지 않는다', () => {
    expect(fitFieldsToWidth([{ label: '기본값', width: 10 }, { label: 'A', width: 90 }], 0).map((field) => field.width)).toEqual([labelWidth('기본값'), 90]);
  });
});
