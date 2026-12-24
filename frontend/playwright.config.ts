import { resolve } from 'node:path';
import process from 'node:process';
import { defineConfig } from '@playwright/test';

/**
 * 화면 전수 입력 테스트(Playwright). 실제 백엔드에 붙여 화면에 직접 입력하고, 저장된 값을 API 로 다시 읽어 대조한다.
 * pnpm test(vitest)에는 들어가지 않는다. 실행: pnpm e2e  (일부만: pnpm e2e tests/e2e/manager-glossary.spec.ts)
 *
 * 환경
 *   VARSQL_E2E_ORIGIN : 화면 주소(기본 http://127.0.0.1:5336). 개발용 설치 경로로 띄운 테스트 서버에만 붙인다(사용자 데이터가 있는 서버 금지)
 *   VARSQL_IT_STATE   : 테스트 계정 / id 상태 파일(연동 테스트 00-setup 이 만든다). 계정 값은 저장소에 넣지 않는다
 * 브라우저는 내려받지 않고 설치된 Chrome 을 쓴다(channel: 'chrome').
 */
const origin = process.env.VARSQL_E2E_ORIGIN ?? 'http://127.0.0.1:5336';
// 결과(세션 / 추적 / 보고서)는 frontend 밖에 둔다. 안에 두면 vite 개발 서버가 파일 변경으로 보고 화면을 계속 새로 고친다
export const OUT_DIR = process.env.VARSQL_E2E_OUT ?? resolve(import.meta.dirname, '../backend/build/e2e');

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: resolve(OUT_DIR, 'results'),
  globalSetup: resolve(import.meta.dirname, 'tests/e2e/global-setup.ts'),
  // 같은 서버의 데이터를 쓰므로 순서대로 하나씩
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: resolve(OUT_DIR, 'report.json') }]],
  use: {
    baseURL: `${origin}/varsql/app/`,
    channel: 'chrome',
    locale: 'ko-KR',
    viewport: { width: 1440, height: 900 },
    storageState: resolve(OUT_DIR, 'admin.json'),
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
});
