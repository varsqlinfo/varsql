import type { Locator, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { expect } from '@playwright/test';

/** 테스트 계정 / 미리 만든 데이터의 id (연동 테스트 00-setup 이 만든 파일). 값은 저장소에 넣지 않는다 */
const STATE_FILE = process.env.VARSQL_IT_STATE ?? resolve(import.meta.dirname, '../../../backend/build/dev-varsql-apitest-home/apitest-state.json');

export interface Account {
  id: string;
  pw: string;
  name?: string;
}

export function readState(): Record<string, unknown> {
  if (!existsSync(STATE_FILE)) throw new Error(`테스트 상태 파일이 없습니다: ${STATE_FILE} (먼저 node tests/integration/run.mjs 00-setup)`);
  return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Record<string, unknown>;
}

export function account(role: 'admin' | 'manager' | 'user' | 'guest'): Account {
  return readState()[role] as Account;
}

/** 이번 실행에서 만든 데이터 이름에 붙일 꼬리표(다시 돌려도 겹치지 않게) */
export const TAG = `e2e${Date.now().toString(36)}`;

/**
 * 로그인하고 화면 언어를 한국어로 맞춘다(테스트는 문구로 요소를 찾는다).
 * 화면 언어는 사용자 설정을 따르므로 로컬 저장소만 바꾸면 화면이 계속 새로 고쳐진다. 환경설정 화면에서 바꾼다.
 */
export async function login(page: Page, who: Account): Promise<void> {
  await page.goto('login');
  await page.locator('input[type="text"]').first().fill(who.id);
  await page.locator('input[type="password"]').first().fill(who.pw);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  await page.goto('user/preferences');
  const lang = page.locator('select[name="lang"]');
  await expect(lang).toBeVisible({ timeout: 45_000 });
  if (await lang.inputValue() !== 'ko') {
    await lang.selectOption('ko');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko', { timeout: 45_000 });
  }
}

/** 화면 열기(경로는 /varsql/app/ 기준. 예: 'manager/glossary') */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  // 화면 제목이 그려질 때까지(웹소켓이 있어 networkidle 은 쓰지 않는다)
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
}

type Value = string | number | boolean;

/** daracl form 의 입력 칸(name 은 필드 이름) */
export function field(scope: Page | Locator, name: string): Locator {
  return scope.locator(`[name="df_${name}"]`);
}

/**
 * 폼에 값을 직접 입력한다. 입력 칸 종류(글자 / 여러 줄 / 숫자 / 선택 / 체크 / 라디오)는 화면에서 알아낸다.
 * 체크박스는 true / false, 라디오와 선택은 값(value) 또는 보이는 글자.
 */
export async function fillForm(scope: Page | Locator, values: Record<string, Value>): Promise<void> {
  for (const [name, value] of Object.entries(values)) {
    const target = field(scope, name);
    await expect(target.first(), `입력 칸 ${name}`).toBeAttached();
    const first = target.first();
    const tag = await first.evaluate((el) => el.tagName);
    const type = (await first.getAttribute('type')) ?? '';
    if (tag === 'SELECT') {
      const text = String(value);
      const byValue = await first.locator(`option[value="${text.replace(/"/g, '\\"')}"]`).count();
      await first.selectOption(byValue > 0 ? { value: text } : { label: text });
    } else if (type === 'checkbox') {
      await first.setChecked(value === true || value === 'Y');
    } else if (type === 'radio') {
      await target.and(scope.locator(`[value="${String(value)}"]`)).check();
    } else {
      await first.fill(String(value));
      // daracl form 은 change 에서 값을 알린다
      await first.blur();
    }
  }
}

/** 폼에 지금 보이는 값(대조용) */
export async function readForm(scope: Page | Locator, names: string[]): Promise<Record<string, Value>> {
  const result: Record<string, Value> = {};
  for (const name of names) {
    const target = field(scope, name);
    const first = target.first();
    const type = (await first.getAttribute('type')) ?? '';
    if (type === 'checkbox') result[name] = await first.isChecked();
    else if (type === 'radio') result[name] = await target.and(scope.locator(':checked')).getAttribute('value') ?? '';
    else result[name] = await first.inputValue();
  }
  return result;
}

/** 버튼(보이는 글자 그대로) */
export function button(scope: Page | Locator, label: string): Locator {
  return scope.getByRole('button', { name: label, exact: true });
}

/** 확인 대화상자의 확인 버튼을 누른다 */
export async function confirm(page: Page, label: string): Promise<void> {
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog')).last();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await expect(dialog).toBeHidden();
}

const SEEN = 'data-e2e-seen';

/** 지금 떠 있는 알림을 "이미 본 것"으로 표시한다(다음 expectToast 가 이전 알림을 새 알림으로 보지 않게) */
async function markToasts(page: Page): Promise<void> {
  await page.evaluate((attr) => document.querySelectorAll('[data-sonner-toast]').forEach((el) => el.setAttribute(attr, '')), SEEN);
}

/**
 * 새로 뜬 알림(toast)의 문구를 기다린다. 이전에 확인한 알림은 세지 않는다.
 * 기다리는 동안 다른 알림(오류 등)이 뜨면 그 문구와 함께 실패한다.
 */
export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  const fresh = page.locator(`[data-sonner-toast]:not([${SEEN}])`);
  await expect(fresh.first(), '알림이 뜨지 않았습니다.').toBeVisible();
  const texts = (await fresh.allInnerTexts()).map((item) => item.trim());
  const ok = texts.some((item) => (typeof text === 'string' ? item.includes(text) : text.test(item)));
  expect(ok, `기대한 알림: ${String(text)} / 실제 알림: ${texts.join(' | ')}`).toBe(true);
  await markToasts(page);
}

/** 목록에서 글자가 같은 셀을 눌러 상세를 연다 */
export async function openRow(scope: Page | Locator, text: string): Promise<void> {
  await scope.getByText(text, { exact: true }).first().click();
}

interface ApiBody {
  item?: unknown;
  list?: unknown[];
}

/** 백엔드 API 를 로그인한 세션으로 읽는다(저장된 값 대조용). path 는 /api 뒤 경로 */
export async function apiGet(page: Page, path: string, params?: Record<string, string | number>): Promise<ApiBody> {
  const base = new URL(page.url());
  const url = new URL(`/varsql/api${path}`, base.origin);
  Object.entries(params ?? {}).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  const response = await page.request.get(url.toString(), { headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' } });
  expect(response.ok(), `GET ${path} → ${response.status()}`).toBe(true);
  const json = await response.json() as { header?: { resultCode?: number; message?: string }; body?: ApiBody };
  return json.body ?? {};
}

/** 목록 API 에서 조건에 맞는 한 건(없으면 undefined) */
export async function apiFind<T = Record<string, unknown>>(page: Page, path: string, match: (item: T) => boolean, params?: Record<string, string | number>): Promise<T | undefined> {
  const body = await apiGet(page, path, { page: 1, pageSize: 100, countPerPage: 100, ...params });
  return ((body.list ?? []) as T[]).find(match);
}

/** 목록의 검색 칸에 넣고 Enter (placeholder 는 검색 칸 안내 문구) */
export async function searchList(page: Page, placeholder: string, text: string): Promise<void> {
  const box = page.getByPlaceholder(placeholder, { exact: true }).first();
  await box.fill(text);
  await box.press('Enter');
}

type Values = Record<string, Value>;

export interface CrudCase<T> {
  /** 화면 경로(/varsql/app/ 기준) */
  path: string;
  /** 상세 영역(aria-label) */
  detail: string;
  /** 목록 검색 칸 안내 문구 */
  search: string;
  /** 목록에서 누를 글자(만든 데이터의 이름) */
  rowText: string;
  /** 입력할 값(필드 이름 → 값) */
  input: Values;
  /** 고칠 값 */
  change: Values;
  /** 저장된 한 건을 API 로 찾는다 */
  find: (page: Page) => Promise<T | undefined>;
  /** 저장된 값이 입력과 같은지 대조한다 */
  check: (saved: T, values: Values) => void;
  /** 다시 열었을 때 폼에 없는 필드(비밀번호처럼 돌려주지 않는 값) */
  writeOnly?: string[];
  /** 저장 알림 문구 */
  savedToast?: string | RegExp;
  /** 입력 뒤 저장 전에 더 할 일 */
  beforeSave?: (detail: Locator, page: Page) => Promise<void>;
}

/**
 * 목록 + 상세 화면의 공통 흐름: 직접 입력 → 저장 → API 대조 → 다시 열어 화면 값 대조 → 수정 → API 대조 → 삭제.
 * 새로 만들기 / 삭제 버튼이 상세 영역에 있는지도 함께 본다.
 */
export async function runCrud<T>(page: Page, c: CrudCase<T>): Promise<void> {
  const savedToast = c.savedToast ?? '저장했습니다.';
  const shown = (values: Values) => Object.fromEntries(Object.entries(values).filter(([name]) => !(c.writeOnly ?? []).includes(name)));
  await open(page, c.path);
  const detail = page.getByRole('region', { name: c.detail, exact: true });
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '삭제')).toHaveCount(0);

  await button(detail, '새로 만들기').click();
  await fillForm(detail, c.input);
  await c.beforeSave?.(detail, page);
  await button(detail, '저장').click();
  await expectToast(page, savedToast);
  const saved = await c.find(page);
  expect(saved, '저장한 데이터를 API 로 찾지 못했습니다.').toBeTruthy();
  c.check(saved!, c.input);

  // 목록에서 다시 열면 입력한 값이 그대로 나온다
  await searchList(page, c.search, c.rowText);
  await openRow(page, c.rowText);
  await expect(button(detail, '삭제')).toBeVisible();
  await expect.poll(() => readForm(detail, Object.keys(shown(c.input)))).toEqual(shown(c.input));

  await fillForm(detail, c.change);
  await button(detail, '저장').click();
  await expectToast(page, savedToast);
  const updated = await c.find(page);
  expect(updated, '고친 데이터를 API 로 찾지 못했습니다.').toBeTruthy();
  c.check(updated!, { ...c.input, ...c.change });

  await searchList(page, c.search, c.rowText);
  await openRow(page, c.rowText);
  await expect(button(detail, '삭제')).toBeVisible();
  await expect.poll(() => readForm(detail, Object.keys(shown(c.change)))).toEqual(shown(c.change));
  await button(detail, '삭제').click();
  await confirm(page, '삭제');
  await expectToast(page, '삭제했습니다.');
  await expect.poll(() => c.find(page)).toBeUndefined();
}

/** 목록 그리드(aria-label) */
export function grid(page: Page, label: string): Locator {
  return page.locator(`div[aria-label="${label}"]`).first();
}

/** 그리드 / 이동 목록에서 글자가 든 행 */
export function row(scope: Locator, text: string): Locator {
  return scope.locator('tr.dg-row', { hasText: text }).first();
}

/** 그리드 행의 체크 상자를 켠다(체크 칸은 왼쪽 고정 영역에 따로 있어 행 번호로 찾는다) */
export async function checkRow(scope: Locator, text: string): Promise<void> {
  const index = await row(scope, text).getAttribute('data-row');
  await scope.locator(`tr.dg-row[data-row="${index}"] .dg-row-check .dg-checkbox`).first().click();
}

/** 이동 목록(TransferList)의 한 쪽(aria-label)에서 행의 [추가] / [삭제] 를 누른다 */
export async function transfer(scope: Page | Locator, side: string, text: string, action: '추가' | '삭제'): Promise<void> {
  const region = scope.getByRole('region', { name: side, exact: true });
  const target = row(region, text);
  await expect(region.locator('.dg-panels').first()).toBeVisible();
  // 항목이 많으면 보이는 행만 그려진다. 행이 나올 때까지 목록을 휠로 내린다
  for (let step = 0; step < 60 && await target.count() === 0; step += 1) {
    await region.locator('.dg-panels').first().hover();
    await region.page().mouse.wheel(0, 120);
    await region.page().waitForTimeout(80);
  }
  await target.getByText(action, { exact: true }).click();
}
