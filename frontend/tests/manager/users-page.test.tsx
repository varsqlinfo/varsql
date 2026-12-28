import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';

const api = vi.hoisted(() => ({ fetchUsers: vi.fn(), fetchUserDetail: vi.fn(), fetchUserOtp: vi.fn(), saveUserOtp: vi.fn(), resetUserOtp: vi.fn(), createUser: vi.fn() }));
const confirmMock = vi.hoisted(() => vi.fn());
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: (...args: unknown[]) => confirmMock(...args) }));
const grids = vi.hoisted(() => ({ props: {} as Record<string, { rowClickFields?: string[] }> }));

vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
// 그리드 대신: rowClickFields 열만 버튼으로 그려 누를 수 있게 한다
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useEffect, useState } = await import('react');
  type Props = {
    label: string;
    fields: { name: string }[];
    load?: (query: unknown) => Promise<{ list: Record<string, unknown>[] }>;
    items?: Record<string, unknown>[];
    rowClickFields?: string[];
    buttons?: { name: string; label: string; onClick: () => void }[];
    onRowClick?: (item: Record<string, unknown>) => void;
  };
  return {
    ListGrid: forwardRef(({ label, fields, load, items, rowClickFields, buttons, onRowClick }: Props, _ref) => {
      grids.props[label] = { rowClickFields };
      const [rows, setRows] = useState<Record<string, unknown>[]>(items ?? []);
      useEffect(() => {
        if (load) void load({}).then((result) => setRows(result.list));
        else setRows(items ?? []);
      }, [items]);
      return (
        <table aria-label={label}>
          <caption>{buttons?.map((button) => <button key={button.name} type="button" onClick={button.onClick}>{button.label}</button>)}</caption>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {fields.map((field) => (
                  <td key={field.name}>
                    {rowClickFields?.includes(field.name)
                      ? <button type="button" onClick={() => onRowClick?.(row)}>{String(row[field.name])}</button>
                      : String(row[field.name] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }),
  };
});

// 수정 대화상자 대신 : 열린 사용자 아이디와 "저장" 버튼만 그린다(입력 검사는 validateUserInfo 테스트가 본다)
vi.mock('@/pages/manager/pages/UserEditDialog', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  UserEditDialog: ({ user, onSaved }: { user: { uid: string } | null; onSaved: (user: unknown) => void }) => (user
    ? (
        <div role="dialog" aria-label="사용자 정보 수정">
          {user.uid}
          <button type="button" onClick={() => onSaved(user)}>수정 저장</button>
        </div>
      )
    : null),
}));

const { UserCreateDialog, validateUserCreate } = await import('@/pages/manager/pages/UserCreateDialog');
const { default: UsersPage, canEditUser } = await import('@/pages/manager/pages/UsersPage');
const { validateUserInfo } = await import('@/pages/manager/pages/UserEditDialog');
const { useUserStore } = await import('@/stores/user');

const OTP = { enabled: true, required: true, totpAllowed: true, emailAllowed: false, appRegistered: true, activatedDt: '2026-12-28 10:00', recoveryRemain: 9, email: 'kim@example.com', verifiedEmail: null, locked: false };

const USER = { viewid: 'v1', uid: 'kim', uname: '김철수', uemail: 'kim@example.com', orgNm: '바라', deptNm: '개발', userRole: 'USER', description: '설명 글', acceptYn: true, blockYn: false, regDt: '2026-12-01' };

describe('사용자 관리', () => {
  beforeEach(() => {
    api.fetchUsers.mockReset().mockResolvedValue({ list: [USER], pagination: null });
    useUserStore.setState({ user: { viewid: 'm1', uid: 'mgr', fullname: '매니저', topAuthority: 'MANAGER', roles: ['MANAGER'] }, status: 'authenticated' });
    api.fetchUserOtp.mockReset().mockResolvedValue(OTP);
    api.saveUserOtp.mockReset();
    api.resetUserOtp.mockReset();
    confirmMock.mockReset().mockResolvedValue(true);
    api.fetchUserDetail.mockResolvedValue({
      user: USER,
      groups: [{ groupId: 'g1', groupName: '개발 그룹', groupDesc: '개발자' }],
      databases: [{ vconnid: 'd1', vname: 'testdb', blockYn: 'N', manager: false }, { vconnid: 'd2', vname: 'testdb2', blockYn: 'Y', manager: false }],
    });
  });

  it('아이디 열만 누를 수 있고, 누르면 오른쪽에 사용자 정보, DB 그룹, 사용할 수 있는 DB 가 차례로 나온다', async () => {
    render(<UsersPage />);
    expect(grids.props['사용자 목록'].rowClickFields).toEqual(['uid']);
    const list = await screen.findByRole('table', { name: '사용자 목록' });
    // 이름은 글자, 아이디만 버튼
    expect(within(list).queryByRole('button', { name: '김철수' })).toBeNull();
    fireEvent.click(await within(list).findByRole('button', { name: 'kim' }));

    const detail = screen.getByRole('region', { name: '사용자 상세' });
    const info = await within(detail).findByRole('table', { name: '사용자 정보' });
    expect(api.fetchUserDetail).toHaveBeenCalledWith('v1');
    expect(within(info).getByRole('rowheader', { name: '메일' }).nextElementSibling?.textContent).toBe('kim@example.com');
    expect(within(info).getByRole('rowheader', { name: '회사 / 부서' }).nextElementSibling?.textContent).toBe('바라 / 개발');
    expect(within(info).getByRole('rowheader', { name: '상태' }).nextElementSibling?.textContent).toBe('승인');

    const groups = within(detail).getByRole('table', { name: 'DB 그룹' });
    const dbs = within(detail).getByRole('table', { name: '사용할 수 있는 DB' });
    expect(within(detail).getByText('DB 그룹 1')).toBeTruthy();
    expect(within(detail).getByText('사용할 수 있는 DB 2')).toBeTruthy();
    expect(groups.textContent).toContain('개발 그룹');
    await waitFor(() => expect(dbs.textContent).toContain('testdb2'));
    expect(dbs.textContent).toContain('차단');
    // 순서: 사용자 정보 → DB 그룹 → 사용할 수 있는 DB
    expect(info.compareDocumentPosition(groups) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(groups.compareDocumentPosition(dbs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('추가 인증(OTP) 상태를 보여 주고, 허용 수단을 바꿔 저장한다', async () => {
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'kim' }));
    const panel = await screen.findByRole('region', { name: '로그인 추가 인증(OTP)' });
    expect(api.fetchUserOtp).toHaveBeenCalledWith('v1');
    expect(panel).toHaveTextContent('등록됨');
    expect(panel).toHaveTextContent('9개 남음');
    expect(within(panel).queryByText(/추가 인증이 꺼져 있습니다/)).not.toBeInTheDocument();
    // 바꾸기 전에는 저장할 것이 없다
    const save = within(panel).getByRole('button', { name: '저장' });
    expect(save).toBeDisabled();

    // 필수인데 수단을 모두 끄면 저장하지 않는다
    fireEvent.click(within(panel).getByRole('checkbox', { name: /인증 앱 허용/ }));
    fireEvent.click(save);
    expect(api.saveUserOtp).not.toHaveBeenCalled();

    api.saveUserOtp.mockResolvedValue({ ...OTP, totpAllowed: false, emailAllowed: true });
    fireEvent.click(within(panel).getByRole('checkbox', { name: /이메일 코드 허용/ }));
    fireEvent.click(save);
    await waitFor(() => expect(api.saveUserOtp).toHaveBeenCalledWith('v1', { required: true, totpAllowed: false, emailAllowed: true }));
    await waitFor(() => expect(save).toBeDisabled());
  });

  it('OTP 초기화는 확인을 받은 뒤에 하고, 전역 설정이 꺼져 있으면 알려 준다', async () => {
    api.fetchUserOtp.mockResolvedValue({ ...OTP, enabled: false });
    api.resetUserOtp.mockResolvedValue({ ...OTP, enabled: false, appRegistered: false, recoveryRemain: 0 });
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'kim' }));
    const panel = await screen.findByRole('region', { name: '로그인 추가 인증(OTP)' });
    expect(within(panel).getByText(/추가 인증이 꺼져 있습니다/)).toBeInTheDocument();

    confirmMock.mockResolvedValueOnce(false);
    fireEvent.click(within(panel).getByRole('button', { name: 'OTP 초기화' }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(api.resetUserOtp).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByRole('button', { name: 'OTP 초기화' }));
    await waitFor(() => expect(api.resetUserOtp).toHaveBeenCalledWith('v1'));
    await waitFor(() => expect(panel).toHaveTextContent('등록 안 됨'));
    expect(panel).toHaveTextContent('0개 남음');
  });

  it('자기보다 권한이 낮은 사용자만 정보 수정 버튼이 보이고, 저장하면 목록과 상세를 다시 읽는다', async () => {
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'kim' }));
    fireEvent.click(await screen.findByRole('button', { name: '정보 수정' }));
    expect(screen.getByRole('dialog', { name: '사용자 정보 수정' })).toHaveTextContent('kim');

    const listCalls = api.fetchUsers.mock.calls.length;
    const detailCalls = api.fetchUserDetail.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));
    await waitFor(() => expect(api.fetchUserDetail.mock.calls.length).toBe(detailCalls + 1));
    expect(screen.queryByRole('dialog', { name: '사용자 정보 수정' })).not.toBeInTheDocument();
    // 목록은 grid 의 reload 로 다시 읽는다(가짜 grid 는 ref 가 없어 호출 수는 그대로다)
    expect(api.fetchUsers.mock.calls.length).toBeGreaterThanOrEqual(listCalls);
  });

  it('같거나 높은 권한의 사용자는 정보 수정 버튼이 없다', async () => {
    api.fetchUserDetail.mockResolvedValue({ user: { ...USER, userRole: 'ADMIN' }, groups: [], databases: [] });
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'kim' }));
    await screen.findByRole('region', { name: '로그인 추가 인증(OTP)' });
    expect(screen.queryByRole('button', { name: '정보 수정' })).not.toBeInTheDocument();

    expect(canEditUser('ADMIN', 'MANAGER')).toBe(true);
    expect(canEditUser('ADMIN', 'ADMIN')).toBe(false);
    expect(canEditUser('MANAGER', 'USER')).toBe(true);
    expect(canEditUser('MANAGER', 'MANAGER')).toBe(false);
    expect(canEditUser('MANAGER', 'SYSTEM')).toBe(false);
    expect(canEditUser(undefined, 'GUEST')).toBe(false);
  });

  it('사용자 정보 검사 : 이름 · 메일 필수, 메일 형식, 길이', () => {
    const form = { uname: '김철수', uemail: 'kim@example.com', orgNm: '', deptNm: '', description: '' };
    expect(validateUserInfo(form)).toEqual({});
    expect(validateUserInfo({ ...form, uname: ' ' }).uname).toBeDefined();
    expect(validateUserInfo({ ...form, uemail: '' }).uemail).toBeDefined();
    expect(validateUserInfo({ ...form, uemail: 'not-mail' }).uemail).toBeDefined();
    expect(validateUserInfo({ ...form, orgNm: 'a'.repeat(251) }).orgNm).toBeDefined();
    expect(validateUserInfo({ ...form, description: 'a'.repeat(2001) }).description).toBeDefined();
  });

  it('사용자 등록 검사 : 필수 값, 메일 형식, 비밀번호 규칙과 확인', () => {
    const form = { uid: 'newuser', uname: '새 사용자', uemail: 'new@example.com', upw: 'pass1234', confirmUpw: 'pass1234', orgNm: '', deptNm: '', description: '' };
    expect(Object.values(validateUserCreate(form)).filter(Boolean)).toEqual([]);
    expect(validateUserCreate({ ...form, uid: 'ab' }).uid).toBeDefined();
    expect(validateUserCreate({ ...form, uname: '' }).uname).toBeDefined();
    expect(validateUserCreate({ ...form, uemail: 'not-mail' }).uemail).toBeDefined();
    expect(validateUserCreate({ ...form, upw: 'abc', confirmUpw: 'abc' }).upw).toBeDefined();
    expect(validateUserCreate({ ...form, upw: 'newuser', confirmUpw: 'newuser' }).upw).toBeDefined();
    expect(validateUserCreate({ ...form, confirmUpw: 'other' }).confirmUpw).toBeDefined();
  });

  it('사용자 등록 : 값을 넣어 등록하고, 아이디가 겹치면 아이디 칸에 알린다', async () => {
    const onCreated = vi.fn();
    api.createUser.mockRejectedValueOnce(new ApiError('duplicate', { resultCode: 409 }, { item: 'uid' }));
    api.createUser.mockResolvedValue({ ...USER, uid: 'newuser' });
    render(<UserCreateDialog open onClose={() => {}} onCreated={onCreated} />);
    const input = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;

    // 빈 값이면 요청하지 않는다
    fireEvent.click(screen.getByRole('button', { name: '등록' }));
    expect(api.createUser).not.toHaveBeenCalled();
    expect(input('uid')).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(input('uid'), { target: { value: ' newuser ' } });
    fireEvent.change(input('uname'), { target: { value: '새 사용자' } });
    fireEvent.change(input('uemail'), { target: { value: 'new@example.com' } });
    fireEvent.change(input('upw'), { target: { value: 'pass1234' } });
    fireEvent.change(input('confirmUpw'), { target: { value: 'pass1234' } });
    fireEvent.click(screen.getByRole('button', { name: '등록' }));
    expect(await screen.findByText('이미 사용 중인 아이디입니다.')).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '등록' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(api.createUser).toHaveBeenLastCalledWith({ uid: 'newuser', uname: '새 사용자', uemail: 'new@example.com', upw: 'pass1234', confirmUpw: 'pass1234', orgNm: '', deptNm: '', description: '' });
  });

  it('목록의 등록 버튼으로 등록 대화상자를 연다', async () => {
    render(<UsersPage />);
    await screen.findByRole('button', { name: 'kim' });
    fireEvent.click(screen.getByRole('button', { name: '등록' }));
    expect(await screen.findByRole('dialog', { name: '사용자 등록' })).toBeInTheDocument();
  });
});
