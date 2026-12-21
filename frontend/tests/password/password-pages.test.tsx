import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import LostPasswordPage from '@/pages/password/LostPasswordPage';
import ResetPasswordPage from '@/pages/password/ResetPasswordPage';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchResetMode: vi.fn(), sendResetMail: vi.fn(), checkResetToken: vi.fn(), resetPassword: vi.fn() }));
vi.mock('@/pages/password/apis', () => api);

function renderAt(path: string, element: React.ReactNode, entry = path) {
  const router = createMemoryRouter([
    { path, element },
    { path: '/login', element: <div>login page</div> },
  ], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

describe('비밀번호 찾기', () => {
  beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));

  it('관리자 초기화 방식이면 안내만 보인다', async () => {
    api.fetchResetMode.mockResolvedValue('MANAGER');
    renderAt('/lost-password', <LostPasswordPage />);
    expect(await screen.findByText('관리자에게 비밀번호 초기화를 요청하세요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '재설정 메일 보내기' })).not.toBeInTheDocument();
  });

  it('메일을 보내고 결과를 알려 준다', async () => {
    api.fetchResetMode.mockResolvedValue('EMAIL');
    api.sendResetMail.mockResolvedValue(undefined);
    renderAt('/lost-password', <LostPasswordPage />);
    await userEvent.type(await screen.findByLabelText(/^아이디/), 'user1');
    await userEvent.type(fieldByLabel('이메일'), 'user1@varsql.test');
    await userEvent.click(screen.getByRole('button', { name: '재설정 메일 보내기' }));
    expect(await screen.findByRole('status')).toHaveTextContent('메일을 발송하였습니다.');
    expect(api.sendResetMail).toHaveBeenCalledWith('user1', 'user1@varsql.test');
  });

  it('아이디와 이메일이 맞지 않으면 실패 문구', async () => {
    api.fetchResetMode.mockResolvedValue('EMAIL');
    api.sendResetMail.mockRejectedValue(new ApiError('not found', { resultCode: 404 }, null));
    renderAt('/lost-password', <LostPasswordPage />);
    await userEvent.type(await screen.findByLabelText(/^아이디/), 'user1');
    await userEvent.type(fieldByLabel('이메일'), 'other@varsql.test');
    await userEvent.click(screen.getByRole('button', { name: '재설정 메일 보내기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('메일 발송에 실패했습니다.');
  });
});

describe('비밀번호 재설정', () => {
  beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));

  it('토큰이 없거나 유효하지 않으면 안내한다', async () => {
    api.checkResetToken.mockResolvedValue(false);
    renderAt('/reset-password', <ResetPasswordPage />, '/reset-password?token=bad');
    expect(await screen.findByRole('alert')).toHaveTextContent('유효하지 않은 토큰입니다.');
    expect(api.checkResetToken).toHaveBeenCalledWith('bad');
  });

  it('새 비밀번호로 바꾼다', async () => {
    api.checkResetToken.mockResolvedValue(true);
    api.resetPassword.mockResolvedValue('success');
    renderAt('/reset-password', <ResetPasswordPage />, '/reset-password?token=t1');
    await userEvent.type(await screen.findByLabelText(/^새 비밀번호( \*)?$/), 'newpass1');
    await userEvent.type(fieldByLabel('새 비밀번호 확인'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));
    expect(await screen.findByRole('status')).toHaveTextContent('비밀번호를 변경했습니다.');
    expect(api.resetPassword).toHaveBeenCalledWith('t1', 'newpass1', 'newpass1');
  });

  it('확인 비밀번호가 다르면 요청하지 않는다', async () => {
    api.checkResetToken.mockResolvedValue(true);
    renderAt('/reset-password', <ResetPasswordPage />, '/reset-password?token=t1');
    await userEvent.type(await screen.findByLabelText(/^새 비밀번호( \*)?$/), 'newpass1');
    await userEvent.type(fieldByLabel('새 비밀번호 확인'), 'newpass2');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));
    expect(fieldByLabel('새 비밀번호 확인')).toHaveAttribute('aria-invalid', 'true');
    expect(api.resetPassword).not.toHaveBeenCalled();
  });
});
