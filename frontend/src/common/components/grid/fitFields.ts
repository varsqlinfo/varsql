import { useRef } from 'react';

/** 줄 번호 칸(40px)과 세로 스크롤 막대 자리 */
const RESERVED_WIDTH = 56;
/** 머리글 칸의 좌우 여백 */
const LABEL_PADDING = 12;

/** 머리글 글자가 잘리지 않는 최소 넓이(대략 : 한글 등은 13px, 영문 · 숫자는 7.5px) */
export function labelWidth(label: string): number {
  let width = 0;
  for (const char of label) width += char.charCodeAt(0) > 0xff ? 13 : 7.5;
  return Math.ceil(width) + LABEL_PADDING;
}

/**
 * 컬럼 넓이를 그리드가 놓일 넓이(width)에 맞게 다시 나눈다.
 * 지정한 width 의 비율대로 나누되 머리글이 잘리지 않는 넓이보다 좁게 하지 않는다(그래서 좁으면 가로 스크롤이 생긴다).
 */
export function fitFieldsToWidth<T extends { label: string; width: number }>(fields: readonly T[], width: number): T[] {
  const minimums = fields.map((field) => labelWidth(field.label));
  const available = Math.floor(width) - RESERVED_WIDTH;
  const widths = fields.map((field, index) => Math.max(field.width, minimums[index]!));
  if (available > 0) {
    // 비율대로 나눈 값이 최소 넓이보다 작은 컬럼은 최소 넓이로 두고, 남은 넓이를 나머지 컬럼이 비율대로 나눈다
    const fixed = new Set<number>();
    for (;;) {
      const rest = available - [...fixed].reduce((sum, index) => sum + minimums[index]!, 0);
      const weight = fields.reduce((sum, field, index) => (fixed.has(index) ? sum : sum + field.width), 0);
      const narrow = fields.findIndex((field, index) => !fixed.has(index) && (weight <= 0 || (field.width * rest) / weight < minimums[index]!));
      if (narrow >= 0) {
        fixed.add(narrow);
        continue;
      }
      fields.forEach((field, index) => {
        widths[index] = fixed.has(index) ? minimums[index]! : Math.floor((field.width * rest) / weight);
      });
      break;
    }
    // 내림으로 남은 넓이는 마지막 컬럼에 준다
    const remain = available - widths.reduce((sum, value) => sum + value, 0);
    if (remain > 0 && widths.length > 0) widths[widths.length - 1]! += remain;
  }
  return fields.map((field, index) => ({ ...field, width: widths[index]! }));
}

/**
 * 처음 그릴 때의 넓이(width)에 맞춘 컬럼. 처음 한 번만 정하고, 그 뒤에는 넓이가 바뀌어도 그대로 둔다
 * (사용자가 컬럼 넓이를 바꾼 것을 지우지 않는다). width 가 0 이면(아직 보이지 않음) 보일 때 정한다.
 */
export function useInitialFitFields<T extends { label: string; width: number }>(fields: T[], width: number): T[] {
  const fitted = useRef<T[] | null>(null);
  if (!fitted.current && width > 0) fitted.current = fitFieldsToWidth(fields, width);
  return fitted.current ?? fields;
}
