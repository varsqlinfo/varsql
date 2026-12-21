import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SetupPage, { validateAccount } from '@/pages/setup';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchSetupInfo: vi.fn(), install: vi.fn() }));
vi.mock('@/pages/setup/apis', () => api);

function renderSetup() {
  const router = createMemoryRouter([
    { path: '/setup', element: <SetupPage /> },
    { path: '/login', element: <div>login page</div> },
  ], { initialEntries: ['/setup'] });
  render(<RouterProvider router={router} />);
}

describe('설치 화면', () => {
  beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));

  it('관리자 비밀번호 규칙(기존 설치 화면)', () => {
    const base = { id: 'admin', name: '관리자', email: 'a@varsql.test', pw: 'abc123', confirmPw: 'abc123' };
    expect(validateAccount(base).pw).toBeUndefined();
    expect(validateAccount({ ...base, pw: 'abcdef', confirmPw: 'abcdef' }).pw).toBe('숫자와 문자를 함께 입력하세요.');
    expect(validateAccount({ ...base, id: 'adm1n', pw: 'adm1n', confirmPw: 'adm1n' }).pw).toBe('아이디와 달라야 합니다.');
    expect(validateAccount({ ...base, confirmPw: 'x' }).confirmPw).toBe('비밀번호가 같아야 합니다.');
  });

  it('설치가 끝난 서버면 안내한다', async () => {
    api.fetchSetupInfo.mockRejectedValue(new Error('404'));
    renderSetup();
    expect(await screen.findByText('이미 설치된 서버입니다.')).toBeInTheDocument();
  });

  it('단계를 거쳐 설치한다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    api.install.mockResolvedValue(undefined);
    renderSetup();

    await userEvent.click(await screen.findByRole('button', { name: '설치 시작' }));

    // 1. 관리자 계정: 검사 오류면 넘어가지 않는다
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('이메일')).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(fieldByLabel('이메일'), 'admin@varsql.test');
    await userEvent.type(fieldByLabel('비밀번호'), 'admin123');
    await userEvent.type(fieldByLabel('비밀번호 확인'), 'admin123');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 2. 사이트 설정: 데이터 경로 기본값은 설치 경로
    expect(fieldByLabel('데이터 경로')).toHaveValue('C:/varsql-home');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 3. 예제 DB
    await userEvent.click(screen.getByLabelText('만들지 않기'));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 4. 확인 후 설치
    await userEvent.click(screen.getByRole('button', { name: '설치' }));
    expect(await screen.findByRole('status')).toHaveTextContent('서버를 다시 시작');
    expect(api.install).toHaveBeenCalledWith({
      userInfo: { id: 'admin', name: '관리자', email: 'admin@varsql.test', pw: 'admin123', confirmPw: 'admin123' },
      appInfo: { charset: 'UTF-8', fileRetentionPeriod: 30, dataPath: 'C:/varsql-home', useTestDb: 'N' },
      dbInfo: { type: 'H2' },
    });
  });
});
