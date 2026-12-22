import type { PrefKey } from '../apis/tools';
import { useEffect } from 'react';
import { create } from 'zustand';
import { fetchPreference, savePreference } from '../apis/tools';

/** SQL 편집기 설정의 설정 키(VTPREFERENCES.PREF_KEY). 접속 DB + 사용자 단위로 저장한다 */
export const EDITOR_SETTINGS_KEY: PrefKey = 'main.sqleditor.setting';

export type RenderWhitespace = 'none' | 'boundary' | 'all';

/** SQL 편집기 설정(설정 > Editor 설정) */
export interface EditorSettings {
  /** 글자 크기(px) */
  fontSize: number;
  /** 글꼴. 비어 있으면 편집기 기본 글꼴 */
  fontFamily: string;
  /** 탭 크기(칸) */
  tabSize: number;
  /** 탭 키를 공백으로 넣을지 */
  insertSpaces: boolean;
  /** 자동 줄바꿈(편집기 도구 모음 토글의 처음 상태) */
  wordWrap: boolean;
  /** 미니맵(편집기 도구 모음 토글의 처음 상태) */
  minimap: boolean;
  /** 줄 번호 */
  lineNumbers: boolean;
  /** 공백 문자 표시 */
  renderWhitespace: RenderWhitespace;
}

export const FONT_SIZE_RANGE = { min: 8, max: 40 } as const;
export const TAB_SIZES = [2, 4, 8] as const;
export const RENDER_WHITESPACES: RenderWhitespace[] = ['none', 'boundary', 'all'];

/** 글꼴 목록(설정 화면의 선택 목록. 맨 앞에 "기본 글꼴"이 붙는다) */
export const FONT_FAMILIES = ['Consolas', 'D2Coding', 'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'Courier New', 'monospace'] as const;

/** 기본값: 설정을 넣기 전 편집기 동작과 같다 */
export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  fontSize: 13,
  fontFamily: '',
  tabSize: 4,
  insertSpaces: true,
  wordWrap: false,
  minimap: false,
  lineNumbers: true,
  renderWhitespace: 'none',
};

function toBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** 글꼴 이름에 쓸 수 있는 글자만 남긴다(style 에 그대로 들어간다) */
export function cleanFontFamily(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[^\p{L}\p{N} ,'"_-]/gu, '').trim().slice(0, 100);
}

/** 저장된 값(객체)을 검사해 설정으로 바꾼다. 없거나 틀린 항목은 기본값 */
export function normalizeEditorSettings(raw: unknown): EditorSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = DEFAULT_EDITOR_SETTINGS;
  const fontSize = Number(value.fontSize);
  const tabSize = Number(value.tabSize);
  return {
    fontSize: Number.isFinite(fontSize) && fontSize > 0 ? Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, Math.round(fontSize))) : base.fontSize,
    fontFamily: cleanFontFamily(value.fontFamily),
    tabSize: (TAB_SIZES as readonly number[]).includes(tabSize) ? tabSize : base.tabSize,
    insertSpaces: toBoolean(value.insertSpaces, base.insertSpaces),
    wordWrap: toBoolean(value.wordWrap, base.wordWrap),
    minimap: toBoolean(value.minimap, base.minimap),
    lineNumbers: toBoolean(value.lineNumbers, base.lineNumbers),
    renderWhitespace: RENDER_WHITESPACES.includes(value.renderWhitespace as RenderWhitespace) ? value.renderWhitespace as RenderWhitespace : base.renderWhitespace,
  };
}

/** 저장된 설정 문자열(JSON)을 읽는다. 비었거나 JSON 이 아니면 기본값 */
export function parseEditorSettings(text: string | null | undefined): EditorSettings {
  if (!text) return { ...DEFAULT_EDITOR_SETTINGS };
  try {
    return normalizeEditorSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_EDITOR_SETTINGS };
  }
}

/** Monaco 편집기 옵션. 줄바꿈 / 미니맵은 도구 모음 토글이 따로 정한다 */
export function toMonacoOptions(settings: EditorSettings) {
  return {
    fontSize: settings.fontSize,
    // undefined 를 주면 이전 글꼴이 남으므로 기본 글꼴도 값으로 준다
    fontFamily: settings.fontFamily || 'Consolas, \'Courier New\', monospace',
    tabSize: settings.tabSize,
    insertSpaces: settings.insertSpaces,
    // 파일 내용으로 들여쓰기를 추측하지 않고 설정을 따른다
    detectIndentation: false,
    lineNumbers: settings.lineNumbers ? 'on' as const : 'off' as const,
    renderWhitespace: settings.renderWhitespace,
  };
}

interface EditorSettingsState {
  /** 접속 DB(conuid)별 설정. 아직 읽지 않았으면 없다 */
  values: Record<string, EditorSettings>;
}

const useEditorSettingsStore = create<EditorSettingsState>(() => ({ values: {} }));
// 같은 DB 설정을 동시에 여러 번 읽지 않게 한다
const loading = new Map<string, Promise<EditorSettings>>();

/** 서버에서 설정을 읽어 화면에 반영한다. 읽지 못하면 기본값을 쓴다 */
export function loadEditorSettings(conuid: string): Promise<EditorSettings> {
  const pending = loading.get(conuid);
  if (pending) return pending;
  const task = fetchPreference(conuid, EDITOR_SETTINGS_KEY)
    .then(parseEditorSettings)
    .catch(() => ({ ...DEFAULT_EDITOR_SETTINGS }))
    .then((settings) => {
      useEditorSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: settings } }));
      return settings;
    })
    .finally(() => loading.delete(conuid));
  loading.set(conuid, task);
  return task;
}

/** 설정을 저장하고 열려 있는 편집기에 바로 반영한다 */
export async function saveEditorSettings(conuid: string, settings: EditorSettings): Promise<EditorSettings> {
  const value = normalizeEditorSettings(settings);
  await savePreference(conuid, EDITOR_SETTINGS_KEY, JSON.stringify(value));
  useEditorSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: value } }));
  return value;
}

/** 이 DB 의 편집기 설정. 아직 읽지 않았으면 읽기 시작하고 그동안 기본값을 준다 */
export function useEditorSettings(conuid: string): EditorSettings {
  const settings = useEditorSettingsStore((state) => state.values[conuid]);
  useEffect(() => {
    if (conuid && !settings) void loadEditorSettings(conuid);
  }, [conuid, settings]);
  return settings ?? DEFAULT_EDITOR_SETTINGS;
}

/** 테스트용: 읽어 둔 설정을 비운다 */
export function resetEditorSettingsStore(): void {
  loading.clear();
  useEditorSettingsStore.setState({ values: {} });
}
