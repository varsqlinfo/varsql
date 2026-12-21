import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyView, ErrorView, LoadingView } from '@/common/components/StatusView';

describe('가운데 상태 표시', () => {
  it('로딩: 영역 가운데 스피너와 문구, 설명', () => {
    render(<LoadingView label="데이터베이스 불러오는 중…" detail="testdb" />);
    const status = screen.getByRole('status');
    expect(status.className).toContain('items-center');
    expect(status.className).toContain('justify-center');
    expect(status.textContent).toContain('데이터베이스 불러오는 중…');
    expect(status.textContent).toContain('testdb');
  });

  it('오류: 메시지와 다시 시도', () => {
    const retry = vi.fn();
    render(<ErrorView message="connection fail" onRetry={retry} />);
    expect(screen.getByRole('alert').textContent).toContain('connection fail');
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('빈 상태: 제목과 설명', () => {
    render(<EmptyView title="열린 데이터베이스가 없습니다." description="상단에서 고르세요." />);
    expect(screen.getByText('열린 데이터베이스가 없습니다.')).toBeTruthy();
  });
});
