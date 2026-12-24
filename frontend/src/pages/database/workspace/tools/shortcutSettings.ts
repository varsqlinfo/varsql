import type { PrefKey } from '../apis/tools';
import { useEffect } from 'react';
import { create } from 'zustand';
import { t } from '@/common/i18n';
import { fetchPreference, savePreference } from '../apis/tools';

/** SQL 편집기 단축키 설정의 설정 키(VTPREFERENCES.PREF_KEY). 접속 DB + 사용자 단위로 저장한다 */
export const SHORTCUT_SETTINGS_KEY: PrefKey = 'main.sqleditor.shortcut';

/** 단축키를 바꿀 수 있는 편집기 명령 */
export const SHORTCUT_COMMANDS = ['run', 'cancel', 'explain', 'format', 'save', 'saveAll'] as const;
export type ShortcutCommand = typeof SHORTCUT_COMMANDS[number];

/** 명령별 단축키. 값은 'Ctrl+Shift+S' 꼴(순서 Ctrl, Shift, Alt, 키), 빈 값이면 단축키 없음 */
export type ShortcutSettings = Record<ShortcutCommand, string>;

/** 기본값: 설정을 넣기 전 편집기 단축키와 같다 */
export const DEFAULT_SHORTCUT_SETTINGS: ShortcutSettings = {
  run: 'Ctrl+Enter',
  cancel: '',
  explain: '',
  format: 'Shift+Alt+F',
  save: 'Ctrl+S',
  saveAll: 'Ctrl+Shift+S',
};

export function shortcutCommandLabel(command: ShortcutCommand): string {
  switch (command) {
    case 'run': return t('실행');
    case 'cancel': return t('실행 중인 SQL 취소');
    case 'explain': return t('실행계획');
    case 'format': return t('포맷');
    case 'save': return t('저장');
    default: return t('모두 저장');
  }
}

const MODIFIERS = ['Ctrl', 'Shift', 'Alt'] as const;
const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;
/** 쓸 수 있는 키: 영문자, 숫자, F1~F12, Enter */
const KEY = /^([A-Z]|\d|F([1-9]|1[0-2])|Enter)$/;

/** 브라우저가 먼저 가져가 화면에서 받을 수 없는 조합 */
const BROWSER_RESERVED = new Set(['Ctrl+N', 'Ctrl+T', 'Ctrl+W', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+W', 'Alt+F4', 'F5', 'Ctrl+F5', 'Ctrl+R', 'Ctrl+Shift+R', 'F11', 'F12', 'Ctrl+Shift+I', 'Ctrl+Shift+J']);
/** 편집기의 기본 편집 키(복사, 붙여넣기, 찾기 등). 바꾸면 편집을 할 수 없게 된다 */
const EDITOR_RESERVED = new Set(['Ctrl+A', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+F', 'Ctrl+H', 'F1', 'F3', 'Shift+F3']);

interface ParsedShortcut {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

function parse(shortcut: string): ParsedShortcut | null {
  const parts = shortcut.split('+').map((part) => part.trim()).filter(Boolean);
  const raw = parts.pop() ?? '';
  const key = raw.length === 1 ? raw.toUpperCase() : `${raw.charAt(0).toUpperCase()}${raw.slice(1).toLowerCase()}`;
  const mods = new Set(parts.map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`));
  if (!KEY.test(key) || [...mods].some((mod) => !(MODIFIERS as readonly string[]).includes(mod)) || mods.size !== parts.length) return null;
  return { ctrl: mods.has('Ctrl'), shift: mods.has('Shift'), alt: mods.has('Alt'), key };
}

function format(parsed: ParsedShortcut): string {
  return [parsed.ctrl && 'Ctrl', parsed.shift && 'Shift', parsed.alt && 'Alt', parsed.key].filter(Boolean).join('+');
}

/** 단축키 문자열을 정해진 꼴로 맞춘다. 쓸 수 없는 값이면 null (빈 값은 '' = 단축키 없음) */
export function normalizeShortcut(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!value.trim()) return '';
  const parsed = parse(value);
  if (!parsed) return null;
  // 글자 키는 Ctrl 이나 Alt 가 있어야 한다(없으면 글자를 입력할 수 없다). F1~F12 는 혼자 써도 된다
  if (!parsed.ctrl && !parsed.alt && !FUNCTION_KEY.test(parsed.key)) return null;
  return format(parsed);
}

/** 이 조합을 쓸 수 없는 이유. 쓸 수 있으면 null */
export function shortcutProblem(shortcut: string): string | null {
  if (!shortcut) return null;
  const normalized = normalizeShortcut(shortcut);
  if (normalized === null) return t('쓸 수 없는 조합입니다. Ctrl 또는 Alt 와 영문자 / 숫자 / Enter, 또는 F1~F12 를 쓰세요.');
  if (BROWSER_RESERVED.has(normalized)) return t('{0} 은(는) 브라우저가 쓰는 단축키라 설정할 수 없습니다.', normalized);
  if (EDITOR_RESERVED.has(normalized)) return t('{0} 은(는) 편집기 기본 단축키(복사, 붙여넣기, 찾기 등)라 설정할 수 없습니다.', normalized);
  return null;
}

/** 키 입력 → 단축키 문자열. 조합 키만 누른 상태이거나 쓸 수 없는 키면 null. Mac 의 ⌘ 는 Ctrl 로 본다 */
export function eventToShortcut(event: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): string | null {
  let key = '';
  const code = event.code ?? '';
  // Alt / Shift 와 함께 누르면 key 가 다른 글자가 되므로 물리 키(code)를 먼저 본다
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit\d$/.test(code)) key = code.slice(5);
  else if (code === 'Enter' || code === 'NumpadEnter' || event.key === 'Enter') key = 'Enter';
  else if (FUNCTION_KEY.test(event.key)) key = event.key;
  else if (/^[a-z\d]$/i.test(event.key)) key = event.key.toUpperCase();
  if (!key) return null;
  return format({ ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey, alt: event.altKey, key });
}

/** 키 입력이 이 단축키인지 */
export function matchesShortcut(event: Parameters<typeof eventToShortcut>[0], shortcut: string): boolean {
  return shortcut !== '' && eventToShortcut(event) === shortcut;
}

/** 같은 단축키를 쓰는 명령 묶음(없으면 빈 배열) */
export function duplicatedShortcuts(settings: ShortcutSettings): ShortcutCommand[][] {
  const groups = new Map<string, ShortcutCommand[]>();
  SHORTCUT_COMMANDS.forEach((command) => {
    const shortcut = settings[command];
    if (shortcut) groups.set(shortcut, [...(groups.get(shortcut) ?? []), command]);
  });
  return [...groups.values()].filter((group) => group.length > 1);
}

/** 저장할 수 없는 이유(첫 번째). 문제없으면 null */
export function validateShortcuts(settings: ShortcutSettings): { command: ShortcutCommand; message: string } | null {
  for (const command of SHORTCUT_COMMANDS) {
    const message = shortcutProblem(settings[command]);
    if (message) return { command, message };
  }
  const [duplicated] = duplicatedShortcuts(settings);
  if (duplicated) {
    return { command: duplicated[1], message: t('{0} 을(를) "{1}" 와(과) "{2}" 에 함께 쓸 수 없습니다.', settings[duplicated[0]], shortcutCommandLabel(duplicated[0]), shortcutCommandLabel(duplicated[1])) };
  }
  return null;
}

/** 저장된 값(객체)을 검사해 설정으로 바꾼다. 없거나 쓸 수 없는 항목은 기본값. 겹치면 뒤의 명령을 비운다 */
export function normalizeShortcutSettings(raw: unknown): ShortcutSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const result = { ...DEFAULT_SHORTCUT_SETTINGS };
  SHORTCUT_COMMANDS.forEach((command) => {
    if (!(command in value)) return;
    const shortcut = normalizeShortcut(value[command]);
    if (shortcut !== null && !shortcutProblem(shortcut)) result[command] = shortcut;
  });
  const used = new Set<string>();
  SHORTCUT_COMMANDS.forEach((command) => {
    if (!result[command]) return;
    if (used.has(result[command])) result[command] = '';
    else used.add(result[command]);
  });
  return result;
}

/** 저장된 설정 문자열(JSON)을 읽는다. 비었거나 JSON 이 아니면 기본값 */
export function parseShortcutSettings(text: string | null | undefined): ShortcutSettings {
  if (!text) return { ...DEFAULT_SHORTCUT_SETTINGS };
  try {
    return normalizeShortcutSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_SHORTCUT_SETTINGS };
  }
}

/** Monaco 의 KeyMod / KeyCode (monaco 를 직접 가져오지 않게 필요한 모양만 받는다) */
export interface MonacoKeys {
  KeyMod: { CtrlCmd: number; Shift: number; Alt: number };
  KeyCode: Record<string, number | string>;
}

/** 단축키 → Monaco keybinding 값. 단축키가 없거나 바꿀 수 없으면 null */
export function toMonacoKeybinding(shortcut: string, keys: MonacoKeys): number | null {
  const parsed = shortcut ? parse(shortcut) : null;
  if (!parsed) return null;
  let name = parsed.key;
  if (/^[A-Z]$/.test(name)) name = `Key${name}`;
  else if (/^\d$/.test(name)) name = `Digit${name}`;
  const code = keys.KeyCode[name];
  if (typeof code !== 'number') return null;
  return (parsed.ctrl ? keys.KeyMod.CtrlCmd : 0) | (parsed.shift ? keys.KeyMod.Shift : 0) | (parsed.alt ? keys.KeyMod.Alt : 0) | code;
}

/** 버튼 설명 등에 붙이는 표시: "실행 (Ctrl+Enter)". 단축키가 없으면 이름만 */
export function withShortcut(label: string, shortcut: string): string {
  return shortcut ? `${label} (${shortcut})` : label;
}

interface ShortcutSettingsState {
  /** 접속 DB(conuid)별 설정. 아직 읽지 않았으면 없다 */
  values: Record<string, ShortcutSettings>;
}

const useShortcutSettingsStore = create<ShortcutSettingsState>(() => ({ values: {} }));
// 같은 DB 설정을 동시에 여러 번 읽지 않게 한다
const loading = new Map<string, Promise<ShortcutSettings>>();

/** 서버에서 설정을 읽어 화면에 반영한다. 읽지 못하면 기본값을 쓴다 */
export function loadShortcutSettings(conuid: string): Promise<ShortcutSettings> {
  const pending = loading.get(conuid);
  if (pending) return pending;
  const task = fetchPreference(conuid, SHORTCUT_SETTINGS_KEY)
    .then(parseShortcutSettings)
    .catch(() => ({ ...DEFAULT_SHORTCUT_SETTINGS }))
    .then((settings) => {
      useShortcutSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: settings } }));
      return settings;
    })
    .finally(() => loading.delete(conuid));
  loading.set(conuid, task);
  return task;
}

/** 설정을 저장하고 열려 있는 편집기에 바로 반영한다 */
export async function saveShortcutSettings(conuid: string, settings: ShortcutSettings): Promise<ShortcutSettings> {
  const value = normalizeShortcutSettings(settings);
  await savePreference(conuid, SHORTCUT_SETTINGS_KEY, JSON.stringify(value));
  useShortcutSettingsStore.setState((state) => ({ values: { ...state.values, [conuid]: value } }));
  return value;
}

/** 이 DB 의 단축키 설정. 아직 읽지 않았으면 읽기 시작하고 그동안 기본값을 준다 */
export function useShortcutSettings(conuid: string): ShortcutSettings {
  const settings = useShortcutSettingsStore((state) => state.values[conuid]);
  useEffect(() => {
    if (conuid && !settings) void loadShortcutSettings(conuid);
  }, [conuid, settings]);
  return settings ?? DEFAULT_SHORTCUT_SETTINGS;
}

/** 테스트용: 읽어 둔 설정을 비운다 */
export function resetShortcutSettingsStore(): void {
  loading.clear();
  useShortcutSettingsStore.setState({ values: {} });
}
