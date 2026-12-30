import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DbPreferencesDialog } from '@/pages/database/workspace/tools/DbPreferencesDialog';
import {
  DEFAULT_SHORTCUT_SETTINGS,
  duplicatedShortcuts,
  eventToShortcut,
  matchesShortcut,
  normalizeShortcut,
  normalizeShortcutSettings,
  parseShortcutSettings,
  resetShortcutSettingsStore,
  shortcutProblem,
  toMonacoKeybinding,
  validateShortcuts,
  withShortcut,
} from '@/pages/database/workspace/tools/shortcutSettings';

const api = vi.hoisted(() => ({ fetchPreference: vi.fn(), savePreference: vi.fn(), renderTemplate: vi.fn() }));
vi.mock('@/common/components/tree/DaraTreeView', () => import('../mocks/daraTreeView'));
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchPreference: api.fetchPreference, savePreference: api.savePreference, renderTemplate: api.renderTemplate }));
vi.mock('@/pages/database/workspace/apis', () => ({ formatSql: vi.fn() }));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true) }));
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, label }: { value: string; label: string }) => <pre aria-label={label}>{value}</pre>,
}));

const key = (init: Partial<{ key: string; code: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }>) =>
  ({ key: '', code: '', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...init });

describe('단축키 설정 값', () => {
  it('단축키 문자열을 정해진 꼴로 맞춘다', () => {
    expect(normalizeShortcut('shift+ctrl+s')).toBe('Ctrl+Shift+S');
    expect(normalizeShortcut('alt+ENTER')).toBe('Alt+Enter');
    expect(normalizeShortcut('F9')).toBe('F9');
    expect(normalizeShortcut('')).toBe('');
    // 글자 키는 Ctrl 이나 Alt 가 있어야 한다
    expect(normalizeShortcut('S')).toBeNull();
    expect(normalizeShortcut('Shift+S')).toBeNull();
    expect(normalizeShortcut('Ctrl+Space')).toBeNull();
    expect(normalizeShortcut('Ctrl+Ctrl+S')).toBeNull();
    expect(normalizeShortcut(12)).toBeNull();
  });

  it('브라우저 / 편집기 기본 단축키는 쓸 수 없다', () => {
    expect(shortcutProblem('Ctrl+Shift+E')).toBeNull();
    expect(shortcutProblem('')).toBeNull();
    expect(shortcutProblem('Ctrl+W')).toContain('브라우저');
    expect(shortcutProblem('F5')).toContain('브라우저');
    expect(shortcutProblem('Ctrl+C')).toContain('편집기 기본');
    expect(shortcutProblem('Shift+S')).toContain('쓸 수 없는 조합');
  });

  it('키 입력을 단축키로 바꾼다', () => {
    expect(eventToShortcut(key({ key: 'Enter', code: 'Enter', ctrlKey: true }))).toBe('Ctrl+Enter');
    // Alt / Shift 와 함께 누르면 key 가 바뀌어도 물리 키로 읽는다
    expect(eventToShortcut(key({ key: 'Ï', code: 'KeyF', shiftKey: true, altKey: true }))).toBe('Shift+Alt+F');
    expect(eventToShortcut(key({ key: 's', code: 'KeyS', metaKey: true }))).toBe('Ctrl+S');
    expect(eventToShortcut(key({ key: 'F9', code: 'F9' }))).toBe('F9');
    // 조합 키만 누른 상태
    expect(eventToShortcut(key({ key: 'Control', code: 'ControlLeft', ctrlKey: true }))).toBeNull();
    expect(matchesShortcut(key({ key: 's', code: 'KeyS', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+S')).toBe(true);
    expect(matchesShortcut(key({ key: 's', code: 'KeyS', ctrlKey: true }), 'Ctrl+Shift+S')).toBe(false);
    expect(matchesShortcut(key({ key: 's', code: 'KeyS', ctrlKey: true }), '')).toBe(false);
  });

  it('저장된 값이 없거나 틀리면 기본값, 겹치면 뒤의 것을 비운다', () => {
    expect(parseShortcutSettings('')).toEqual(DEFAULT_SHORTCUT_SETTINGS);
    expect(parseShortcutSettings('{oops')).toEqual(DEFAULT_SHORTCUT_SETTINGS);
    expect(normalizeShortcutSettings({ run: 'F9', format: 'Ctrl+C', save: '', explain: 'ctrl+e' })).toEqual({ ...DEFAULT_SHORTCUT_SETTINGS, run: 'F9', save: '', explain: 'Ctrl+E' });
    expect(normalizeShortcutSettings({ run: 'Ctrl+S' })).toEqual({ ...DEFAULT_SHORTCUT_SETTINGS, run: 'Ctrl+S', save: '' });
  });

  it('겹치는 단축키와 쓸 수 없는 단축키를 알려 준다', () => {
    expect(validateShortcuts(DEFAULT_SHORTCUT_SETTINGS)).toBeNull();
    const duplicated = { ...DEFAULT_SHORTCUT_SETTINGS, explain: 'Ctrl+Enter' };
    expect(duplicatedShortcuts(duplicated)).toEqual([['run', 'explain']]);
    expect(validateShortcuts(duplicated)).toMatchObject({ command: 'explain' });
    expect(validateShortcuts({ ...DEFAULT_SHORTCUT_SETTINGS, cancel: 'Ctrl+W' })).toMatchObject({ command: 'cancel' });
  });

  it('Monaco keybinding 값과 버튼 설명으로 바꾼다', () => {
    const keys = { KeyMod: { CtrlCmd: 2048, Shift: 1024, Alt: 512 }, KeyCode: { KeyS: 49, Enter: 3, F9: 67, Digit1: 22 } };
    expect(toMonacoKeybinding('Ctrl+Shift+S', keys)).toBe(2048 | 1024 | 49);
    expect(toMonacoKeybinding('Ctrl+Enter', keys)).toBe(2048 | 3);
    expect(toMonacoKeybinding('F9', keys)).toBe(67);
    expect(toMonacoKeybinding('Alt+1', keys)).toBe(512 | 22);
    expect(toMonacoKeybinding('', keys)).toBeNull();
    expect(withShortcut('실행', 'Ctrl+Enter')).toBe('실행 (Ctrl+Enter)');
    expect(withShortcut('실행계획', '')).toBe('실행계획');
  });
});

describe('설정 대화상자 > 단축키 설정', () => {
  beforeEach(() => {
    resetShortcutSettingsStore();
    api.fetchPreference.mockReset().mockImplementation(async (_c: string, prefKey: string) => (prefKey === 'main.sqleditor.shortcut' ? JSON.stringify({ run: 'F9' }) : '[]'));
    api.savePreference.mockReset().mockResolvedValue(undefined);
  });

  async function openShortcutSettings() {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: 'Editor 설정' }));
    await userEvent.click(screen.getByRole('button', { name: '단축키 설정' }));
    await screen.findByRole('table', { name: '단축키 설정' });
  }
  const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name: `${name} 단축키` });

  it('저장된 값을 보여 주고 키를 눌러 바꿔 적용한다', async () => {
    await openShortcutSettings();
    expect(input('실행').value).toBe('F9');
    expect(input('포맷').value).toBe('Shift+Alt+F');
    expect(input('실행계획').value).toBe('');
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();

    fireEvent.keyDown(input('실행계획'), { key: 'e', code: 'KeyE', ctrlKey: true, shiftKey: true });
    expect(input('실행계획').value).toBe('Ctrl+Shift+E');
    // Delete 로 지운다
    fireEvent.keyDown(input('포맷'), { key: 'Delete', code: 'Delete' });
    expect(input('포맷').value).toBe('');
    await userEvent.click(screen.getByRole('button', { name: '적용' }));

    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    const [conuid, prefKey, value] = api.savePreference.mock.calls[0];
    expect([conuid, prefKey]).toEqual(['c1', 'main.sqleditor.shortcut']);
    expect(JSON.parse(value)).toEqual({ ...DEFAULT_SHORTCUT_SETTINGS, run: 'F9', explain: 'Ctrl+Shift+E', format: '' });
  });

  it('겹치거나 쓸 수 없는 단축키는 저장하지 않고 이유를 보여 준다', async () => {
    await openShortcutSettings();
    fireEvent.keyDown(input('실행계획'), { key: 's', code: 'KeyS', ctrlKey: true });
    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(await screen.findByText(/함께 쓸 수 없습니다/)).toBeInTheDocument();
    expect(api.savePreference).not.toHaveBeenCalled();

    fireEvent.keyDown(input('실행계획'), { key: 'w', code: 'KeyW', ctrlKey: true });
    expect(await screen.findByText(/브라우저가 쓰는 단축키라 설정할 수 없습니다/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(api.savePreference).not.toHaveBeenCalled();
  });

  it('기본값으로 되돌린다', async () => {
    await openShortcutSettings();
    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    expect(JSON.parse(api.savePreference.mock.calls[0][2])).toEqual(DEFAULT_SHORTCUT_SETTINGS);
    await waitFor(() => expect(input('실행').value).toBe('Ctrl+Enter'));
  });
});
