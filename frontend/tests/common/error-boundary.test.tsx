import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/common/components/ErrorBoundary';

let broken = true;
function Tab({ name }: { name: string }) {
  if (name === 'B' && broken) throw new Error('B 탭 오류');
  return <p>{`${name} 탭 화면`}</p>;
}

describe('오류 경계(DB 탭 단위)', () => {
  beforeEach(() => {
    broken = true;
    // React 가 잡은 오류를 콘솔에 남긴다
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('한 탭에서 오류가 나도 다른 탭은 그대로 보이고, 다시 시도하면 그 탭만 다시 그린다', async () => {
    const onRetry = vi.fn();
    render(
      <>
        <ErrorBoundary title="A 를 표시하지 못했습니다."><Tab name="A" /></ErrorBoundary>
        <ErrorBoundary title="B 를 표시하지 못했습니다." onRetry={onRetry}><Tab name="B" /></ErrorBoundary>
        <ErrorBoundary title="C 를 표시하지 못했습니다."><Tab name="C" /></ErrorBoundary>
      </>,
    );
    expect(screen.getByText('A 탭 화면')).toBeTruthy();
    expect(screen.getByText('C 탭 화면')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('B 를 표시하지 못했습니다.');
    expect(screen.getByRole('alert').textContent).toContain('B 탭 오류');

    broken = false;
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(onRetry).toHaveBeenCalled();
    expect(screen.getByText('B 탭 화면')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
