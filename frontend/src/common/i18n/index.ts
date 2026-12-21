/**
 * 화면 다국어(기존 nl/messages, label, menu 와 같은 ko / en / ja / zh).
 * 원문(한국어)이 곧 키다: t('저장') → 영어 사전의 '저장' 값. 사전에 없으면 원문을 그대로 쓴다.
 * 값 자리는 {0}, {1} … : t('{0}개', count).
 *
 * 언어는 기존과 같이 정한다: 로그인 사용자는 사용자 설정 언어(LoginUser.locale), 로그인 전에는 로그인 화면에서 고른 언어,
 * 고른 적이 없으면 브라우저 언어, 지원하지 않는 언어면 영어(LocaleConstants 기본값).
 * 언어를 바꾸면 화면을 다시 읽는다(기존 화면도 언어를 바꾸면 페이지를 다시 읽었다).
 */
export type Lang = 'ko' | 'en' | 'ja' | 'zh';

/** 고를 수 있는 언어(이름은 그 언어로) */
export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: 'ko', label: '한국어' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'zh', label: '中文' },
];

const STORAGE_KEY = 'varsql.lang';
const SUPPORTED = new Set<string>(LANGUAGES.map((item) => item.value));

/** 'ko-KR', 'EN' 같은 값 → 지원 언어. 모르면 null */
export function normalizeLang(value?: string | null): Lang | null {
  const code = (value ?? '').trim().toLowerCase().slice(0, 2);
  return SUPPORTED.has(code) ? (code as Lang) : null;
}

function readStored(): Lang | null {
  try {
    return normalizeLang(globalThis.localStorage?.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function detect(): Lang {
  // 테스트는 원문(한국어)으로 확인한다
  if (import.meta.env.MODE === 'test') return 'ko';
  return readStored() ?? normalizeLang(globalThis.navigator?.language) ?? 'en';
}

let current: Lang = detect();
let dictionary: Record<string, string> = {};

/** 지금 언어 */
export function getLang(): Lang {
  return current;
}

/** 언어 사전 읽기(화면을 그리기 전에 한 번). 한국어는 원문이라 사전이 없다 */
export async function loadLanguage(lang: Lang = current): Promise<void> {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (lang === 'ko') {
    dictionary = {};
    return;
  }
  try {
    const loaders: Record<Exclude<Lang, 'ko'>, () => Promise<{ default: Record<string, string> }>> = {
      en: async () => import('./locales/en.json'),
      ja: async () => import('./locales/ja.json'),
      zh: async () => import('./locales/zh.json'),
    };
    dictionary = (await loaders[lang]()).default;
  } catch (e) {
    // 사전을 못 읽어도 화면은 원문으로 쓴다
    console.warn('언어 사전을 읽지 못했습니다.', lang, e);
    dictionary = {};
  }
}

/** 테스트 / 미리 보기용: 사전을 직접 넣는다 */
export function setDictionary(lang: Lang, values: Record<string, string>): void {
  current = lang;
  dictionary = lang === 'ko' ? {} : values;
}

/**
 * 언어 바꾸기. 저장하고 화면을 다시 읽는다(href 가 있으면 그 주소로, reload=false 면 저장만).
 * 지금 언어와 같거나 모르는 언어면 아무것도 하지 않고 false.
 */
export function changeLanguage(value: string | null | undefined, { reload = true, href }: { reload?: boolean; href?: string } = {}): boolean {
  const lang = normalizeLang(value);
  if (!lang) return false;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, lang);
  } catch {
    // 저장소를 못 써도 이번 화면은 바꾼다
  }
  if (lang === current) return false;
  if (reload && typeof window !== 'undefined') {
    if (href) window.location.assign(href);
    else window.location.reload();
  }
  return true;
}

/** t() 의 값 자리에 넣을 수 있는 값. true / false / null / undefined 는 JSX 처럼 빈 글자 */
export type TextArg = string | number | bigint | boolean | null | undefined;

/** 원문(한국어) → 지금 언어 문구. {0}, {1} 자리에 값을 넣는다 */
export function t(text: string, ...args: TextArg[]): string {
  const value = dictionary[text] ?? text;
  if (args.length === 0) return value;
  return value.replace(/\{(\d+)\}/g, (_match, index: string) => {
    const arg = args[Number(index)];
    return arg === undefined || arg === null || typeof arg === 'boolean' ? '' : String(arg);
  });
}
