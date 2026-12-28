import { describe, expect, it } from 'vitest';
import * as setupApis from '@/pages/setup/apis';
import { note, readState, track } from './support';

const setup = track('pages/setup/apis', setupApis);

/* 설치 API. 설치가 끝난 서버에서는 설치 API 가 없어야 한다(checkRestart = installed) */
describe('설치', () => {
  it('설치 전: 설치 정보 / 진행 상태를 읽고 설치한다. 설치 후: 설치 API 가 없다', async () => {
    const restart = await setup.checkRestart();
    if (restart === 'installed') {
      note('pages/setup/apis#checkRestart', 'normal', '설치된 서버는 installed', true);
      return;
    }
    expect(restart).toBe('waiting');
    const info = await setup.fetchSetupInfo();
    expect(typeof info.installRoot).toBe('string');
    const before = await setup.fetchInstallProgress();
    expect(['READY', 'DONE']).toContain(before.state);
    if (info.isInstall) return;

    const account = readState().admin as { id: string; pw: string; name: string; email: string };
    await setup.install({
      userInfo: { id: account.id, name: account.name, email: account.email, pw: account.pw, confirmPw: account.pw },
      appInfo: { charset: 'UTF-8', fileRetentionPeriod: 30, dataPath: info.installRoot, useTestDb: 'Y', useOtp: 'N' },
      // 내장 DB 비밀번호는 테스트 관리자 계정의 값을 같이 쓴다(테스트 서버 전용)
      dbInfo: { type: 'h2', pw: account.pw, confirmPw: account.pw },
    });
    const after = await setup.fetchInstallProgress();
    expect(after.state).toBe('DONE');
    expect(after.step).toBe(after.total);
    note('pages/setup/apis#install', 'normal', '설치(예제 DB 포함) 후 진행 상태 DONE', true, `step ${after.step}/${after.total}`);
  });
});
