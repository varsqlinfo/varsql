// 하네스 스크립트 공용 유틸 (ui-common-harness 의 scripts/lib/common.mjs 를 이 프로젝트 하나에 맞게 줄인 것)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** frontend 폴더. 실행 위치(cwd)가 아닌 스크립트 위치를 기준으로 계산한다 */
export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
/** 저장소 루트(backend/ + frontend/) */
export const repoRoot = resolve(projectRoot, '..');

export const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

export const readText = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

export const exists = (...parts) => existsSync(join(...parts));

export const git = (dir, ...args) => {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd();
  } catch {
    return '';
  }
};

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', 'vendor']);

/** node_modules / dist / .git / coverage / vendor 를 빼고 파일을 모은다 */
export const walk = (dir, filter = () => true, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, out);
    else if (filter(p)) out.push(p);
  }
  return out;
};

/** 보고용 상대 경로(슬래시) */
export const rel = (p) => p.slice(projectRoot.length + 1).replace(/\\/g, '/');

/** backend/gradle/libs.versions.toml 의 varsql 버전(vite.config.ts 의 readAppVersion 과 같은 규칙) */
export const readAppVersion = () => /^varsql\s*=\s*"([^"]+)"/m.exec(readText(join(repoRoot, 'backend/gradle/libs.versions.toml')) ?? '')?.[1] ?? '';
