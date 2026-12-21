import { screen } from '@testing-library/react';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 라벨로 입력 찾기. 필수 표시(" *")가 붙은 라벨도 정확히 일치하는 것만 찾는다 */
export function fieldByLabel(label: string): HTMLElement {
  return screen.getByLabelText(new RegExp(`^${escapeRegExp(label)}( \\*)?$`));
}
