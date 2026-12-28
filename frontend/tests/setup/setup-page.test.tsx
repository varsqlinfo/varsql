import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SetupPage, { passwordRules, progressPercent, validateAccount } from '@/pages/setup';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchSetupInfo: vi.fn(), install: vi.fn(), checkRestart: vi.fn(), fetchInstallProgress: vi.fn(), uploadDriver: vi.fn() }));
vi.mock('@/pages/setup/apis', () => api);

// 단계가 많은 화면이라 전체 테스트를 함께 돌릴 때 기본 5초를 넘기도 한다
vi.setConfig({ testTimeout: 20_000 });

function renderSetup() {
  const router = createMemoryRouter([
    { path: '/setup', element: <SetupPage /> },
    { path: '/login', element: <div>login page</div> },
  ], { initialEntries: ['/setup'] });
  render(<RouterProvider router={router} />);
}

/** 시작 화면에서 관리자 계정 단계까지 채우고 사이트 설정 단계로 가서, 기본 메타 DB(H2)의 비밀번호를 넣는다 */
async function fillAccount() {
  await userEvent.click(await screen.findByRole('button', { name: '설치 시작' }));
  await userEvent.type(fieldByLabel('이메일'), 'admin@varsql.test');
  await userEvent.type(fieldByLabel('비밀번호'), 'admin123');
  await userEvent.type(fieldByLabel('비밀번호 확인'), 'admin123');
  await userEvent.click(screen.getByRole('button', { name: '다음' }));
  await userEvent.type(fieldByLabel('DB 비밀번호'), 'h2pw1');
  await userEvent.type(fieldByLabel('DB 비밀번호 확인'), 'h2pw1');
}

describe('설치 화면', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchInstallProgress.mockResolvedValue({ state: 'READY', step: 0, total: 0, stage: null });
  });

  it('관리자 비밀번호 규칙(기존 설치 화면)', () => {
    const base = { id: 'admin', name: '관리자', email: 'a@varsql.test', pw: 'abc123', confirmPw: 'abc123' };
    expect(validateAccount(base).pw).toBeUndefined();
    expect(validateAccount({ ...base, pw: 'abcdef', confirmPw: 'abcdef' }).pw).toBe('숫자와 문자를 함께 입력하세요.');
    expect(validateAccount({ ...base, id: 'adm1n', pw: 'adm1n', confirmPw: 'adm1n' }).pw).toBe('아이디와 달라야 합니다.');
    expect(validateAccount({ ...base, confirmPw: 'x' }).confirmPw).toBe('비밀번호가 같아야 합니다.');
  });

  it('비밀번호 규칙별 충족 여부', () => {
    expect(passwordRules('', 'admin').map((rule) => rule.ok)).toEqual([false, false, false]);
    expect(passwordRules('ab', 'admin').map((rule) => rule.ok)).toEqual([false, false, true]);
    expect(passwordRules('abcdef', 'admin').map((rule) => rule.ok)).toEqual([true, false, true]);
    expect(passwordRules('adm1n', 'adm1n').map((rule) => rule.ok)).toEqual([true, true, false]);
    expect(passwordRules('abc123', 'admin').map((rule) => rule.ok)).toEqual([true, true, true]);
  });

  it('설치가 끝난 서버면 안내한다', async () => {
    api.fetchSetupInfo.mockRejectedValue(new Error('404'));
    renderSetup();
    expect(await screen.findByText('이미 설치된 서버입니다.')).toBeInTheDocument();
  });

  it('시작 화면에 설치 경로와 단계를 보여 준다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    renderSetup();

    expect(await screen.findByRole('heading', { name: 'VarSQL 설치를 시작합니다' })).toBeInTheDocument();
    expect(screen.getByText('C:/varsql-home')).toBeInTheDocument();
    expect(fieldByLabel('화면 언어')).toHaveValue('ko');
    // 시작 전에는 단계 목록으로 건너뛸 수 없다
    const steps = within(screen.getByRole('list', { name: '설치 단계' }));
    expect(steps.getByRole('button', { name: /관리자 계정/ })).toBeDisabled();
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
    // 메타 DB 는 H2 가 기본이고 새 비밀번호를 받는다. 없거나 짧거나 공백이 있거나 확인이 다르면 넘어가지 않는다
    expect(fieldByLabel('메타 DB 유형')).toHaveValue('h2');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('DB 비밀번호')).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(fieldByLabel('DB 비밀번호'), 'h2');
    await userEvent.type(fieldByLabel('DB 비밀번호 확인'), 'h2');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('DB 비밀번호')).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(fieldByLabel('DB 비밀번호'), ' pw');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByText('공백 없이 입력하세요.')).toBeInTheDocument();
    await userEvent.clear(fieldByLabel('DB 비밀번호'));
    await userEvent.type(fieldByLabel('DB 비밀번호'), 'h2pw1');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('DB 비밀번호 확인')).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(fieldByLabel('DB 비밀번호 확인'));
    await userEvent.type(fieldByLabel('DB 비밀번호 확인'), 'h2pw1');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 3. 로그인 보안: 추가 인증(OTP)은 기본이 사용 안 함
    expect(screen.getByRole('heading', { name: '로그인 보안' })).toBeInTheDocument();
    expect(screen.getByLabelText('사용 안 함')).toBeChecked();
    expect(screen.getByText(/varsql\.login\.otp\.enabled/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 4. 예제 DB (AI 기본 데이터는 묻지 않고 항상 넣는다)
    await userEvent.click(screen.getByLabelText('만들지 않기'));
    expect(screen.queryByText('AI 기본 데이터')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 5. 확인 후 설치
    expect(screen.getByRole('heading', { name: '설치 내용 확인' })).toBeInTheDocument();
    expect(screen.getByText('사용 안 함')).toBeInTheDocument();
    expect(screen.getByText('admin@varsql.test')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '설치' }));
    expect(await screen.findByRole('heading', { name: '설치 완료' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('서버를 다시 시작');
    expect(screen.getByText('관리자 계정(admin)으로 로그인합니다.')).toBeInTheDocument();
    expect(screen.getByText('만들지 않았습니다')).toBeInTheDocument();
    expect(api.install).toHaveBeenCalledWith({
      userInfo: { id: 'admin', name: '관리자', email: 'admin@varsql.test', pw: 'admin123', confirmPw: 'admin123', lang: 'ko' },
      appInfo: { charset: 'UTF-8', fileRetentionPeriod: 30, dataPath: 'C:/varsql-home', useTestDb: 'N', useOtp: 'N' },
      dbInfo: { type: 'h2', pw: 'h2pw1', confirmPw: 'h2pw1' },
    });
  });

  it('드라이버가 없는 메타 DB 는 jar 를 올리면 바로 고를 수 있다', async () => {
    const cubrid = { type: 'cubrid', label: 'CUBRID', embedded: false, urlExample: 'jdbc:cubrid:localhost:33000:varsql:::', driverClass: 'cubrid.jdbc.driver.CUBRIDDriver', driverAvailable: false };
    const h2 = { type: 'h2', label: 'H2 (내장)', embedded: true, urlExample: null, driverClass: 'org.h2.Driver', driverAvailable: true };
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false, dbTypes: [h2, cubrid] });
    renderSetup();

    await userEvent.click(await screen.findByRole('button', { name: '설치 시작' }));
    await userEvent.type(fieldByLabel('이메일'), 'admin@varsql.test');
    await userEvent.type(fieldByLabel('비밀번호'), 'admin123');
    await userEvent.type(fieldByLabel('비밀번호 확인'), 'admin123');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.selectOptions(fieldByLabel('메타 DB 유형'), 'cubrid');

    // 파일을 고르지 않으면 올리지 않는다
    await userEvent.click(screen.getByRole('button', { name: '드라이버 올리기' }));
    expect(screen.getByRole('alert')).toHaveTextContent('올릴 jar 파일을 고르세요.');
    expect(api.uploadDriver).not.toHaveBeenCalled();

    // 서버가 받지 않으면 그 이유를 보여 준다
    const jar = new File(['jar'], 'cubrid-jdbc.jar', { type: 'application/java-archive' });
    await userEvent.upload(screen.getByLabelText('JDBC 드라이버 jar 파일'), jar);
    api.uploadDriver.mockRejectedValueOnce(new Error('jdbc driver class not found in the jar'));
    await userEvent.click(screen.getByRole('button', { name: '드라이버 올리기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('jdbc driver class not found in the jar');

    // 올리면 드라이버가 있는 것으로 바뀐다
    api.uploadDriver.mockResolvedValueOnce([h2, { ...cubrid, driverAvailable: true }]);
    await userEvent.click(screen.getByRole('button', { name: '드라이버 올리기' }));
    expect(await screen.findByText('CUBRID JDBC 드라이버를 올렸습니다. 이어서 설치할 수 있습니다.')).toBeInTheDocument();
    expect(api.uploadDriver).toHaveBeenLastCalledWith('cubrid', [jar]);
    expect(screen.queryByRole('button', { name: '드라이버 올리기' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'CUBRID' })).toBeInTheDocument();
  }, 20_000);

  it('메타 DB 를 다른 종류로 고르면 접속 정보를 받아 함께 보낸다', async () => {
    api.fetchSetupInfo.mockResolvedValue({
      installRoot: 'C:/varsql-home',
      isInstall: false,
      dbTypes: [
        { type: 'h2', label: 'H2 (내장)', embedded: true, urlExample: null, driverClass: 'org.h2.Driver', driverAvailable: true },
        { type: 'postgresql', label: 'PostgreSQL', embedded: false, urlExample: 'jdbc:postgresql://localhost:5432/varsql', driverClass: 'org.postgresql.Driver', driverAvailable: true },
        { type: 'cubrid', label: 'CUBRID', embedded: false, urlExample: 'jdbc:cubrid:localhost:33000:varsql:::', driverClass: 'cubrid.jdbc.driver.CUBRIDDriver', driverAvailable: false },
      ],
    });
    api.install.mockResolvedValue(undefined);
    renderSetup();

    await userEvent.click(await screen.findByRole('button', { name: '설치 시작' }));
    await userEvent.type(fieldByLabel('이메일'), 'admin@varsql.test');
    await userEvent.type(fieldByLabel('비밀번호'), 'admin123');
    await userEvent.type(fieldByLabel('비밀번호 확인'), 'admin123');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 기본은 H2 이고 접속 정보(주소 · 계정)를 묻지 않는다
    expect(fieldByLabel('메타 DB 유형')).toHaveValue('h2');
    expect(screen.queryByText('JDBC URL')).not.toBeInTheDocument();

    // 드라이버가 없는 종류는 넘어가지 않는다
    await userEvent.selectOptions(fieldByLabel('메타 DB 유형'), 'cubrid');
    // 드라이버를 받아 추가하라는 안내가 나온다
    expect(screen.getByText(/CUBRID JDBC 드라이버가 서버에 없습니다/)).toBeInTheDocument();
    expect(screen.getByText(/app 폴더\(varsql.war 와 같은 곳\)/)).toBeInTheDocument();
    expect(screen.getByText(/cubrid\.jdbc\.driver\.CUBRIDDriver/)).toBeInTheDocument();
    await userEvent.type(fieldByLabel('DB 계정'), 'varsql');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('메타 DB 유형')).toHaveAttribute('aria-invalid', 'true');

    // 종류를 바꾸면 주소가 그 종류의 예시로 바뀐다. 종류와 맞지 않는 주소는 넘어가지 않는다
    await userEvent.selectOptions(fieldByLabel('메타 DB 유형'), 'postgresql');
    expect(fieldByLabel('JDBC URL')).toHaveValue('jdbc:postgresql://localhost:5432/varsql');
    expect(screen.getByText('PostgreSQL JDBC 드라이버가 서버에 있습니다.')).toBeInTheDocument();
    await userEvent.clear(fieldByLabel('JDBC URL'));
    await userEvent.type(fieldByLabel('JDBC URL'), 'jdbc:h2:mem:x');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(fieldByLabel('JDBC URL')).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(fieldByLabel('JDBC URL'));
    await userEvent.type(fieldByLabel('JDBC URL'), 'jdbc:postgresql://db:5432/varsql');
    await userEvent.type(fieldByLabel('DB 비밀번호'), 'dbpw');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByText('jdbc:postgresql://db:5432/varsql')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '설치' }));
    expect(await screen.findByRole('heading', { name: '설치 완료' })).toBeInTheDocument();
    expect(api.install).toHaveBeenCalledWith(expect.objectContaining({
      dbInfo: { type: 'postgresql', url: 'jdbc:postgresql://db:5432/varsql', username: 'varsql', pw: 'dbpw' },
    }));
  // 입력이 많아 단독으로 3초쯤 걸린다. 전체 실행 중에는 기본 5초를 넘길 수 있다
  }, 20_000);

  it('입력을 벗어나면 그 항목을 검사하고, 비밀번호를 볼 수 있다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    renderSetup();
    await userEvent.click(await screen.findByRole('button', { name: '설치 시작' }));

    await userEvent.type(fieldByLabel('이메일'), 'not-email');
    await userEvent.tab();
    expect(fieldByLabel('이메일')).toHaveAttribute('aria-invalid', 'true');
    // 고치기 시작하면 오류 표시를 지운다
    await userEvent.type(fieldByLabel('이메일'), '@varsql.test');
    expect(fieldByLabel('이메일')).toHaveAttribute('aria-invalid', 'false');

    await userEvent.type(fieldByLabel('비밀번호'), 'admin123');
    expect(fieldByLabel('비밀번호')).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getAllByRole('button', { name: '비밀번호 보기' })[0]);
    expect(fieldByLabel('비밀번호')).toHaveAttribute('type', 'text');
    expect(fieldByLabel('비밀번호 확인')).toHaveAttribute('type', 'text');
  });

  it('추가 인증(OTP)을 사용으로 고르면 안내를 보여 주고 설치 값으로 보낸다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    api.install.mockResolvedValue(undefined);
    renderSetup();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    await userEvent.click(screen.getByLabelText('사용'));
    expect(screen.getByRole('status')).toHaveTextContent('모든 사용자가 처음 로그인할 때 인증 앱을 등록해야 합니다.');
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    // 확인 단계에서 고친다 → 로그인 보안 단계로 돌아간다
    await userEvent.click(screen.getByRole('button', { name: '로그인 보안 수정' }));
    expect(screen.getByLabelText('사용')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    await userEvent.click(screen.getByRole('button', { name: '설치' }));
    expect(await screen.findByRole('heading', { name: '설치 완료' })).toBeInTheDocument();
    expect(screen.getByText(/처음 로그인할 때 휴대폰 인증 앱/)).toBeInTheDocument();
    expect(api.install).toHaveBeenCalledWith(expect.objectContaining({
      appInfo: { charset: 'UTF-8', fileRetentionPeriod: 30, dataPath: 'C:/varsql-home', useTestDb: 'Y', useOtp: 'Y' },
    }));
  });

  it('확인 단계에서 수정으로 돌아가고 단계 목록으로 다시 온다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    renderSetup();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    await userEvent.click(screen.getByRole('button', { name: '사이트 설정 수정' }));
    expect(fieldByLabel('데이터 경로')).toBeInTheDocument();

    // 값이 틀리면 단계 목록으로도 앞 단계로 가지 못한다
    await userEvent.clear(fieldByLabel('데이터 경로'));
    const steps = within(screen.getByRole('list', { name: '설치 단계' }));
    await userEvent.click(steps.getByRole('button', { name: /설치/ }));
    expect(fieldByLabel('데이터 경로')).toHaveAttribute('aria-invalid', 'true');

    await userEvent.type(fieldByLabel('데이터 경로'), 'D:/data');
    await userEvent.click(steps.getByRole('button', { name: /설치/ }));
    expect(screen.getByText('D:/data')).toBeInTheDocument();
    // 입력한 값은 그대로 남는다
    await userEvent.click(steps.getByRole('button', { name: /관리자 계정/ }));
    expect(fieldByLabel('이메일')).toHaveValue('admin@varsql.test');
  });

  it('진행률은 진행 중인 단계를 절반으로 계산한다', () => {
    expect(progressPercent(null, 4)).toBe(0);
    expect(progressPercent({ state: 'RUNNING', step: 0, total: 4, stage: null }, 4)).toBe(0);
    expect(progressPercent({ state: 'RUNNING', step: 1, total: 4, stage: 'CONFIG' }, 4)).toBe(13);
    expect(progressPercent({ state: 'RUNNING', step: 4, total: 4, stage: 'TEST_DB' }, 4)).toBe(88);
    expect(progressPercent({ state: 'DONE', step: 4, total: 4, stage: 'TEST_DB' }, 4)).toBe(100);
  });

  it('설치하는 동안 진행 상태를 보여 준다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: false });
    api.fetchInstallProgress.mockResolvedValue({ state: 'RUNNING', step: 2, total: 4, stage: 'META_DB' });
    let finish: () => void = () => {};
    api.install.mockReturnValue(new Promise<void>((resolve) => {
      finish = resolve;
    }));
    renderSetup();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await userEvent.click(screen.getByRole('button', { name: '설치' }));

    const bar = await screen.findByRole('progressbar', { name: '설치 진행 상태' });
    await waitFor(() => expect(bar).toHaveAttribute('aria-valuenow', '38'));
    expect(screen.getByText('메타 DB 만들기').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('예제 DB 만들기')).toBeInTheDocument();
    // 설치하는 동안에는 확인 목록을 감추고 이동을 막는다
    expect(screen.queryByRole('button', { name: '사이트 설정 수정' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '이전' })).toBeDisabled();

    finish();
    expect(await screen.findByRole('heading', { name: '설치 완료' })).toBeInTheDocument();
  });

  it('설치 후 다시 시작했는지 확인한다', async () => {
    api.fetchSetupInfo.mockResolvedValue({ installRoot: 'C:/varsql-home', isInstall: true });
    api.checkRestart.mockResolvedValueOnce('waiting').mockResolvedValueOnce('installed');
    renderSetup();

    // 설정 파일만 있고 다시 시작하지 않은 서버: 입력 내용 없이 안내만 보여 준다
    expect(await screen.findByRole('heading', { name: '설치 완료' })).toBeInTheDocument();
    expect(screen.getByText('설치할 때 만든 관리자 계정으로 로그인합니다.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '로그인 화면으로' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '다시 시작 확인' }));
    expect(await screen.findByText(/아직 다시 시작되지 않았습니다/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '다시 시작 확인' }));
    expect(await screen.findByText(/서버가 다시 시작되었습니다/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그인 화면으로' })).toBeInTheDocument();
  });
});
