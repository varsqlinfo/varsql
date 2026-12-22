// managed by varsql frontend harness (참고: ui-common-harness templates/hooks/style-check.mjs)
// Claude Code PostToolUse 훅: src / tests / harness / .claude 의 .ts·.tsx·.mjs 를 고치면 그 파일만 eslint 로 곧바로 확인한다.
//  - eslint 오류 → stderr 로 알리고 종료 코드 2 (Claude 에게 피드백)
//  - eslint 경고, 사전(en.json)에 없는 t() 원문 → additionalContext 로 알리기만 한다 (작업을 막지 않는다)
//  - eslint 가 설치되어 있지 않거나 실행할 수 없으면 안내만 하고 통과
// 빠른 확인일 뿐이므로 pnpm typecheck / pnpm test 를 대신하지 않는다.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 훅 위치(.claude/hooks) 기준으로 frontend 를 찾는다. CLAUDE_PROJECT_DIR 이 저장소 루트여도 동작한다.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0);
}
const file = input?.tool_input?.file_path;
if (!file) process.exit(0);
const rel = relative(root, resolve(file)).replace(/\\/g, '/');
if (rel.startsWith('..') || !/^(src|tests|harness|\.claude)\//.test(rel) || !/\.(ts|tsx|mjs)$/.test(rel) || rel.endsWith('.d.ts')) process.exit(0);

const notes = [];
const notify = () => {
  if (notes.length) {
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: notes.join('\n') } }));
  }
};

// 1. eslint (그 파일만)
let ESLint = null;
try {
  const entry = createRequire(join(root, 'package.json')).resolve('eslint');
  ({ ESLint } = await import(pathToFileURL(entry).href));
} catch {
  console.error('[hook] eslint 를 찾지 못해 빠른 확인을 건너뜁니다 (pnpm install 이 필요할 수 있음 — 사용자 확인 후).');
  process.exit(0);
}
let result = null;
try {
  [result] = await new ESLint({ cwd: root }).lintFiles([resolve(file)]);
} catch (e) {
  console.error(`[hook] eslint 실행 실패로 건너뜁니다: ${String(e.message).split('\n')[0]}`);
  process.exit(0);
}
const messages = (result?.messages ?? []).filter((m) => !(m.ruleId === null && /ignored/i.test(m.message)));
const fmt = (m) => `  ${rel}:${m.line}:${m.column}  ${m.message}${m.ruleId ? `  (${m.ruleId})` : ''}`;
const errors = messages.filter((m) => m.severity === 2);
const warnings = messages.filter((m) => m.severity === 1);
if (warnings.length) notes.push(`[hook] eslint 경고 ${warnings.length}건\n${warnings.slice(0, 10).map(fmt).join('\n')}`);

// 2. 다국어: t('원문') / tn('원문') 이 영어 사전에 없으면 알린다 (pnpm test 의 i18n 테스트가 최종 기준)
if (rel.startsWith('src/') && !rel.startsWith('src/common/i18n/')) {
  try {
    const text = readFileSync(resolve(file), 'utf8');
    const en = JSON.parse(readFileSync(join(root, 'src/common/i18n/locales/en.json'), 'utf8'));
    const found = [...text.matchAll(/\btn?\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g)].map((m) => (m[1] ?? m[2]).replace(/\\(.)/g, '$1'));
    const missing = [...new Set(found)].filter((k) => !(k in en));
    if (missing.length) {
      notes.push(`[hook] 사전에 없는 t() 원문 ${missing.length}개 — 작업을 마치기 전에 en / ja / zh.json 에 같은 키로 추가한다 (/i18n-sync):\n${missing.slice(0, 10).map((k) => `  ${k}`).join('\n')}`);
    }
  } catch {
    /* 사전을 읽지 못하면 건너뛴다 */
  }
}

if (errors.length) {
  console.error(`[hook] eslint 오류 ${errors.length}건 (pnpm exec eslint --fix ${rel} 로 포맷 오류는 자동 수정 가능)\n${errors.slice(0, 15).map(fmt).join('\n')}${notes.length ? `\n${notes.join('\n')}` : ''}`);
  process.exit(2);
}
notify();
process.exit(0);
