// 임시 사본에서 빌드 / 테스트를 실행한다. frontend 의 dist 와 작업 트리를 건드리지 않는다.
//   node harness/scripts/temp-build.mjs [--keep] [-- <package.json 스크립트 이름 | 명령...>]
//   예) node harness/scripts/temp-build.mjs                  (기본: build 스크립트 = tsc -b && vite build)
//       node harness/scripts/temp-build.mjs -- test
//       node harness/scripts/temp-build.mjs -- vite build --mode production
//
// 왜 필요한가
//  - backend 의 bootWar 는 frontend/dist 를 war 에 넣는다. 확인용 빌드가 dist 를 바꾸면 다음 war 에 의도하지 않은 결과가 들어간다.
//
// 동작 (ui-common-harness 의 temp-build.mjs 와 같은 방식)
//  1. frontend 를 임시 폴더로 복사한다 (node_modules, dist, coverage, .git 제외)
//  2. node_modules 는 복사하지 않고 연결한다 (Windows junction, 그 외 디렉터리 심볼릭 링크)
//  3. **pnpm / npm / yarn 을 부르지 않는다.** pnpm 12 는 scripts 를 실행하기 전에 node_modules 를 그 폴더 기준으로 다시 연결하는데,
//     연결된 원본 node_modules 의 링크가 임시 경로로 바뀌어 임시 폴더를 지우면 원본이 깨진다 (2026-12-22 실제 발생).
//     그래서 package.json 의 스크립트 본문을 node_modules/.bin 을 PATH 앞에 두고 직접 실행한다.
//  4. tsconfig 의 tsBuildInfoFile 을 사본 안으로 돌린다 (원본 node_modules/.tmp 를 덮어쓰지 않게)
//  5. 앱 버전(VARSQL_BASE_VERSION)을 원본 backend/gradle/libs.versions.toml 에서 읽어 넘긴다 (사본에는 ../backend 가 없다)
//  6. 실행 전후 node_modules/.modules.yaml 을 비교해 원본 node_modules 가 바뀌었으면 알린다
//  7. dist 요약을 보여 주고, --keep 이 없으면 링크를 끊고 임시 폴더를 지운다
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { projectRoot, readAppVersion, readJson, readText } from './lib/common.mjs';

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const opts = sep >= 0 ? argv.slice(0, sep) : argv;
const args = sep >= 0 ? argv.slice(sep + 1) : ['build'];
const keep = opts.includes('--keep');

if (args.length === 0) {
  console.error('사용법: node harness/scripts/temp-build.mjs [--keep] [-- <스크립트 이름 | 명령...>]');
  process.exit(1);
}

// 스크립트 이름이면 본문으로 바꾼다. 패키지 관리자를 부르는 명령은 거부한다.
const scripts = readJson(join(projectRoot, 'package.json'))?.scripts ?? {};
const PM = /(^|[\s;&|])(pnpm|npm|npx|yarn|corepack)(\s|$)/;
let commandLine;
if (args.length === 1 && scripts[args[0]]) {
  commandLine = scripts[args[0]];
} else if (/^(pnpm|npm|yarn)$/.test(args[0])) {
  console.error(`패키지 관리자를 거치지 않고 스크립트 이름이나 도구 명령을 직접 준다. 예) -- build, -- vite build (받은 명령: ${args.join(' ')})`);
  process.exit(1);
} else {
  commandLine = args.join(' ');
}
if (PM.test(commandLine)) {
  console.error(`패키지 관리자를 부르는 명령은 임시 사본에서 실행하지 않습니다 (원본 node_modules 가 다시 연결된다): ${commandLine}`);
  process.exit(1);
}
if (/\b(publish|login|adduser)\b/.test(commandLine)) {
  console.error('배포 / 계정 관련 명령은 실행하지 않습니다.');
  process.exit(1);
}

const nmSource = join(projectRoot, 'node_modules');
if (!existsSync(nmSource)) {
  console.error(`node_modules 가 없습니다: ${nmSource} (pnpm install 은 사용자 확인 후)`);
  process.exit(1);
}
const modulesYaml = join(nmSource, '.modules.yaml');
const modulesBefore = readText(modulesYaml);

const EXCLUDE = new Set(['node_modules', 'dist', '.git', 'coverage']);
const tmp = mkdtempSync(join(tmpdir(), 'varsql-frontend-'));
cpSync(projectRoot, tmp, { recursive: true, filter: (p) => !EXCLUDE.has(p.replace(/\\/g, '/').split('/').pop()) });
symlinkSync(nmSource, join(tmp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');

// tsc -b 의 증분 정보가 연결된 원본 node_modules/.tmp 에 쓰이지 않게 한다
for (const f of readdirSync(tmp).filter((x) => /^tsconfig.*\.json$/.test(x))) {
  const text = readFileSync(join(tmp, f), 'utf8');
  if (text.includes('./node_modules/.tmp/')) writeFileSync(join(tmp, f), text.replaceAll('./node_modules/.tmp/', './.tsbuild-tmp/'));
}

const appVersion = process.env.VARSQL_BASE_VERSION || readAppVersion();
console.log(`[temp-build] ${projectRoot} → ${tmp}${appVersion ? `  (VARSQL_BASE_VERSION=${appVersion})` : ''}`);
console.log(`[temp-build] $ ${commandLine}\n`);
// 실행 중인 Node.js 와 node_modules/.bin 을 PATH 앞에 둔다. 버전 관리자나 개인 설치 경로를 가정하지 않는다.
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
const env = {
  ...process.env,
  [pathKey]: [join(tmp, 'node_modules/.bin'), dirname(process.execPath), process.env[pathKey] ?? ''].join(delimiter),
  VARSQL_BASE_VERSION: appVersion,
};
const r = spawnSync(commandLine, { cwd: tmp, env, stdio: 'inherit', shell: true });
if (r.error) console.error(`[temp-build] 명령 실행 실패: ${r.error.message}`);

const dist = join(tmp, 'dist');
if (existsSync(dist)) {
  const assets = existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')).map((f) => ({ f: `assets/${f}`, s: statSync(join(dist, 'assets', f)) })) : [];
  const files = [...readdirSync(dist).map((f) => ({ f, s: statSync(join(dist, f)) })).filter((x) => x.s.isFile()), ...assets];
  const total = files.reduce((n, x) => n + x.s.size, 0);
  console.log(`\n[temp-build] dist ${files.length}개 파일, ${(total / 1024 / 1024).toFixed(1)}MB (큰 순 10개)`);
  files
    .sort((a, b) => b.s.size - a.s.size)
    .slice(0, 10)
    .forEach(({ f, s }) => console.log(`  ${f}  ${(s.size / 1024).toFixed(1)}KB`));
}
console.log(`\n[temp-build] 종료 코드 ${r.status}`);

const modulesChanged = readText(modulesYaml) !== modulesBefore;
if (modulesChanged) {
  console.error('[temp-build] 경고: 원본 node_modules/.modules.yaml 이 바뀌었습니다. 링크가 임시 경로를 가리키면 임시 폴더를 지우는 순간 깨집니다.');
  console.error('[temp-build] 임시 폴더를 남깁니다. 사용자에게 알리고 frontend 에서 pnpm install --frozen-lockfile --offline 으로 다시 연결한다.');
}

if (keep || modulesChanged) {
  console.log(`[temp-build] 임시 폴더를 남겼습니다: ${tmp} (node_modules 는 링크이므로 링크만 끊고 지운다)`);
} else {
  try {
    // 링크만 제거한다. 연결된 원본 node_modules 는 지우지 않는다.
    if (process.platform === 'win32') rmdirSync(join(tmp, 'node_modules'));
    else unlinkSync(join(tmp, 'node_modules'));
    rmSync(tmp, { recursive: true, force: true });
  } catch (e) {
    console.log(`[temp-build] 임시 폴더 정리 실패: ${tmp} (${e.message})`);
  }
}
process.exit(modulesChanged ? 3 : (r.status ?? 1));
