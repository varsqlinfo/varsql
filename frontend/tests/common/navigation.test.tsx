import type { Authority } from '@/common/types/user';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isGroup, matchesItem, SideMenuLayout } from '@/common/components/layout/SideMenuLayout';
import { currentArea, screenLinks, UserMenu } from '@/layouts/UserMenu';
import { MANAGER_MENUS } from '@/pages/manager';

const has = (...mine: Authority[]) => (...roles: Authority[]) => roles.some((role) => mine.includes(role));

describe('상단 사용자 메뉴', () => {
  it('권한별 화면 목록(기존 varsql.user.screen)', () => {
    expect(screenLinks(has('ADMIN')).map((s) => s.area)).toEqual(['user', 'manager', 'admin']);
    expect(screenLinks(has('MANAGER')).map((s) => s.area)).toEqual(['user', 'manager']);
    expect(screenLinks(has('USER')).map((s) => s.area)).toEqual(['user']);
    expect(screenLinks(has('GUEST'))).toEqual([]);
  });

  it('경로로 현재 화면 구하기', () => {
    expect(currentArea('/user')).toBe('user');
    expect(currentArea('/user/preferences/notes')).toBe('preferences');
    expect(currentArea('/manager/stats/sql')).toBe('manager');
    expect(currentArea('/admin')).toBe('admin');
    expect(currentArea('/guest')).toBe('guest');
  });

  const renderMenu = (screens = screenLinks(has('ADMIN')), newTab = true) => {
    const router = createMemoryRouter([{
      path: '*',
      element: <UserMenu fullname="홍길동" uid="hong" screens={screens} area="user" canUsePreferences newTab={newTab} dark={false} onToggleTheme={() => undefined} onLogout={() => undefined} />,
    }]);
    render(<RouterProvider router={router} />);
  };

  it('누르면 화면 / 환경설정 / 로그아웃이 나오고, SQL 작업 화면에서는 새 탭으로 연다', () => {
    renderMenu();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByTestId('login-user'));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.replace('(새 탭에서 열림)', '').trim())).toEqual(['사용자 화면', '매니저', '관리자', '환경설정', '어두운 테마', '로그아웃']);
    // 현재 화면은 같은 탭, 다른 화면은 새 탭
    expect(items[0].getAttribute('aria-current')).toBe('page');
    expect(items[0].getAttribute('target')).toBeNull();
    expect(items[1].getAttribute('target')).toBe('_blank');
    expect(items[3].getAttribute('target')).toBe('_blank');
    // 첫 항목에 초점, ↓ 로 이동, Esc 로 닫기
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1], { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('login-user'));
  });

  it('화면이 하나뿐이면 화면 목록을 보이지 않는다', () => {
    renderMenu(screenLinks(has('USER')), false);
    fireEvent.click(screen.getByTestId('login-user'));
    expect(screen.queryByRole('group', { name: '화면' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: '환경설정' }).getAttribute('target')).toBeNull();
  });
});

describe('왼쪽 메뉴', () => {
  afterEach(() => localStorage.clear());

  it('경로 일치(end)', () => {
    expect(matchesItem({ to: '/manager', label: '', end: true }, '/manager/glossary')).toBe(false);
    expect(matchesItem({ to: '/manager/stats/sql', label: '' }, '/manager/stats/sql')).toBe(true);
  });

  const renderLayout = (path: string, groupsClosedAtStart = false) => {
    const router = createMemoryRouter([{
      path: '/manager',
      element: <SideMenuLayout label="매니저 메뉴" title="매니저" menus={MANAGER_MENUS} groupsClosedAtStart={groupsClosedAtStart} />,
      children: [{ path: '*', element: <p>본문</p> }],
    }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return router;
  };

  it('접어 두고 시작(매니저 / 관리자): 저장된 펼침과 현재 화면의 그룹도 접혀 나오고, 화면을 옮기면 그 그룹이 펼쳐진다', async () => {
    localStorage.setItem('varsql.sidemenu.매니저 메뉴', JSON.stringify({ collapsed: false, groups: { Task: true } }));
    const router = renderLayout('/manager/stats/logs', true);
    const groups = () => screen.getAllByRole('button').filter((item) => item.hasAttribute('aria-expanded') && item.hasAttribute('aria-controls'));
    expect(groups().length).toBeGreaterThan(1);
    expect(groups().every((item) => item.getAttribute('aria-expanded') === 'false')).toBe(true);
    // 눌러서 펼친다
    const log = screen.getByRole('button', { name: /로그/ });
    fireEvent.click(log);
    expect(log.getAttribute('aria-expanded')).toBe('true');
    // 다른 그룹의 화면으로 옮기면 그 그룹이 펼쳐진다
    const taskLink = MANAGER_MENUS.flatMap((menu) => (isGroup(menu) && menu.label === 'Task' ? menu.items : []))[0];
    await act(() => router.navigate(taskLink.to));
    expect(screen.getByRole('button', { name: /Task/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('현재 화면이 속한 그룹만 펼쳐지고, 그룹을 눌러 접고 펼친다', () => {
    renderLayout('/manager/stats/logs');
    const log = screen.getByRole('button', { name: /로그/ });
    const task = screen.getByRole('button', { name: /Task/ });
    expect(log.getAttribute('aria-expanded')).toBe('true');
    expect(task.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('link', { name: 'SQL 로그' }).getAttribute('aria-current')).toBe('page');

    fireEvent.click(task);
    expect(task.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(log);
    expect(log.getAttribute('aria-expanded')).toBe('false');
    // 펼침 상태는 저장된다
    expect(JSON.parse(localStorage.getItem('varsql.sidemenu.매니저 메뉴') ?? '{}').groups).toMatchObject({ Task: true, 로그: false });
  });

  it('메뉴 접기: 아이콘만 남고 이름은 aria-label 로', () => {
    renderLayout('/manager');
    fireEvent.click(screen.getByRole('button', { name: '메뉴 접기' }));
    expect(screen.getByRole('link', { name: '사용자 관리' }).textContent).toBe('');
    // 접힌 상태에서 그룹을 누르면 메뉴가 펼쳐지고 그 그룹이 열린다
    fireEvent.click(screen.getByRole('button', { name: /Scheduler/ }));
    expect(screen.getByRole('button', { name: '메뉴 접기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Scheduler/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('메뉴 정의: 그룹마다 하위 메뉴가 있다', () => {
    for (const menu of MANAGER_MENUS) {
      if (isGroup(menu)) expect(menu.items.length).toBeGreaterThan(0);
    }
  });
});

describe('1024px 미만(반응형)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('왼쪽 메뉴는 숨겨지고 메뉴 버튼으로 서랍을 열고, 메뉴를 고르면 닫힌다', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));
    const router = createMemoryRouter([{
      path: '/manager',
      element: <SideMenuLayout label="매니저 메뉴" title="매니저" menus={MANAGER_MENUS} />,
      children: [{ path: '*', element: <p>본문</p> }],
    }], { initialEntries: ['/manager/glossary'] });
    render(<RouterProvider router={router} />);

    expect(screen.queryByRole('navigation', { name: '매니저 메뉴' })).toBeNull();
    expect(screen.queryByRole('button', { name: '메뉴 접기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '메뉴' }));
    expect(screen.getByRole('dialog', { name: '매니저 메뉴' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: '게시판관리' }));
    expect(screen.queryByRole('dialog', { name: '매니저 메뉴' })).toBeNull();
    expect(router.state.location.pathname).toBe('/manager/boards');
  });
});
