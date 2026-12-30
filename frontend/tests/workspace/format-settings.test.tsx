import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DbPreferencesDialog } from '@/pages/database/workspace/tools/DbPreferencesDialog';
import {
  DEFAULT_FORMAT_SETTINGS,
  getFormatSettings,
  normalizeFormatSettings,
  parseFormatSettings,
  resetFormatSettingsStore,
  toFormatParams,
} from '@/pages/database/workspace/tools/formatSettings';
import { FORMAT_SAMPLE_SQL, fromFormatFormValues, toFormatFormValues } from '@/pages/database/workspace/tools/FormatSettingsSection';

const api = vi.hoisted(() => ({ fetchPreference: vi.fn(), savePreference: vi.fn(), renderTemplate: vi.fn(), formatSql: vi.fn() }));
vi.mock('@/common/components/tree/DaraTreeView', () => import('../mocks/daraTreeView'));
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchPreference: api.fetchPreference, savePreference: api.savePreference, renderTemplate: api.renderTemplate }));
vi.mock('@/pages/database/workspace/apis', () => ({ formatSql: api.formatSql }));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true) }));
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, label }: { value: string; label: string }) => <pre aria-label={label}>{value}</pre>,
}));

const SAVED = { keywordCase: 'UPPER', indentSize: 4, useTabs: false, commaPosition: 'LEADING', logicalOperatorNewline: 'BEFORE', maxInlineWidth: 80, linesBetweenStatements: 2, keepComments: true };

describe('SQL 포맷 설정 값', () => {
  it('값이 없거나 JSON 이 아니면 기본값', () => {
    expect(parseFormatSettings('')).toEqual(DEFAULT_FORMAT_SETTINGS);
    expect(parseFormatSettings(null)).toEqual(DEFAULT_FORMAT_SETTINGS);
    expect(parseFormatSettings('{oops')).toEqual(DEFAULT_FORMAT_SETTINGS);
  });

  it('틀린 항목만 기본값으로 바꾼다', () => {
    expect(normalizeFormatSettings({ keywordCase: 'lower', indentSize: 3, useTabs: 'yes', commaPosition: 'LEADING', maxInlineWidth: 5000, linesBetweenStatements: 9, keepComments: false })).toEqual({
      ...DEFAULT_FORMAT_SETTINGS,
      commaPosition: 'LEADING',
      keepComments: false,
    });
    expect(normalizeFormatSettings(SAVED)).toEqual(SAVED);
  });

  it('포맷 요청 파라미터로 바꾼다', () => {
    expect(toFormatParams(normalizeFormatSettings({ ...SAVED, useTabs: true }))).toEqual({
      keywordCase: 'UPPER',
      indentSize: '4',
      useTabs: 'true',
      commaPosition: 'LEADING',
      logicalOperatorNewline: 'BEFORE',
      maxInlineWidth: '80',
      linesBetweenStatements: '2',
      keepComments: 'true',
    });
  });

  it('폼 값과 서로 바꾼다. 탭 들여쓰기는 칸 수를 남긴다', () => {
    const settings = normalizeFormatSettings(SAVED);
    expect(fromFormatFormValues(toFormatFormValues(settings), DEFAULT_FORMAT_SETTINGS)).toEqual(settings);
    expect(fromFormatFormValues({ ...toFormatFormValues(settings), indent: 'tab', maxInlineWidth: 'x', keepComments: '' }, settings)).toEqual({ ...settings, useTabs: true, keepComments: false });
  });
});

describe('SQL 포맷 설정 읽기', () => {
  beforeEach(() => {
    resetFormatSettingsStore();
    api.fetchPreference.mockReset().mockResolvedValue(JSON.stringify(SAVED));
  });

  it('한 번 읽은 설정은 다시 읽지 않는다(편집기의 SQL 포맷이 쓴다)', async () => {
    expect(await getFormatSettings('c1')).toEqual(SAVED);
    expect(await getFormatSettings('c1')).toEqual(SAVED);
    expect(api.fetchPreference).toHaveBeenCalledTimes(1);
    expect(api.fetchPreference).toHaveBeenCalledWith('c1', 'main.sqlformat.setting');
  });

  it('읽지 못하면 기본값', async () => {
    api.fetchPreference.mockRejectedValue(new Error('x'));
    expect(await getFormatSettings('c2')).toEqual(DEFAULT_FORMAT_SETTINGS);
  });
});

describe('설정 대화상자 > SQL 포맷 설정', () => {
  beforeEach(() => {
    resetFormatSettingsStore();
    api.fetchPreference.mockReset().mockImplementation(async (_c: string, key: string) => (key === 'main.sqlformat.setting' ? JSON.stringify(SAVED) : '[]'));
    api.savePreference.mockReset().mockResolvedValue(undefined);
    api.formatSql.mockReset().mockImplementation(async (_c: string, _sql: string, settings: { keywordCase: string }) => `formatted:${settings.keywordCase}`);
  });

  // daracl form 은 입력 name 앞에 df_ 를 붙인다
  const field = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[name="df_${name}"]`)!;

  async function openFormatSettings() {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: 'SQL 포맷 설정' }));
    await screen.findByRole('form', { name: 'SQL 포맷 설정' });
  }

  it('저장된 값을 보여 주고 서버 포맷 결과를 미리 보여 준다', async () => {
    await openFormatSettings();
    // 폼이 저장된 값을 다 그릴 때까지 기다린다(전체 테스트를 함께 돌리면 늦을 수 있다)
    await waitFor(() => expect(field<HTMLSelectElement>('keywordCase').value).toBe('UPPER'));
    expect(field<HTMLSelectElement>('indent').value).toBe('4');
    expect(field<HTMLSelectElement>('commaPosition').value).toBe('LEADING');
    expect(field<HTMLInputElement>('maxInlineWidth').value).toBe('80');
    expect(field<HTMLSelectElement>('linesBetweenStatements').value).toBe('2');
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();
    await waitFor(() => expect(screen.getByLabelText('미리 보기')).toHaveTextContent('formatted:UPPER'));
    expect(api.formatSql).toHaveBeenCalledWith('c1', FORMAT_SAMPLE_SQL, SAVED);
  });

  it('고쳐서 적용하면 저장하고, 편집기의 SQL 포맷이 그 값을 쓴다', async () => {
    await openFormatSettings();
    await userEvent.selectOptions(field('keywordCase'), 'LOWER');
    await userEvent.selectOptions(field('indent'), 'tab');
    await userEvent.selectOptions(field('commaPosition'), 'TRAILING');
    await waitFor(() => expect(screen.getByLabelText('미리 보기')).toHaveTextContent('formatted:LOWER'));
    await userEvent.click(screen.getByRole('button', { name: '적용' }));

    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    const [conuid, key, value] = api.savePreference.mock.calls[0];
    const expected = { ...SAVED, keywordCase: 'LOWER', useTabs: true, commaPosition: 'TRAILING' };
    expect([conuid, key]).toEqual(['c1', 'main.sqlformat.setting']);
    expect(JSON.parse(value)).toEqual(expected);
    // 서버에서 다시 읽지 않고 저장한 값을 준다
    api.fetchPreference.mockClear();
    expect(await getFormatSettings('c1')).toEqual(expected);
    expect(api.fetchPreference).not.toHaveBeenCalled();
  });

  it('키 입력 없이 값이 바뀌어도(붙여넣기) 미리 보기를 다시 만든다', async () => {
    await openFormatSettings();
    await waitFor(() => expect(api.formatSql).toHaveBeenCalledTimes(1));
    const width = field<HTMLInputElement>('maxInlineWidth');
    width.value = '120';
    fireEvent.input(width);
    await waitFor(() => expect(api.formatSql).toHaveBeenLastCalledWith('c1', FORMAT_SAMPLE_SQL, { ...SAVED, maxInlineWidth: 120 }));
    expect(screen.getByRole('button', { name: '적용' })).toBeEnabled();
  });

  it('한 줄 최대 길이가 범위를 벗어나면 저장하지 않는다', async () => {
    await openFormatSettings();
    await userEvent.clear(field('maxInlineWidth'));
    await userEvent.type(field('maxInlineWidth'), '5000');
    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(api.savePreference).not.toHaveBeenCalled();
  });

  it('기본값으로 되돌린다', async () => {
    await openFormatSettings();
    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    expect(JSON.parse(api.savePreference.mock.calls[0][2])).toEqual(DEFAULT_FORMAT_SETTINGS);
    await waitFor(() => expect(field<HTMLSelectElement>('keywordCase').value).toBe('PRESERVE'));
  });
});
