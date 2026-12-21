import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import { GuestOnly, RequireAuth } from '@/router/guard';
import { useUserStore } from '@/stores/user';

const fetchMe = vi.hoisted(() => vi.fn());
vi.mock('@/pages/login/apis', () => ({ fetchMe, login: vi.fn(), logout: vi.fn() }));

function renderRoutes(entry: string) {
  const router = createMemoryRouter([
    { path: '/login', element: <GuestOnly><div>login page</div></GuestOnly> },
    { path: '/user', element: <RequireAuth><div>user page</div></RequireAuth> },
    { path: '/setup', element: <div>setup page</div> },
  ], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

describe('화면 guard', () => {
  beforeEach(() => {
    fetchMe.mockReset();
    useUserStore.setState({ user: null, status: 'unknown' });
  });

  it('설치 전 서버면 로그인 화면 대신 설치 화면으로', async () => {
    fetchMe.mockRejectedValue(new ApiError('설치가 필요합니다.', { resultCode: 412, messageCode: 'app.setup.required' }, null));
    renderRoutes('/login');
    expect(await screen.findByText('setup page')).toBeInTheDocument();
  });

  it('로그인하지 않았으면 로그인 화면으로', async () => {
    fetchMe.mockRejectedValue(new ApiError('로그인이 필요합니다.', { resultCode: 401 }, null));
    renderRoutes('/user');
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });

  it('로그인 상태로 로그인 전 화면에 오면 첫 화면으로', async () => {
    fetchMe.mockResolvedValue({ viewid: 'v', uid: 'u', fullname: 'u', topAuthority: 'USER', roles: ['USER'] });
    renderRoutes('/login');
    expect(await screen.findByText('user page')).toBeInTheDocument();
  });
});
