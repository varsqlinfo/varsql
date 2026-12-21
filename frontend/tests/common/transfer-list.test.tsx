import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TransferList } from '@/common/components/TransferList';

const SOURCE = [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }, { id: 'C', label: 'C' }];

describe('TransferList(그리드 두 개)', () => {
  // happy-dom 에는 canvas 가 없어 그리드 글자 폭 재기를 흉내 낸다
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ font: '', measureText: (text: string) => ({ width: text.length * 7 }) }) as never);
  });

  it('대상에 있는 항목은 왼쪽에서 빼고, 전체 추가 / 전체 삭제는 보이는 항목 id 를 넘긴다', () => {
    const onAdd = vi.fn();
    const onRemove = vi.fn();
    render(<TransferList sourceLabel="테이블" targetLabel="대상" source={SOURCE} target={[{ id: 'B', label: 'B' }]} onAdd={onAdd} onRemove={onRemove} onReorder={vi.fn()} />);
    expect(screen.getByRole('region', { name: '테이블' }).textContent).toContain('2개');
    expect(screen.getByRole('region', { name: '대상' }).textContent).toContain('1개');
    fireEvent.click(screen.getByRole('button', { name: /전체 추가/ }));
    expect(onAdd).toHaveBeenCalledWith(['A', 'C']);
    fireEvent.click(screen.getByRole('button', { name: /전체 삭제/ }));
    expect(onRemove).toHaveBeenCalledWith(['B']);
  });

  it('disabled 면 옮기지 않는다', () => {
    const onAdd = vi.fn();
    render(<TransferList sourceLabel="테이블" targetLabel="대상" source={SOURCE} target={[]} onAdd={onAdd} onRemove={vi.fn()} disabled />);
    expect((screen.getByRole('button', { name: /전체 추가/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
