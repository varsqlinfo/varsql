import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import LoginPage from '@/pages/login';
import { isLoginLost, LOGIN_LOST_WINDOW, markLoginSuccess, noteAuthError } from '@/pages/login/login-lost';
import { useUserStore } from '@/stores/user';

const loginMock = vi.fn();
const logoutMock = vi.fn();
const fetchMeMock = vi.fn();
vi.mock('@/pages/login/apis', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  login: (...args: unknown[]) => loginMock(...args),
  fetchMe: () => fetchMeMock(),
  logout: () => logoutMock(),
}));

const resetModeMock = vi.fn();
vi.mock('@/pages/password/apis', () => ({
  fetchResetMode: () => resetModeMock(),
}));

function renderLogin() {
  const router = createMemoryRouter([
    { path: '/login', element: <LoginPage /> },
    { path: '/user', element: <div>user main</div> },
    { path: '/guest', element: <div>guest main</div> },
  ], { initialEntries: ['/login'] });
  render(<RouterProvider router={router} />);
}

describe('로그인 화면', () => {
  beforeEach(() => {
    loginMock.mockReset();
    resetModeMock.mockReset().mockResolvedValue('MANAGER');
    logoutMock.mockReset().mockResolvedValue(undefined);
    fetchMeMock.mockReset();
    window.sessionStorage.clear();
    useUserStore.setState({ user: null, status: 'anonymous' });
  });

  it('평소에는 캐시 정리 안내를 보이지 않는다', () => {
    renderLogin();
    expect(screen.queryByRole('button', { name: '캐시 정리' })).not.toBeInTheDocument();
  });

  it('로그인 직후 로그인이 풀리면 안내와 캐시 정리 버튼을 보이고, 누르면 로그아웃한 뒤 화면을 다시 연다', async () => {
    // 로그인 성공 → 바로 뒤 로그인 정보 확인이 401
    loginMock.mockResolvedValue({ viewid: 'v', uid: 'g1', fullname: 'guest', topAuthority: 'GUEST', roles: ['GUEST'] });
    renderLogin();
    await userEvent.type(screen.getByLabelText('아이디'), 'g1');
    await userEvent.type(screen.getByLabelText('비밀번호'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => expect(screen.getByText('guest main')).toBeInTheDocument());
    fetchMeMock.mockRejectedValue(new ApiError('login', { resultCode: 401 }, null, 401));
    await useUserStore.getState().loadMe();
    expect(isLoginLost()).toBe(true);
    cleanup();

    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    renderLogin();
    expect(screen.getByText('로그인이 안되나요? 캐시 정리 후 시도해주세요.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '캐시 정리' }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(isLoginLost()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('로그인한 지 오래됐거나 직접 로그아웃한 뒤의 인증 오류에는 안내를 남기지 않는다', async () => {
    markLoginSuccess();
    window.sessionStorage.setItem('varsql.loginAt', String(Date.now() - LOGIN_LOST_WINDOW - 1));
    expect(noteAuthError()).toBe(false);

    markLoginSuccess();
    await useUserStore.getState().logout();
    expect(noteAuthError()).toBe(false);
    expect(isLoginLost()).toBe(false);

    markLoginSuccess();
    expect(noteAuthError()).toBe(true);
    expect(isLoginLost()).toBe(true);
  });

  it('입력이 없으면 요청하지 않는다', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    expect(screen.getByRole('alert')).toHaveTextContent('아이디와 비밀번호를 입력하세요.');
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('실패하면 서버 문구를 보여준다', async () => {
    loginMock.mockRejectedValue(new ApiError('아이디 또는 비밀번호가 올바르지 않습니다.', { resultCode: 401 }, null, 401));
    renderLogin();
    await userEvent.type(screen.getByLabelText('아이디'), 'u1');
    await userEvent.type(screen.getByLabelText('비밀번호'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.');
  });

  it('성공하면 권한별 첫 화면으로 이동한다', async () => {
    loginMock.mockResolvedValue({ viewid: 'v', uid: 'g1', fullname: 'guest', topAuthority: 'GUEST', roles: ['GUEST'] });
    renderLogin();
    await userEvent.type(screen.getByLabelText('아이디'), 'g1');
    await userEvent.type(screen.getByLabelText('비밀번호'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => expect(screen.getByText('guest main')).toBeInTheDocument());
    expect(loginMock).toHaveBeenCalledWith({ uid: 'g1', password: 'pw', rememberMe: false });
  });

  it('메일 재설정 방식일 때만 비밀번호 찾기를 보인다', async () => {
    renderLogin();
    expect(screen.getByRole('link', { name: '회원가입' })).toBeInTheDocument();
    await waitFor(() => expect(resetModeMock).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: '비밀번호를 잊으셨나요?' })).not.toBeInTheDocument();
  });

  it('메일 재설정 방식이면 비밀번호 찾기 링크', async () => {
    resetModeMock.mockResolvedValue('EMAIL');
    renderLogin();
    expect(await screen.findByRole('link', { name: '비밀번호를 잊으셨나요?' })).toBeInTheDocument();
  });

  it('설치 전 서버면 설치 화면으로 간다', async () => {
    loginMock.mockRejectedValue(new ApiError('설치가 필요합니다.', { resultCode: 412, messageCode: 'app.setup.required' }, null));
    const router = createMemoryRouter([
      { path: '/login', element: <LoginPage /> },
      { path: '/setup', element: <div>setup page</div> },
    ], { initialEntries: ['/login'] });
    render(<RouterProvider router={router} />);
    await userEvent.type(screen.getByLabelText('아이디'), 'a');
    await userEvent.type(screen.getByLabelText('비밀번호'), 'b');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByText('setup page')).toBeInTheDocument();
  });
});
