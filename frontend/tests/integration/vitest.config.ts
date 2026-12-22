import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * 실제 백엔드와 붙여 보는 연동 테스트 설정(pnpm test 에는 들어가지 않는다).
 * 실행: node tests/integration/run.mjs  (서버 주소는 VARSQL_IT_ORIGIN, 기본 http://127.0.0.1:12348)
 * happy-dom 의 주소를 서버와 같은 출처로 두어, 화면과 같이 쿠키(세션, CSRF)를 주고받는다.
 */
const root = resolve(import.meta.dirname, '../..');
const origin = process.env.VARSQL_IT_ORIGIN ?? 'http://127.0.0.1:12348';

export default defineConfig({
  root,
  resolve: { alias: { '@': resolve(root, 'src') } },
  test: {
    include: ['tests/integration/**/*.it.ts'],
    environment: 'happy-dom',
    environmentOptions: { happyDOM: { url: `${origin}/varsql/app/` } },
    setupFiles: ['tests/integration/setup.ts'],
    fileParallelism: false,
    testTimeout: 120000,
    hookTimeout: 120000,
  },
});
