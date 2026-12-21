import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useHorizontalWheel } from '@/common/hooks/useHorizontalWheel';

function Tabs() {
  const ref = useHorizontalWheel<HTMLDivElement>();
  return <div ref={ref} data-testid="tabs" />;
}

describe('useHorizontalWheel', () => {
  it('넘치는 탭 줄은 세로 휠로 좌우 이동하고, 넘치지 않으면 그대로 둔다', () => {
    const { getByTestId } = render(<Tabs />);
    const element = getByTestId('tabs');
    Object.defineProperty(element, 'clientWidth', { configurable: true, value: 100 });
    Object.defineProperty(element, 'scrollWidth', { configurable: true, value: 100 });
    fireEvent.wheel(element, { deltaY: 40 });
    expect(element.scrollLeft).toBe(0);

    Object.defineProperty(element, 'scrollWidth', { configurable: true, value: 300 });
    const moved = fireEvent.wheel(element, { deltaY: 40 });
    expect(element.scrollLeft).toBe(40);
    expect(moved).toBe(false);
  });
});
