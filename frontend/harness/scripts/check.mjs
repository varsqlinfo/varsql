// frontend 점검: 파일을 쓰지 않고 오류 / 경고 / 정보를 보고한다. 오류가 있으면 종료 코드 1.
//   node harness/scripts/check.mjs [--json]
//
// 점검 항목
//  - 충돌 표시(<<<<<<< / >>>>>>>) 잔존
//  - 소스 금지 패턴: @ts-ignore 류, var 선언(오류) / console.log, any, 허용 목록 밖 dangerouslySetInnerHTML(경고)
//  - 줄바꿈: 이 프로젝트는 LF. CRLF 파일(경고)
//  - vendor tgz: package.json 과 pnpm-workspace.yaml overrides 가 같은 파일을 가리키는지, 파일이 있는지, 설치된 버전과 같은지
//  - 도구 설치(vite, vitest, eslint, typescript …), Node 버전(engines)
//  - .env 경로 값의 일관성, 다국어 사전(en / ja / zh) 키 일치
//  - 미커밋 변경, dist 가 소스보다 오래되었는지(war 에 들어가는 결과물)
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { exists, git, projectRoot, readJson, readText, rel, walk } from './lib/common.mjs';

const asJson = process.argv.includes('--json');
const baseline = readJson(join(projectRoot, 'harness/baseline.json'));
const results = { error: [], warn: [], info: [] };
const add = (level, item, detail = '') => results[level].push({ item, detail });

const TEXT_EXT = /\.(ts|tsx|js|mjs|cjs|json|css|md|html|yaml|yml)$/;
const CODE_EXT = /\.(ts|tsx)$/;
const scanDirs = ['src', 'tests', 'harness', '.claude'].map((d) => join(projectRoot, d));
const rootFiles = readdirSync(projectRoot)
  .filter((f) => TEXT_EXT.test(f) || f.startsWith('.env'))
  .map((f) => join(projectRoot, f))
  .filter((f) => statSync(f).isFile());
const textFiles = [...rootFiles, ...scanDirs.flatMap((d) => walk(d, (p) => TEXT_EXT.test(p)))];

// 1. 충돌 표시 / 줄바꿈
const conflict = [];
const crlf = [];
for (const f of textFiles) {
  const text = readText(f) ?? '';
  if (/^(<{7}|>{7})( |$)/m.test(text)) conflict.push(rel(f));
  if (text.includes('\r\n') && !f.endsWith('.lock')) crlf.push(rel(f));
}
if (conflict.length) add('error', `충돌 표시 ${conflict.length}개 파일`, conflict.join(', '));
if (crlf.length) add('warn', `CRLF 줄바꿈 ${crlf.length}개 파일 (이 프로젝트는 LF)`, crlf.slice(0, 10).join(', '));

// 2. 소스 금지 패턴
const srcFiles = walk(join(projectRoot, 'src'), (p) => CODE_EXT.test(p) && !p.endsWith('.d.ts'));
const testFiles = walk(join(projectRoot, 'tests'), (p) => CODE_EXT.test(p));
const hits = (files, re) =>
  files.flatMap((f) =>
    (readText(f) ?? '').split('\n').flatMap((line, i) => (re.test(line) ? [`${rel(f)}:${i + 1}`] : [])));
const tsIgnore = hits([...srcFiles, ...testFiles], /@ts-(ignore|nocheck|expect-error)/);
if (tsIgnore.length) add('error', `@ts-ignore / @ts-nocheck / @ts-expect-error ${tsIgnore.length}곳`, tsIgnore.join(', '));
const varDecl = hits([...srcFiles, ...testFiles], /^\s*(export\s+)?var\s+[\w$[{]/);
if (varDecl.length) add('error', `var 선언 ${varDecl.length}곳`, varDecl.join(', '));
const consoleLog = hits(srcFiles, /\bconsole\.log\(/);
if (consoleLog.length) add('warn', `src 의 console.log ${consoleLog.length}곳`, consoleLog.join(', '));
const anyType = hits(srcFiles, /(:\s*any\b|\bas\s+any\b|<any>)/);
if (anyType.length) add('warn', `any 타입 ${anyType.length}곳`, anyType.join(', '));
const allowHtml = new Set((baseline?.htmlInjectionAllow ?? []).map((x) => x.file));
const html = srcFiles.filter((f) => (readText(f) ?? '').includes('dangerouslySetInnerHTML')).map(rel);
const htmlNew = html.filter((f) => !allowHtml.has(f));
if (htmlNew.length) add('warn', `허용 목록 밖 dangerouslySetInnerHTML ${htmlNew.length}개 파일 (DOMPurify 정제 확인 후 harness/baseline.json 에 이유와 함께 등록)`, htmlNew.join(', '));
const ignored = hits(srcFiles, /eslint-disable(?!.*--)/);
if (ignored.length) add('info', `이유 없는 eslint-disable ${ignored.length}곳 (-- 뒤에 이유를 적는다)`, ignored.join(', '));

// 3. vendor tgz
const pkg = readJson(join(projectRoot, 'package.json')) ?? {};
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const workspace = readText(join(projectRoot, 'pnpm-workspace.yaml')) ?? '';
const overrides = Object.fromEntries([...workspace.matchAll(/^\s+"?([@\w/.-]+)"?\s*:\s*"?(file:[^"\s]+)"?/gm)].map((m) => [m[1], m[2]]));
const fileDeps = Object.entries(deps).filter(([, v]) => String(v).startsWith('file:'));
const referenced = new Set();
for (const [name, spec] of [...fileDeps, ...Object.entries(overrides)]) {
  const path = spec.slice('file:'.length);
  referenced.add(path.replace(/^\.\//, ''));
  if (!exists(projectRoot, path)) add('error', `${name}: ${path} 파일이 없음`);
}
for (const [name, spec] of Object.entries(overrides)) {
  if (deps[name] && deps[name] !== spec) add('error', `${name}: package.json(${deps[name]}) 과 pnpm-workspace.yaml overrides(${spec}) 가 다름`);
}
for (const [name, spec] of fileDeps) {
  const want = /-(\d+\.\d+\.\d+[\w.-]*)\.tgz$/.exec(spec)?.[1];
  const installed = readJson(join(projectRoot, 'node_modules', name, 'package.json'))?.version;
  if (!installed) add('error', `${name}: 설치되지 않음 (pnpm install 필요 — 사용자 확인 후)`);
  else if (want && installed !== want) add('warn', `${name}: 설치 ${installed} ≠ 선언 ${want} (vendor 를 바꾼 뒤 pnpm install 을 하지 않음)`);
}
const vendorDir = join(projectRoot, 'vendor');
const unused = exists(vendorDir) ? readdirSync(vendorDir).filter((f) => f.endsWith('.tgz') && !referenced.has(`vendor/${f}`)) : [];
if (unused.length) add('info', `쓰이지 않는 vendor tgz ${unused.length}개 (이전 버전. 삭제는 사용자 요청 시)`, unused.join(', '));

// 4. 도구 · Node
const missingTools = (baseline?.requiredTools ?? []).filter((t) => !exists(projectRoot, 'node_modules', t, 'package.json'));
if (missingTools.length) add('error', `설치되지 않은 도구: ${missingTools.join(', ')} (pnpm install 필요 — 사용자 확인 후)`);
const [major, minor] = process.versions.node.split('.').map(Number);
const nodeOk = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22;
if (!nodeOk) add('warn', `Node ${process.versions.node} 이 engines(${pkg.engines?.node}) 범위 밖`);

// 5. .env 경로
const env = Object.fromEntries(
  [...(readText(join(projectRoot, '.env')) ?? '').matchAll(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/gm)].map((m) => [m[1], m[2]]),
);
const missingEnv = (baseline?.envKeys ?? []).filter((k) => !env[k]);
if (missingEnv.length) add('error', `.env 에 없는 값: ${missingEnv.join(', ')}`);
else {
  const ctx = env.VITE_CONTEXT_PATH.replace(/\/+$/, '');
  if (env.VITE_BASE_URL !== `${ctx}/api`) add('warn', `.env VITE_BASE_URL(${env.VITE_BASE_URL}) 이 ${ctx}/api 가 아님`);
  if (env.VITE_PUBLIC_PATH !== `${ctx}/app/`) add('warn', `.env VITE_PUBLIC_PATH(${env.VITE_PUBLIC_PATH}) 이 ${ctx}/app/ 이 아님 (백엔드는 {컨텍스트}/app/** 로 제공)`);
}

// 6. 다국어 사전
const dicts = (baseline?.locales ?? []).map((l) => [l, readJson(join(projectRoot, `src/common/i18n/locales/${l}.json`))]);
const broken = dicts.filter(([, d]) => !d).map(([l]) => l);
if (broken.length) add('error', `다국어 사전을 읽을 수 없음: ${broken.join(', ')}`);
else if (dicts.length) {
  const [baseLang, baseDict] = dicts[0];
  const keys = new Set(Object.keys(baseDict));
  for (const [lang, dict] of dicts.slice(1)) {
    const only = Object.keys(dict).filter((k) => !keys.has(k));
    const lack = [...keys].filter((k) => !(k in dict));
    if (only.length || lack.length) add('error', `다국어 사전 키 불일치 ${baseLang}↔${lang}: ${lang} 에 없음 ${lack.length}, ${lang} 에만 있음 ${only.length}`, [...lack, ...only].slice(0, 5).join(' | '));
  }
  add('info', `다국어 사전 키 ${keys.size}개 (${dicts.map(([l]) => l).join(', ')}). 소스 t() 원문 누락은 pnpm test 의 i18n 테스트가 확인`);
}

// 7. git · dist
const status = git(projectRoot, 'status', '--short', '--', '.');
const branch = git(projectRoot, 'rev-parse', '--abbrev-ref', 'HEAD');
const changed = status ? status.split('\n') : [];
if (changed.length) add('warn', `미커밋 변경 ${changed.length}개 (브랜치 ${branch}). 내가 만든 변경이 아니면 건드리지 않는다`, changed.slice(0, 15).join(' / '));
else add('info', `작업 트리 깨끗함 (브랜치 ${branch})`);
const distIndex = join(projectRoot, 'dist/index.html');
if (exists(distIndex)) {
  const newest = Math.max(...srcFiles.map((f) => statSync(f).mtimeMs));
  if (newest > statSync(distIndex).mtimeMs) add('info', 'dist 가 소스보다 오래됨. bootWar 는 frontend/dist 를 war 에 넣으므로 war 를 만들기 전에 pnpm build (또는 -PwithFrontend)');
} else add('info', 'dist 없음. bootWar 결과 war 에 React 화면이 빠진다 (-PwithFrontend 로 함께 빌드 가능)');

// 출력
if (asJson) {
  console.log(JSON.stringify(results, null, 2));
} else {
  const label = { error: '오류', warn: '경고', info: '정보' };
  console.log(`[check] ${pkg.name}@${pkg.version}  소스 ${srcFiles.length} · 테스트 ${testFiles.length}`);
  for (const level of ['error', 'warn', 'info']) {
    for (const { item, detail } of results[level]) console.log(`  ${label[level]}  ${item}${detail ? `\n        ${detail}` : ''}`);
  }
  console.log(`[check] 오류 ${results.error.length} · 경고 ${results.warn.length} · 정보 ${results.info.length}`);
}
process.exit(results.error.length ? 1 : 0);
