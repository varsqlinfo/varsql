import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MenuButton } from '@/common/components/ui/menu';

describe('MenuButton 하위 메뉴', () => {
  it('2레벨에 마우스를 올리면 옆에 3레벨이 열리고, 고르면 메뉴가 닫힌다', () => {
    const onSpec = vi.fn();
    render(
      <MenuButton
        label="도구"
        items={[
          { label: '가져오기', onSelect: vi.fn() },
          { label: '', divider: true },
          { label: '내보내기', children: [{ label: '테이블 명세서', onSelect: onSpec }, { label: 'DDL' }] },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /도구/ }));
    expect(screen.getByRole('separator')).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: '테이블 명세서' })).toBeNull();

    const parent = screen.getByRole('menuitem', { name: '내보내기' });
    fireEvent.mouseEnter(parent.parentElement!);
    expect(screen.getByRole('menu', { name: '내보내기' })).toBeTruthy();

    fireEvent.click(screen.getByRole('menuitem', { name: '테이블 명세서' }));
    expect(onSpec).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu', { name: '도구' })).toBeNull();
  });

  it('키보드: → 로 하위 메뉴를 열고 ← 로 닫는다', () => {
    render(<MenuButton label="도구" items={[{ label: '보기', children: [{ label: '용어집' }] }]} />);
    fireEvent.click(screen.getByRole('button', { name: /도구/ }));
    const parent = screen.getByRole('menuitem', { name: '보기' });
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    expect(screen.getByRole('menu', { name: '보기' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: '용어집' }), { key: 'ArrowLeft' });
    expect(screen.queryByRole('menu', { name: '보기' })).toBeNull();
  });
});
