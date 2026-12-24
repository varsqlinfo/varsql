import type { FullConfig } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { OUT_DIR } from '../../playwright.config';
import { account, login } from './support';

/** 테스트 관리자 계정으로 한 번 로그인해 세션을 저장한다(각 테스트는 이 세션으로 시작) */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const use = config.projects[0].use;
  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ channel: use.channel });
  const context = await browser.newContext({ baseURL: use.baseURL, locale: use.locale });
  const page = await context.newPage();
  await login(page, account('admin'));
  await context.storageState({ path: resolve(OUT_DIR, 'admin.json') });
  await browser.close();
}
