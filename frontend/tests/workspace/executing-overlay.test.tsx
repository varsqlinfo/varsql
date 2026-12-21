import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExecutingOverlay } from '@/pages/database/workspace/components/ExecutingOverlay';

describe('ExecutingOverlay', () => {
  it('실행 중 표시와 취소 버튼(한 번만 누를 수 있다)', () => {
    const onCancel = vi.fn();
    render(<ExecutingOverlay onCancel={onCancel} />);
    expect(screen.getByRole('status').textContent).toContain('SQL 실행 중');
    fireEvent.click(screen.getByRole('button', { name: /취소/ }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect((screen.getByRole('button', { name: /취소 중/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
