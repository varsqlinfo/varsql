import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RowDetailDialog } from '@/pages/database/workspace/tools/RowDetailDialog';

describe('RowDetailDialog(상세 보기)', () => {
  it('누른 행부터 컬럼 / 값을 보여 주고 이전 / 다음으로 옮긴다', () => {
    const rows = [{ ID: 1, NAME: 'a' }, { ID: 2, NAME: null }];
    render(<RowDetailDialog columns={[{ no: 1, key: 'ID', label: 'ID' }, { no: 2, key: 'NAME', label: 'NAME' }]} rows={rows} index={0} onClose={vi.fn()} />);
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('a')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다음 행' }));
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByText('(null)')).toBeTruthy();
    expect((screen.getByRole('button', { name: '다음 행' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
