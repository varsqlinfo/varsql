import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
// 연동 테스트 실행기: 파일을 이름 순서대로 하나씩 돌린다(로그인 세션이 파일마다 다르다).
// 사용: node tests/integration/run.mjs [파일 이름 일부 ...]
// 환경: VARSQL_IT_ORIGIN(서버, 기본 http://127.0.0.1:12348), VARSQL_IT_HOME(서버 설치 경로), VARSQL_IT_STATE(계정 / id 상태 파일)
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = process.env.VARSQL_IT_OUT ?? resolve(here, '.out');
mkdirSync(out, { recursive: true });
const filters = process.argv.slice(2);
const files = readdirSync(here).filter((name) => name.endsWith('.it.ts')).sort().filter((name) => filters.length === 0 || filters.some((filter) => name.includes(filter)));
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, [resolve(root, 'node_modules/vitest/vitest.mjs'), 'run', '-c', 'tests/integration/vitest.config.ts', `tests/integration/${file}`], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VARSQL_IT_OUT: out },
  });
  if (result.status !== 0) failed += 1;
}
process.stdout.write(`\n[integration] 파일 ${files.length}개, 실패 ${failed}개\n`);
process.exit(failed > 0 ? 1 : 0);
