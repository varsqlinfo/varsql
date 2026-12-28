import { ApiError, ResultCode } from '@/http/api-result';
import { request } from '@/http/axios';

export interface SetupInfo {
  /** 설치 경로(com.varsql.resource.root) */
  installRoot: string;
  /** 설정 파일이 이미 있는지 */
  isInstall: boolean;
  /** 고를 수 있는 메타 DB 종류. 첫 번째(H2)가 기본 */
  dbTypes?: SetupDbType[];
}

/** 메타 DB 종류(SetupDatabaseType) */
export interface SetupDbType {
  type: string;
  label: string;
  /** 서버에 내장된 DB(H2). 접속 정보를 묻지 않는다 */
  embedded: boolean;
  urlExample: string | null;
  driverClass: string;
  /** JDBC 드라이버가 서버 클래스 경로에 있는지 */
  driverAvailable: boolean;
}

export interface SetupConfig {
  /** lang: 설치 화면에서 고른 언어. 관리자 계정의 기본 언어가 된다 */
  userInfo: { id: string; name: string; email: string; pw: string; confirmPw: string; lang?: string };
  /**
   * AI 기본 데이터(Provider, Model 목록)는 묻지 않고 항상 넣는다(useAiData 를 보내지 않음).
   * useOtp: 로그인 추가 인증(OTP) 사용 여부. Y 일 때만 켠다(설정 파일의 varsql.login.otp.enabled)
   */
  appInfo: { charset: string; fileRetentionPeriod: number; dataPath: string; useTestDb: 'Y' | 'N'; useOtp: 'Y' | 'N' };
  /** H2 는 type 과 새로 정할 비밀번호(pw, confirmPw)를 보낸다. 다른 DB 는 접속 정보를 함께 보낸다 */
  dbInfo: { type: string; url?: string; username?: string; pw?: string; confirmPw?: string };
}

/** 설치 진행 단계(AppSetupService.STAGE_*) */
export type InstallStage = 'CONFIG' | 'META_DB' | 'ADMIN' | 'TEST_DB';

/** 설치 진행 상태. step 은 1부터, 시작 전에는 0 */
export interface InstallProgress {
  state: 'READY' | 'RUNNING' | 'DONE' | 'FAILED';
  step: number;
  total: number;
  stage: InstallStage | null;
}

/** 설치 후 서버 상태. installed: 다시 시작해 설치 API 가 없어짐, waiting: 아직 설치 모드, down: 응답 없음 */
export type RestartState = 'installed' | 'waiting' | 'down';

/** 설치 정보. 설치가 끝난 서버에는 이 API 가 없다(AppSetupController 조건부 등록) */
export async function fetchSetupInfo(): Promise<SetupInfo> {
  const result = await request({ url: '/setup', method: 'get' });
  return result.item as SetupInfo;
}

/** 설치(JSON body). 끝나면 서버를 다시 시작해야 한다 */
export async function install(config: SetupConfig): Promise<void> {
  await request({ url: '/setup/install', method: 'post', data: config });
}

/**
 * 메타 DB 의 JDBC 드라이버 jar 올리기(multipart). 고른 DB 의 드라이버가 들어 있는 jar 만 받는다.
 * 올리면 서버를 다시 시작하지 않고 설치할 수 있다. 바뀐 DB 종류 목록을 돌려준다
 */
export async function uploadDriver(type: string, files: File[]): Promise<SetupDbType[]> {
  const form = new FormData();
  form.append('type', type);
  files.forEach((file) => form.append('file', file, file.name));
  const result = await request({ url: '/setup/driver', method: 'post', data: form });
  return ((result.item as { dbTypes?: SetupDbType[] } | null)?.dbTypes) ?? [];
}

/** 설치 진행 상태. 설치 요청이 끝날 때까지 화면이 주기적으로 읽는다 */
export async function fetchInstallProgress(): Promise<InstallProgress> {
  const result = await request({ url: '/setup/install/progress', method: 'get' });
  return result.item as InstallProgress;
}

/** 설치 뒤 서버를 다시 시작했는지 확인한다. 설치 API 가 응답하면 아직 다시 시작하지 않은 것이다 */
export async function checkRestart(): Promise<RestartState> {
  try {
    await fetchSetupInfo();
    return 'waiting';
  } catch (e) {
    // 설치된 서버는 설치 API 가 없어 로그인 필요(401) 또는 없음(404)으로 답한다.
    // 그 밖의 오류(응답 없음, 프록시의 502 / 503 등)는 아직 시작하는 중으로 본다
    return e instanceof ApiError && (e.isAuthError || e.resultCode === ResultCode.NOT_FOUND) ? 'installed' : 'down';
  }
}
