import type { PrefKey } from '../apis/tools';
import { create } from 'zustand';
import { fetchPreference, savePreference } from '../apis/tools';

/** SQL 포맷 설정의 설정 키(VTPREFERENCES.PREF_KEY). 접속 DB + 사용자 단위로 저장한다 */
export const FORMAT_SETTINGS_KEY: PrefKey = 'main.sqlformat.setting';

export type KeywordCase = 'PRESERVE' | 'UPPER' | 'LOWER';
export type CommaPosition = 'TRAILING' | 'LEADING';
export type LogicalOperatorNewline = 'BEFORE' | 'AFTER';

/** SQL 포맷 설정(설정 > SQL 포맷 설정). 서버 VarsqlFormatOption 과 같은 이름 */
export interface FormatSettings {
  /** 키워드 대소문자 */
  keywordCase: KeywordCase;
  /** 들여쓰기 크기(칸). 탭으로 들여쓰면 쓰지 않는다 */
  indentSize: number;
  /** 탭 문자로 들여쓰기 */
  useTabs: boolean;
  /** 쉼표 위치: 줄 끝 / 줄 앞 */
  commaPosition: CommaPosition;
  /** AND / OR 위치: 줄 앞 / 줄 끝 */
  logicalOperatorNewline: LogicalOperatorNewline;
  /** 한 줄로 둘 최대 길이(글자). 이보다 짧은 괄호 안 내용은 줄을 나누지 않는다 */
  maxInlineWidth: number;
  /** SQL 문 사이 빈 줄 수 */
  linesBetweenStatements: number;
  /** 주석 유지 */
  keepComments: boolean;
}

export const KEYWORD_CASES: KeywordCase[] = ['PRESERVE', 'UPPER', 'LOWER'];
export const COMMA_POSITIONS: CommaPosition[] = ['TRAILING', 'LEADING'];
export const LOGICAL_OPERATOR_NEWLINES: LogicalOperatorNewline[] = ['BEFORE', 'AFTER'];
export const INDENT_SIZES = [2, 4, 8] as const;
export const INLINE_WIDTH_RANGE = { min: 0, max: 1000 } as const;
export const STATEMENT_LINES = [0, 1, 2, 3] as const;

/** 기본값: 설정을 넣기 전 포맷 결과와 같다(서버 포맷터 기본값) */
export const DEFAULT_FORMAT_SETTINGS: FormatSettings = {
  keywordCase: 'PRESERVE',
  indentSize: 2,
  useTabs: false,
  commaPosition: 'TRAILING',
  logicalOperatorNewline: 'BEFORE',
  maxInlineWidth: 60,
  linesBetweenStatements: 1,
  keepComments: true,
};

function pick<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? value as T : fallback;
}

/** 저장된 값(객체)을 검사해 설정으로 바꾼다. 없거나 틀린 항목은 기본값 */
export function normalizeFormatSettings(raw: unknown): FormatSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = DEFAULT_FORMAT_SETTINGS;
  const indentSize = Number(value.indentSize);
  const width = Number(value.maxInlineWidth);
  const lines = Number(value.linesBetweenStatements);
  return {
    keywordCase: pick(KEYWORD_CASES, value.keywordCase, base.keywordCase),
    indentSize: (INDENT_SIZES as readonly number[]).includes(indentSize) ? indentSize : base.indentSize,
    useTabs: typeof value.useTabs === 'boolean' ? value.useTabs : base.useTabs,
    commaPosition: pick(COMMA_POSITIONS, value.commaPosition, base.commaPosition),
    logicalOperatorNewline: pick(LOGICAL_OPERATOR_NEWLINES, value.logicalOperatorNewline, base.logicalOperatorNewline),
    maxInlineWidth: Number.isInteger(width) && width >= INLINE_WIDTH_RANGE.min && width <= INLINE_WIDTH_RANGE.max ? width : base.maxInlineWidth,
    linesBetweenStatements: (STATEMENT_LINES as readonly number[]).includes(lines) ? lines : base.linesBetweenStatements,
    keepComments: typeof value.keepComments === 'boolean' ? value.keepComments : base.keepComments,
  };
}

/** 저장된 설정 문자열(JSON)을 읽는다. 비었거나 JSON 이 아니면 기본값 */
export function parseFormatSettings(text: string | null | undefined): FormatSettings {
  if (!text) return { ...DEFAULT_FORMAT_SETTINGS };
  try {
    return normalizeFormatSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_FORMAT_SETTINGS };
  }
}

/** 포맷 요청(/sql/format)에 붙일 파라미터 */
export function toFormatParams(settings: FormatSettings): Record<string, string> {
  return {
    keywordCase: settings.keywordCase,
    indentSize: String(settings.indentSize),
    useTabs: String(settings.useTabs),
    commaPosition: settings.commaPosition,
    logicalOperatorNewline: settings.logicalOperatorNewline,
    maxInlineWidth: String(settings.maxInlineWidth),
    linesBetweenStatements: String(settings.linesBetweenStatements),
    keepComments: String(settings.keepComments),
  };
}

interface FormatSettingsState {
  /** 접속 DB(conuid)별 설정. 아직 읽지 않았으면 없다 */
  values: Record<string, FormatSettings>;
}

const useFormatSettingsStore = create<FormatSettingsState>(() => ({ values: {} }));
// 같은 DB 설정을 동시에 여러 번 읽지 않게 한다
const loading = new Map<string, Promise<FormatSettings>>();

/** 서버에서 설정을 읽는다. 읽지 못하면 기본값을 쓴다 */
export function loadFormatSettings(conuid: string): Promise<FormatSettings> {
  const pending = loading.get(conuid);
  if (pending) return pending;
  const task = fetchPreference(conuid, FORMAT_SETTINGS_KEY)
    .then(parseFormatSettings)
    .catch(() => ({ ...DEFAULT_FORMAT_SETTINGS }))
    .then((settings) => {
      useFormatSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: settings } }));
      return settings;
    })
    .finally(() => loading.delete(conuid));
  loading.set(conuid, task);
  return task;
}

/** 이 DB 의 포맷 설정. 읽어 둔 값이 있으면 그 값을, 없으면 서버에서 읽는다(편집기의 SQL 포맷이 쓴다) */
export function getFormatSettings(conuid: string): Promise<FormatSettings> {
  const cached = useFormatSettingsStore.getState().values[conuid];
  return cached ? Promise.resolve(cached) : loadFormatSettings(conuid);
}

/** 설정을 저장한다. 다음 SQL 포맷부터 바로 적용된다 */
export async function saveFormatSettings(conuid: string, settings: FormatSettings): Promise<FormatSettings> {
  const value = normalizeFormatSettings(settings);
  await savePreference(conuid, FORMAT_SETTINGS_KEY, JSON.stringify(value));
  useFormatSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: value } }));
  return value;
}

/** 테스트용: 읽어 둔 설정을 비운다 */
export function resetFormatSettingsStore(): void {
  loading.clear();
  useFormatSettingsStore.setState({ values: {} });
}
