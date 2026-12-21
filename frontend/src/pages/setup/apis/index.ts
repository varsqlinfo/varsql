import { request } from '@/http/axios';

export interface SetupInfo {
  /** 설치 경로(com.varsql.resource.root) */
  installRoot: string;
  /** 설정 파일이 이미 있는지 */
  isInstall: boolean;
}

export interface SetupConfig {
  userInfo: { id: string; name: string; email: string; pw: string; confirmPw: string };
  appInfo: { charset: string; fileRetentionPeriod: number; dataPath: string; useTestDb: 'Y' | 'N' };
  dbInfo: { type: string };
}

/** 설치 정보. 설치가 끝난 서버에는 이 API 가 없다(AppSetupController 조건부 등록) */
export async function fetchSetupInfo(): Promise<SetupInfo> {
  const result = await request({ url: '/setup', method: 'get' });
  return result.item as SetupInfo;
}

/** 설치(JSON body). 끝나면 서버를 다시 시작해야 한다 */
export async function install(config: SetupConfig): Promise<void> {
  await request({ url: '/setup/install', method: 'post', data: config });
}
