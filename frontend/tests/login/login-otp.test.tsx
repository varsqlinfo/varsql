import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import LoginPage from '@/pages/login';
import { otpAuthUri } from '@/pages/login/OtpQrCode';
import { useUserStore } from '@/stores/user';

const loginMock = vi.fn();
vi.mock('@/pages/login/apis', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  login: (...args: unknown[]) => loginMock(...args),
  fetchMe: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@/pages/password/apis', () => ({ fetchResetMode: () => Promise.resolve('MANAGER') }));

const USER = { viewid: 'v', uid: 'u1', fullname: 'user', topAuthority: 'USER', roles: ['USER'] };
const next = (otpStatus: string, extra: Record<string, unknown> = {}) => ({ otpStatus, emailAvailable: false, appAvailable: true, canEnroll: false, setupKey: null, ...extra });
const SETUP_KEY = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

/** 아이디 · 비밀번호를 넣고 로그인 버튼을 누른다(첫 응답은 first) */
async function submitPassword(first: unknown) {
  loginMock.mockResolvedValueOnce(first);
  const router = createMemoryRouter([
    { path: '/login', element: <LoginPage /> },
    { path: '/user', element: <div>user main</div> },
  ], { initialEntries: ['/login'] });
  render(<RouterProvider router={router} />);
  await userEvent.type(screen.getByLabelText('아이디'), 'u1');
  await userEvent.type(screen.getByLabelText('비밀번호'), 'pw');
  await userEvent.click(screen.getByRole('button', { name: '로그인' }));
}

describe('로그인 추가 인증(OTP)', () => {
  beforeEach(() => {
    loginMock.mockReset();
    window.sessionStorage.clear();
    useUserStore.setState({ user: null, status: 'anonymous' });
  });

  it('인증 앱 코드를 넣으면 아이디 · 비밀번호와 함께 보내고 로그인된다', async () => {
    await submitPassword(next('REQUIRED'));
    expect(await screen.findByText('추가 인증이 필요합니다.')).toBeInTheDocument();
    // 메일을 쓸 수 없으면 이메일 코드는 고를 수 없다
    expect(screen.getByRole('tab', { name: '인증 앱' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: '이메일 코드' })).not.toBeInTheDocument();

    // 6자리 숫자가 아니면 보내지 않는다
    await userEvent.type(screen.getByLabelText('인증 코드'), '12');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByRole('alert')).toHaveTextContent('숫자 6자리 코드를 입력하세요.');
    expect(loginMock).toHaveBeenCalledTimes(1);

    // 틀린 코드 : 입력을 비우고 알린다
    loginMock.mockResolvedValueOnce(next('INVALID'));
    await userEvent.clear(screen.getByLabelText('인증 코드'));
    await userEvent.type(screen.getByLabelText('인증 코드'), '111111');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(await screen.findByText('코드가 맞지 않습니다. 다시 입력하세요.')).toBeInTheDocument();
    expect(loginMock).toHaveBeenLastCalledWith({ uid: 'u1', password: 'pw', rememberMe: false, otpAction: 'app', otpCode: '111111' });
    expect(screen.getByLabelText('인증 코드')).toHaveValue('');

    loginMock.mockResolvedValueOnce(USER);
    await userEvent.type(screen.getByLabelText('인증 코드'), '222222');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.getByText('user main')).toBeInTheDocument());
    expect(useUserStore.getState().user?.uid).toBe('u1');
  });

  it('처음 로그인하면 QR 코드와 설정 키로 인증 앱을 등록하고, 복구 코드를 본 뒤에 들어간다', async () => {
    await submitPassword(next('SETUP', { appAvailable: false, setupKey: SETUP_KEY }));
    expect(await screen.findByText('로그인하려면 인증 앱을 등록하세요.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '인증 앱 등록 QR 코드' })).toBeInTheDocument();
    expect(screen.getByLabelText('설정 키')).toHaveValue(SETUP_KEY);

    // 틀린 코드(응답에 키가 없다)여도 같은 키로 다시 확인한다
    loginMock.mockResolvedValueOnce(next('INVALID', { appAvailable: false }));
    await userEvent.type(screen.getByLabelText('인증 코드'), '000000');
    await userEvent.click(screen.getByRole('button', { name: '등록하고 로그인' }));
    expect(await screen.findByText('코드가 맞지 않습니다. 다시 입력하세요.')).toBeInTheDocument();
    expect(loginMock).toHaveBeenLastCalledWith({ uid: 'u1', password: 'pw', rememberMe: false, otpAction: 'confirm', otpCode: '000000' });
    expect(screen.getByLabelText('설정 키')).toHaveValue(SETUP_KEY);

    const codes = Array.from({ length: 10 }, (_, i) => `${i}`.repeat(24));
    loginMock.mockResolvedValueOnce({ ...USER, recoveryCodes: codes });
    await userEvent.type(screen.getByLabelText('인증 코드'), '123456');
    await userEvent.click(screen.getByRole('button', { name: '등록하고 로그인' }));
    // 복구 코드를 보여 주는 동안에는 아직 다음 화면으로 가지 않는다
    expect(await screen.findByText('인증 앱을 등록했습니다.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: '복구 코드' }).querySelectorAll('li')).toHaveLength(10);
    expect(screen.queryByText('user main')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '보관했습니다. 계속' }));
    await waitFor(() => expect(screen.getByText('user main')).toBeInTheDocument());
  });

  it('이메일 코드 : 보내기 → 받은 코드로 로그인. 발송 제한 · 실패는 알린다', async () => {
    await submitPassword(next('REQUIRED', { emailAvailable: true, appAvailable: false }));
    const send = await screen.findByRole('button', { name: '메일로 코드 보내기' });

    loginMock.mockResolvedValueOnce(next('SEND_FAILED', { emailAvailable: true, appAvailable: false }));
    await userEvent.click(send);
    expect(await screen.findByText(/메일을 보내지 못했습니다/)).toBeInTheDocument();
    expect(loginMock).toHaveBeenLastCalledWith({ uid: 'u1', password: 'pw', rememberMe: false, otpAction: 'send', otpCode: undefined });

    loginMock.mockResolvedValueOnce(next('SENT', { emailAvailable: true, appAvailable: false }));
    await userEvent.click(screen.getByRole('button', { name: '메일로 코드 보내기' }));
    expect(await screen.findByText(/메일로 인증 코드를 보냈습니다/)).toBeInTheDocument();

    loginMock.mockResolvedValueOnce(next('RATE_LIMIT', { emailAvailable: true, appAvailable: false }));
    await userEvent.click(screen.getByRole('button', { name: '코드 다시 보내기' }));
    expect(await screen.findByText(/메일을 너무 자주 요청했습니다/)).toBeInTheDocument();

    loginMock.mockResolvedValueOnce(USER);
    await userEvent.type(screen.getByLabelText('인증 코드'), '654321');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.getByText('user main')).toBeInTheDocument());
    expect(loginMock).toHaveBeenLastCalledWith({ uid: 'u1', password: 'pw', rememberMe: false, otpAction: 'email', otpCode: '654321' });
  });

  it('복구 코드로 로그인하고, 메일 코드로 본인 확인하면 인증 앱을 다시 등록한다', async () => {
    await submitPassword(next('REQUIRED', { emailAvailable: true, canEnroll: true }));
    await userEvent.click(await screen.findByRole('tab', { name: '복구 코드' }));
    await userEvent.type(screen.getByLabelText('복구 코드'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByRole('alert')).toHaveTextContent('복구 코드 24자를 입력하세요.');

    // 인증 앱 다시 등록 : 메일 코드로 본인 확인 → 새 키
    await userEvent.click(screen.getByRole('button', { name: '인증 앱 다시 등록' }));
    loginMock.mockResolvedValueOnce(next('SETUP', { emailAvailable: true, canEnroll: true, setupKey: SETUP_KEY }));
    await userEvent.type(screen.getByLabelText('인증 코드'), '777777');
    await userEvent.click(screen.getByRole('button', { name: '본인 확인' }));
    expect(await screen.findByLabelText('설정 키')).toHaveValue(SETUP_KEY);
    expect(loginMock).toHaveBeenLastCalledWith({ uid: 'u1', password: 'pw', rememberMe: false, otpAction: 'enroll', otpCode: '777777' });
    expect(screen.getByText('본인 확인을 마쳤습니다. 새 인증 앱을 등록하세요.')).toBeInTheDocument();
  });

  it('잠겼거나 쓸 수 있는 수단이 없으면 코드 입력 없이 알리고, 처음으로 돌아가면 비밀번호를 비운다', async () => {
    await submitPassword(next('REQUIRED'));
    loginMock.mockResolvedValueOnce(next('LOCKED'));
    await userEvent.type(await screen.findByLabelText('인증 코드'), '111111');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('추가 인증이 잠겼습니다');
    expect(screen.queryByLabelText('인증 코드')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '처음으로' }));
    expect(screen.getByLabelText('아이디')).toHaveValue('u1');
    expect(screen.getByLabelText('비밀번호')).toHaveValue('');
  });

  it('수단이 없는 사용자(UNAVAILABLE)와 추가 인증 중 서버 오류', async () => {
    await submitPassword(next('UNAVAILABLE', { appAvailable: false }));
    expect(await screen.findByRole('alert')).toHaveTextContent('사용할 수 있는 추가 인증 수단이 없습니다.');
    await userEvent.click(screen.getByRole('button', { name: '처음으로' }));

    // 추가 인증 중에 계정이 차단된 경우 등 : 서버 문구를 보여 준다
    loginMock.mockResolvedValueOnce(next('REQUIRED'));
    await userEvent.type(screen.getByLabelText('비밀번호'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    loginMock.mockRejectedValueOnce(new ApiError('차단된 사용자입니다.', { resultCode: 403 }, null, 403));
    await userEvent.type(await screen.findByLabelText('인증 코드'), '111111');
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('차단된 사용자입니다.');
  });

  it('인증 앱 주소(otpauth)는 발급자와 아이디를 담는다', () => {
    expect(otpAuthUri('kim@x', SETUP_KEY)).toBe(`otpauth://totp/VarSQL%3Akim%40x?secret=${SETUP_KEY}&issuer=VarSQL`);
  });
});
