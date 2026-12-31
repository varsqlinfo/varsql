import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchConnections: vi.fn(),
  fetchConnectionTabs: vi.fn(),
  saveConnectionTab: vi.fn(),
}));
const mounts = vi.hoisted(() => ({ count: {} as Record<string, number> }));

vi.mock('@/pages/user/main/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true), choiceDialog: vi.fn(async () => 'confirm') }));
// 작업 화면은 몇 번 새로 만들어졌는지만 센다
vi.mock('@/pages/database/workspace', async () => {
  const { useEffect } = await import('react');
  return {
    default: function Workspace({ conuid }: { conuid: string }) {
      useEffect(() => {
        mounts.count[conuid] = (mounts.count[conuid] ?? 0) + 1;
      }, [conuid]);
      return <div data-testid={`ws-${conuid}`}>{conuid}</div>;
    },
  };
});

const { default: UserMainPage, isRefreshKey } = await import('@/pages/user/main');
const { HEADER_SLOT_ID } = await import('@/layouts/MainLayout');

describe('사용자 메인 DB 탭', () => {
  beforeEach(() => {
    mounts.count = {};
    // DB 선택은 상단 바 자리(MainLayout)에 그린다
    if (!document.getElementById(HEADER_SLOT_ID)) document.body.insertAdjacentHTML('beforeend', `<div id="${HEADER_SLOT_ID}"></div>`);
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchConnections.mockResolvedValue([{ conuid: 'a', name: 'A', type: 'H2' }, { conuid: 'b', name: 'B', type: 'H2' }, { conuid: 'c', name: 'C', type: 'H2' }]);
    // 저장해 둔 탭: b, a 순서, 마지막에 보던 탭 a. 목록에 없는 x 는 빼고 연다
    api.fetchConnectionTabs.mockResolvedValue([{ conuid: 'b', name: 'B' }, { conuid: 'x', name: 'X' }, { conuid: 'a', name: 'A', viewYn: true }]);
    api.saveConnectionTab.mockResolvedValue(undefined);
  });

  it('새로 고쳐도 저장해 둔 탭을 순서대로 열고, 열기 / 닫기를 저장한다', async () => {
    render(<UserMainPage />);
    await waitFor(() => expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['B', 'A']));
    expect(screen.getByRole('tab', { name: 'A' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.change(screen.getByTestId('connection-select'), { target: { value: 'c' } });
    expect(api.saveConnectionTab).toHaveBeenLastCalledWith('c', 'add', { prevConuid: 'a' });

    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(api.saveConnectionTab).toHaveBeenLastCalledWith('b', 'view', undefined);

    fireEvent.click(screen.getByRole('button', { name: 'A 닫기' }));
    expect(api.saveConnectionTab).toHaveBeenCalledWith('a', 'del', undefined);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['B', 'C']);
  });

  it('브라우저 기본 마우스 메뉴를 띄우지 않는다(글자 입력 칸은 둔다). 화면을 떠나면 다시 뜬다', async () => {
    const { unmount } = render(<UserMainPage />);
    await waitFor(() => expect(screen.getByTestId('ws-a')).toBeTruthy());
    document.body.insertAdjacentHTML('beforeend', '<input id="ctx-input" type="text" /><div class="monaco-editor"><textarea id="ctx-monaco"></textarea></div>');
    const prevented = (el: Element) => !fireEvent.contextMenu(el);

    expect(prevented(screen.getByTestId('ws-a'))).toBe(true);
    expect(prevented(document.getElementById('ctx-monaco')!)).toBe(true);
    expect(prevented(document.getElementById('ctx-input')!)).toBe(false);

    unmount();
    expect(prevented(document.body)).toBe(false);
    document.getElementById('ctx-input')?.remove();
    document.querySelector('.monaco-editor')?.remove();
  });

  it('처음에는 보고 있던 탭만 불러오고, 다른 탭은 처음 누를 때 불러온다(다시 눌러도 새로 만들지 않는다)', async () => {
    render(<UserMainPage />);
    await waitFor(() => expect(screen.getByTestId('ws-a')).toBeTruthy());
    expect(screen.queryByTestId('ws-b')).toBeNull();
    // 올린 횟수는 effect 에서 세므로 화면에 보인 직후에는 아직 안 올랐을 수 있다
    await waitFor(() => expect(mounts.count).toEqual({ a: 1 }));

    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    await waitFor(() => expect(screen.getByTestId('ws-b')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: 'A' }));
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(mounts.count).toEqual({ a: 1, b: 1 });

    // 닫았다 다시 열면 새로 불러온다
    fireEvent.click(screen.getByRole('button', { name: 'B 닫기' }));
    expect(screen.queryByTestId('ws-b')).toBeNull();
    fireEvent.change(screen.getByTestId('connection-select'), { target: { value: 'b' } });
    await waitFor(() => expect(mounts.count).toEqual({ a: 1, b: 2 }));
  });

  it('새로 고침은 그 DB 작업 화면만 다시 만든다', async () => {
    render(<UserMainPage />);
    await waitFor(() => expect(mounts.count).toEqual({ a: 1 }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'A 새로 고침' }));
    });
    await waitFor(() => expect(mounts.count).toEqual({ a: 2 }));
  });

  it('목록을 읽는 동안 가운데 로딩, 열린 탭이 없으면 안내', async () => {
    api.fetchConnectionTabs.mockResolvedValue([]);
    render(<UserMainPage />);
    expect(screen.getByRole('status').textContent).toContain('데이터베이스 목록 불러오는 중');
    expect(await screen.findByText('열린 데이터베이스가 없습니다.')).toBeTruthy();
  });

  it('F5 / Ctrl+R 은 페이지 전체가 아니라 보고 있는 DB 만 다시 부른다', async () => {
    render(<UserMainPage />);
    await waitFor(() => expect(mounts.count).toEqual({ a: 1 }));
    const event = new KeyboardEvent('keydown', { key: 'F5', bubbles: true, cancelable: true });
    await act(async () => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    await waitFor(() => expect(mounts.count).toEqual({ a: 2 }));
  });

  it('F11 은 브라우저의 전체 화면으로 바뀌지 않게 막고, 화면은 다시 부르지 않는다', async () => {
    render(<UserMainPage />);
    await waitFor(() => expect(mounts.count).toEqual({ a: 1 }));
    const event = new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true });
    await act(async () => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(mounts.count).toEqual({ a: 1 });
  });

  it('새로 고침 키 판별', () => {
    expect(isRefreshKey({ key: 'F5', ctrlKey: false, metaKey: false, altKey: false })).toBe(true);
    expect(isRefreshKey({ key: 'F5', ctrlKey: true, metaKey: false, altKey: false })).toBe(true);
    expect(isRefreshKey({ key: 'r', ctrlKey: true, metaKey: false, altKey: false })).toBe(true);
    expect(isRefreshKey({ key: 'r', ctrlKey: false, metaKey: false, altKey: false })).toBe(false);
    expect(isRefreshKey({ key: 'F5', ctrlKey: false, metaKey: false, altKey: true })).toBe(false);
  });
});
