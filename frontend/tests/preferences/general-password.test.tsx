import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import GeneralPage, { validateProfile } from '@/pages/user/preferences/pages/GeneralPage';
import PasswordPage, { PASSWORD_NOT_VALID } from '@/pages/user/preferences/pages/PasswordPage';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchProfile: vi.fn(), saveProfile: vi.fn(), changePassword: vi.fn() }));
vi.mock('@/pages/user/preferences/apis', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const PROFILE = {
  uid: 'user1',
  uname: '사용자',
  uemail: 'user1@varsql.test',
  orgNm: 'org',
  deptNm: null,
  mobileNo: '010',
  telNo: null,
  empNo: null,
  lang: 'ko',
  description: null,
};

describe('일반 설정', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    Object.values(toast).forEach((fn) => fn.mockReset());
    api.fetchProfile.mockResolvedValue(PROFILE);
    api.saveProfile.mockResolvedValue(undefined);
  });

  it('서버 길이 제한으로 검사한다', () => {
    const errors = validateProfile({ uname: '', orgNm: 'x'.repeat(251), deptNm: '', mobileNo: '0'.repeat(21), telNo: '', empNo: '', lang: '', description: '' });
    expect(errors.uname).toBe('필수 입력사항입니다.');
    expect(errors.orgNm).toBe('0~250자로 입력하세요.');
    expect(errors.mobileNo).toBe('0~20자로 입력하세요.');
  });

  it('아이디 / 이메일은 바꿀 수 없고, 저장할 때 모든 항목을 보낸다', async () => {
    render(<GeneralPage />);
    expect(await screen.findByDisplayValue('user1')).toBeDisabled();
    expect(screen.getByDisplayValue('user1@varsql.test')).toBeDisabled();

    await userEvent.clear(fieldByLabel('이름'));
    await userEvent.type(fieldByLabel('이름'), '새 이름');
    await userEvent.type(fieldByLabel('부서'), '개발');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(api.saveProfile).toHaveBeenCalledWith({
      uname: '새 이름',
      orgNm: 'org',
      deptNm: '개발',
      mobileNo: '010',
      telNo: '',
      empNo: '',
      lang: 'ko',
      description: '',
    }));
    expect(toast.success).toHaveBeenCalledWith('저장했습니다.');
  });

  it('이름이 비어 있으면 저장하지 않는다', async () => {
    render(<GeneralPage />);
    await userEvent.clear(await screen.findByLabelText(/^이름/));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(fieldByLabel('이름')).toHaveAttribute('aria-invalid', 'true');
    expect(api.saveProfile).not.toHaveBeenCalled();
  });
});

describe('비밀번호 변경', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    Object.values(toast).forEach((fn) => fn.mockReset());
  });

  async function fill(curr: string, next: string, confirm: string) {
    await userEvent.type(fieldByLabel('현재 비밀번호'), curr);
    await userEvent.type(fieldByLabel('새 비밀번호'), next);
    await userEvent.type(fieldByLabel('새 비밀번호 확인'), confirm);
    await userEvent.click(screen.getByRole('button', { name: '변경' }));
  }

  it('확인 값이 다르면 요청하지 않는다', async () => {
    render(<PasswordPage />);
    await fill('old-pw', 'new-pass', 'other');
    expect(screen.getByText('비밀번호가 같아야 합니다.')).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it('현재 비밀번호가 틀리면 그 칸에 알려 준다', async () => {
    api.changePassword.mockRejectedValue(new ApiError('x', { resultCode: PASSWORD_NOT_VALID }, null));
    render(<PasswordPage />);
    await fill('wrong', 'new-pass', 'new-pass');
    expect(await screen.findByText('현재 비밀번호가 올바르지 않습니다.')).toBeInTheDocument();
    expect(fieldByLabel('현재 비밀번호')).toHaveAttribute('aria-invalid', 'true');
  });

  it('변경하면 입력을 비운다', async () => {
    api.changePassword.mockResolvedValue(undefined);
    render(<PasswordPage />);
    await fill('old-pw', 'new-pass', 'new-pass');
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('비밀번호를 변경했습니다.'));
    expect(api.changePassword).toHaveBeenCalledWith({ currPw: 'old-pw', upw: 'new-pass', confirmUpw: 'new-pass' });
    expect(fieldByLabel('현재 비밀번호')).toHaveValue('');
  });
});
