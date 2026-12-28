import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import JoinPage, { validateJoin } from '@/pages/join';
import { useUserStore } from '@/stores/user';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ countUid: vi.fn(), countEmail: vi.fn(), join: vi.fn(), login: vi.fn() }));
vi.mock('@/pages/join/apis', () => ({ countUid: api.countUid, countEmail: api.countEmail, join: api.join }));
vi.mock('@/pages/login/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), login: api.login, fetchMe: vi.fn(), logout: vi.fn() }));

function renderJoin() {
  const router = createMemoryRouter([
    { path: '/join', element: <JoinPage /> },
    { path: '/guest', element: <div>guest main</div> },
    { path: '/login', element: <div>login page</div> },
  ], { initialEntries: ['/join'] });
  render(<RouterProvider router={router} />);
}

async function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    await userEvent.type(fieldByLabel(label), value);
  }
}

const VALID = { 아이디: 'newuser', 이름: '새 사용자', 이메일: 'new@varsql.test', 비밀번호: 'pass1234', '비밀번호 확인': 'pass1234' };

describe('회원가입', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.countUid.mockResolvedValue(0);
    api.countEmail.mockResolvedValue(0);
    useUserStore.setState({ user: null, status: 'anonymous' });
  });

  it('기존 화면 규칙으로 검사한다', () => {
    const errors = validateJoin({ uid: 'ab', uname: 'a', uemail: 'x', orgNm: '', upw: 'ab', confirmUpw: 'zz' });
    expect(errors.uid).toBe('3~100자로 입력하세요.');
    expect(errors.uname).toBe('2~100자로 입력하세요.');
    expect(errors.uemail).toBe('이메일이 유효하지 않습니다.');
    expect(errors.upw).toBe('아이디와 달라야 합니다.');
    expect(errors.confirmUpw).toBe('비밀번호가 같아야 합니다.');
  });

  it('입력 오류가 있으면 가입 요청을 보내지 않는다', async () => {
    renderJoin();
    await userEvent.click(screen.getByRole('button', { name: '가입' }));
    expect(fieldByLabel('아이디')).toHaveAttribute('aria-invalid', 'true');
    expect(api.join).not.toHaveBeenCalled();
  });

  it('이미 있는 아이디면 알려 준다', async () => {
    api.countUid.mockResolvedValue(1);
    renderJoin();
    await fill(VALID);
    await userEvent.click(screen.getByRole('button', { name: '가입' }));
    expect(await screen.findByText('이미 사용 중인 아이디입니다.')).toBeInTheDocument();
    expect(api.join).not.toHaveBeenCalled();
  });

  it('가입하면 로그인해서 승인 대기 화면으로 간다', async () => {
    api.join.mockResolvedValue(undefined);
    api.login.mockResolvedValue({ viewid: 'v', uid: 'newuser', fullname: '새 사용자', topAuthority: 'GUEST', roles: ['GUEST'] });
    renderJoin();
    await fill(VALID);
    await userEvent.click(screen.getByRole('button', { name: '가입' }));
    await waitFor(() => expect(screen.getByText('guest main')).toBeInTheDocument());
    expect(api.join).toHaveBeenCalledWith(expect.objectContaining({ uid: 'newuser', uemail: 'new@varsql.test', upw: 'pass1234', confirmUpw: 'pass1234' }));
    expect(api.login).toHaveBeenCalledWith({ uid: 'newuser', password: 'pass1234' });
  });

  it('추가 인증(OTP)을 쓰는 설치면 가입 뒤 로그인 화면으로 간다', async () => {
    api.join.mockResolvedValue(undefined);
    api.login.mockResolvedValue({ otpStatus: 'SETUP', emailAvailable: false, appAvailable: false, canEnroll: false, setupKey: 'JBSWY3DPEHPK3PXP' });
    renderJoin();
    await fill(VALID);
    await userEvent.click(screen.getByRole('button', { name: '가입' }));
    await waitFor(() => expect(screen.getByText('login page')).toBeInTheDocument());
  });

  it('서버 검사 오류는 해당 입력에 보여 준다', async () => {
    api.join.mockRejectedValue(new ApiError('비밀번호가 같아야 합니다.', { resultCode: 422, messageCode: 'msg.valid.password.identical' }, { item: 'confirmUpw' }));
    renderJoin();
    await fill(VALID);
    await userEvent.click(screen.getByRole('button', { name: '가입' }));
    await waitFor(() => expect(fieldByLabel('비밀번호 확인')).toHaveAttribute('aria-invalid', 'true'));
  });
});
