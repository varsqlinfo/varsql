/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DbPreferencesDialog } from '@/pages/database/workspace/tools/DbPreferencesDialog';
import { DEFAULT_EDITOR_SETTINGS, resetEditorSettingsStore } from '@/pages/database/workspace/tools/editorSettings';
import { editorFormFields, fromEditorFormValues, toEditorFormValues } from '@/pages/database/workspace/tools/EditorSettingsSection';

const api = vi.hoisted(() => ({ fetchPreference: vi.fn(), savePreference: vi.fn(), renderTemplate: vi.fn(), fetchUserCodeTemplates: vi.fn(), saveUserCodeTemplates: vi.fn() }));
vi.mock('@/common/components/tree/DaraTreeView', () => import('../mocks/daraTreeView'));
vi.mock('@/pages/database/workspace/apis/tools', () => ({ ...api }));

/** 서버 JEXL 실행 대신 : ${table.name}, ${h:join(h:names(columns), ' ')} 만 바꾸고 '(' 가 짝이 안 맞으면 문법 오류 */
async function fakeRender(_conuid: string, template: string, data: { table: { name: string }; columns: { name: string }[] }) {
  if ((template.match(/\(/g) ?? []).length !== (template.match(/\)/g) ?? []).length) throw new Error('문법 오류 (1줄 3열) : in \'(\'');
  return template
    .replace('${table.name}', data.table.name)
    .replace('${h:join(h:names(columns), \' \')}', data.columns.map((c) => c.name).join(' '))
    .trim();
}
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true) }));
// Monaco 대신 textarea(편집) / pre(보기)
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, label, onChange }: { value: string; label: string; onChange?: (v: string) => void }) => (onChange
    ? <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    : <pre aria-label={label}>{value}</pre>),
}));

const SAVED = [{ name: 'Java', templateInfos: [{ name: 'VO', viewMode: 'editor', main: 'class ${table.name}' }] }];
/** 내 템플릿(개인 범위) 응답. inherited : 함께 보이는 공통 / DB 메뉴 */
const mine = (groups: unknown = SAVED) => ({
  value: JSON.stringify(groups),
  inherited: [{ scope: 'SYSTEM', name: 'mybatis', templateCount: 3 }, { scope: 'DB', name: 'team', templateCount: 1 }],
});

describe('설정 대화상자 > 코드 생성 설정', () => {
  beforeEach(() => {
    api.fetchPreference.mockReset().mockResolvedValue(JSON.stringify(SAVED));
    api.savePreference.mockReset().mockResolvedValue(undefined);
    api.fetchUserCodeTemplates.mockReset().mockResolvedValue(mine());
    api.saveUserCodeTemplates.mockReset().mockResolvedValue(undefined);
    api.renderTemplate.mockReset().mockImplementation(fakeRender);
  });

  it('내 템플릿만 고치고, 물려받는 공통 / DB 메뉴는 안내로 보여 준다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });
    // 편집 목록에는 내 메뉴만 있다
    expect(within(tree).getByRole('button', { name: 'Java' })).toBeInTheDocument();
    expect(within(tree).queryByRole('button', { name: 'mybatis' })).not.toBeInTheDocument();

    const inherited = within(screen.getByRole('list', { name: '물려받는 메뉴' })).getAllByRole('listitem').map((item) => item.textContent);
    expect(inherited).toEqual(['mybatis공통 · 하위 메뉴 3개', 'teamDB · 하위 메뉴 1개']);
    expect(api.fetchUserCodeTemplates).toHaveBeenCalledWith('c1');
    // 합친 값(설정 키)은 읽지 않는다
    expect(api.fetchPreference).not.toHaveBeenCalledWith('c1', 'main.contextmenu.serviceobject');
  });

  it('내 템플릿이 없으면 빈 목록 안내를 보여 준다', async () => {
    api.fetchUserCodeTemplates.mockResolvedValue(mine([]));
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });
    expect(within(tree).queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText(/내 템플릿이 없습니다\./)).toBeInTheDocument();
  });

  it('메뉴 트리와 템플릿, 예제 결과를 보여 주고 편집해서 적용한다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);

    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });
    expect(within(tree).getByRole('button', { name: 'Java' })).toBeInTheDocument();
    // 첫 하위 메뉴가 열려 있다
    expect(screen.getByLabelText('하위 메뉴 이름')).toHaveValue('VO');
    await waitFor(() => expect(screen.getByLabelText('결과 확인')).toHaveTextContent('class test_table'));

    // 적용은 바뀐 게 있어야 누를 수 있다
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();

    // 하위 메뉴 추가 → 이름 / 보기 방식 / 템플릿 입력
    await userEvent.click(screen.getByRole('button', { name: 'Java 하위 메뉴 추가' }));
    const name = screen.getByLabelText('하위 메뉴 이름');
    await userEvent.clear(name);
    await userEvent.type(name, 'cols');
    await userEvent.click(screen.getByLabelText('결과 창'));
    const editor = screen.getByLabelText('템플릿');
    await userEvent.click(editor);
    await userEvent.paste('${h:join(h:names(columns), \' \')}');
    await waitFor(() => expect(screen.getByLabelText('결과 확인')).toHaveTextContent('test_id link_id'));

    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => expect(api.saveUserCodeTemplates).toHaveBeenCalledTimes(1));
    const [conuid, value] = api.saveUserCodeTemplates.mock.calls[0];
    expect(conuid).toBe('c1');
    expect(JSON.parse(value)).toEqual([{ name: 'Java', templateInfos: [
      SAVED[0].templateInfos[0],
      { name: 'cols', viewMode: 'dialog', main: '${h:join(h:names(columns), \' \')}' },
    ] }]);
  });

  it('템플릿 오류가 있으면 저장하지 않고 그 항목을 알려 준다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const editor = await screen.findByLabelText('템플릿');
    await userEvent.clear(editor);
    await userEvent.click(editor);
    await userEvent.paste('${h:camelCase(}');

    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(await screen.findByText(/Java > VO : 템플릿 오류 - 문법 오류/)).toBeInTheDocument();
    expect(api.saveUserCodeTemplates).not.toHaveBeenCalled();
  });

  it('예전 Handlebars 템플릿이면 실행하지 않고 기본값으로 다시 만들도록 안내한다', async () => {
    api.fetchUserCodeTemplates.mockResolvedValue(mine([{ name: 'Java', templateInfos: [{ name: 'VO', viewMode: 'editor', main: 'class {{table.name}}' }] }]));
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const alert = (await screen.findAllByRole('alert')).find((item) => item.textContent?.includes('예전 Handlebars 형식'))!;
    expect(alert).toHaveTextContent('예전 Handlebars 형식');
    expect(within(alert).getByRole('button', { name: '기본값으로' })).toBeInTheDocument();
    expect(await screen.findByText(/템플릿 오류 : 예전 Handlebars/)).toBeInTheDocument();
    expect(api.renderTemplate).not.toHaveBeenCalled();
  });

  it('도움말은 JEXL 템플릿 도움말 창을 연다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: '도움말' }));
    const help = await screen.findByRole('article', { name: '코드 생성 템플릿' });
    expect(help).toHaveTextContent('table.name');
    await userEvent.click(screen.getByRole('button', { name: '도우미 함수(h:)' }));
    expect(await screen.findByRole('article', { name: '도우미 함수(h:)' })).toHaveTextContent('camelCase');
  });

  it('메뉴 추가 / 삭제, 기본값으로는 내 템플릿을 비우고 다시 읽는다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });

    await userEvent.click(screen.getByRole('button', { name: '메뉴 추가' }));
    expect(screen.getByLabelText('메뉴 이름')).toHaveValue('새 메뉴');
    await userEvent.click(within(tree).getByRole('button', { name: 'Java 삭제' }));
    expect(within(tree).queryByRole('button', { name: 'Java' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.saveUserCodeTemplates).toHaveBeenCalledWith('c1', ''));
    expect(api.fetchUserCodeTemplates).toHaveBeenCalledTimes(2);
    expect(await within(await screen.findByRole('list', { name: '코드 생성 메뉴' })).findByRole('button', { name: 'Java' })).toBeInTheDocument();
  });

  it('트리에서 끌어 놓으면 메뉴 순서가 바뀌고, 하위 메뉴를 다른 메뉴로는 옮기지 않는다', async () => {
    const { treeMock } = await import('../mocks/daraTreeView');
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: '메뉴 추가' }));
    const texts = () => within(tree).getAllByRole('listitem').map((item) => item.textContent);
    expect(texts()).toEqual(['Java', 'VO', '새 메뉴']);
    const id = (text: string) => treeMock.items.find((item) => item.text === text)!.id;

    // 하위 메뉴(VO)를 다른 메뉴 안으로 : 그대로
    act(() => treeMock.onMove?.(id('VO'), id('새 메뉴'), 'child'));
    expect(texts()).toEqual(['Java', 'VO', '새 메뉴']);

    // 메뉴를 다른 메뉴 앞으로
    act(() => treeMock.onMove?.(id('새 메뉴'), id('Java'), 'prev'));
    expect(texts()).toEqual(['새 메뉴', 'Java', 'VO']);
  });

  it('대화상자 제목은 설정이고 고급 설정 메뉴는 없다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    expect(await screen.findByRole('dialog', { name: '설정' })).toBeInTheDocument();
    const menu = within(screen.getByRole('navigation', { name: '설정 메뉴' }));
    expect(menu.getAllByRole('button').map((button) => button.textContent)).toEqual(['코드 생성 설정', 'Editor 설정', 'SQL 포맷 설정']);

    // Editor 설정은 처음에 닫혀 있고, 눌러서 하위 메뉴(기본 설정, 단축키 설정)를 열고 닫는다
    const group = menu.getByRole('button', { name: 'Editor 설정' });
    expect(group).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');
    expect(menu.getAllByRole('button').map((button) => button.textContent)).toEqual(['코드 생성 설정', 'Editor 설정', '기본 설정', '단축키 설정', 'SQL 포맷 설정']);
    await userEvent.click(group);
    expect(menu.queryByRole('button', { name: '단축키 설정' })).not.toBeInTheDocument();
  });
});

describe('설정 대화상자 > Editor 설정', () => {
  beforeEach(() => {
    resetEditorSettingsStore();
    api.fetchPreference.mockReset().mockImplementation(async (_c: string, key: string) => (key === 'main.sqleditor.setting' ? JSON.stringify({ fontSize: 15, tabSize: 2, insertSpaces: false }) : JSON.stringify(SAVED)));
    api.savePreference.mockReset().mockResolvedValue(undefined);
    api.fetchUserCodeTemplates.mockReset().mockResolvedValue(mine());
    api.saveUserCodeTemplates.mockReset().mockResolvedValue(undefined);
    api.renderTemplate.mockReset().mockImplementation(fakeRender);
  });

  // daracl form 은 입력 name 앞에 df_ 를 붙인다
  const field = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[name="df_${name}"]`)!;

  async function openEditorSettings() {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: 'Editor 설정' }));
    await userEvent.click(screen.getByRole('button', { name: '기본 설정' }));
    await screen.findByRole('form', { name: 'Editor 설정' });
  }

  it('ui-form 으로 그리고 글꼴은 선택, 글자 크기는 숫자 입력이다', async () => {
    await openEditorSettings();
    const font = field<HTMLSelectElement>('fontFamily');
    expect(font.tagName).toBe('SELECT');
    expect([...font.options].map((option) => option.textContent?.trim()).slice(0, 3)).toEqual(['기본 글꼴', 'Consolas', 'D2Coding']);
    expect(font.value).toBe('');
    expect(field<HTMLInputElement>('fontSize').classList.contains('df-number')).toBe(true);
  });

  it('저장된 값을 보여 주고 고쳐서 적용한다', async () => {
    await openEditorSettings();
    expect(field<HTMLInputElement>('fontSize').value).toBe('15');
    expect(field<HTMLSelectElement>('tabSize').value).toBe('2');
    expect(field<HTMLSelectElement>('insertSpaces').value).toBe('tab');
    // 바뀐 것이 없으면 적용할 수 없다
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();

    await userEvent.clear(field('fontSize'));
    await userEvent.type(field('fontSize'), '18');
    await userEvent.selectOptions(field('fontFamily'), 'D2Coding');
    await userEvent.selectOptions(field('tabSize'), '4');
    await userEvent.click(field('lineNumbers'));
    await waitFor(() => expect(screen.getByLabelText('미리 보기')).toHaveStyle({ fontSize: '18px' }));
    await userEvent.click(screen.getByRole('button', { name: '적용' }));

    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    const [conuid, key, value] = api.savePreference.mock.calls[0];
    expect([conuid, key]).toEqual(['c1', 'main.sqleditor.setting']);
    expect(JSON.parse(value)).toEqual({ fontSize: 18, fontFamily: 'D2Coding', tabSize: 4, insertSpaces: false, wordWrap: false, minimap: false, lineNumbers: false, renderWhitespace: 'none' });
  });

  it('글자 크기가 범위를 벗어나면 저장하지 않는다', async () => {
    await openEditorSettings();
    await userEvent.clear(field('fontSize'));
    await userEvent.type(field('fontSize'), '99');
    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(api.savePreference).not.toHaveBeenCalled();
  });

  it('기본값으로 되돌린다', async () => {
    await openEditorSettings();
    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    expect(JSON.parse(api.savePreference.mock.calls[0][2])).toEqual(DEFAULT_EDITOR_SETTINGS);
    await waitFor(() => expect(field<HTMLInputElement>('fontSize').value).toBe('13'));
  });

  it('목록에 없는 저장된 글꼴도 고를 수 있게 남긴다', () => {
    const list = (editorFormFields('나눔고딕코딩')[0].listItem as { list: { value: string }[] }).list.map((item) => item.value);
    expect(list.slice(0, 2)).toEqual(['', '나눔고딕코딩']);
    expect(fromEditorFormValues({ ...toEditorFormValues(DEFAULT_EDITOR_SETTINGS), fontSize: 'x', minimap: 'Y' }, DEFAULT_EDITOR_SETTINGS)).toEqual({ ...DEFAULT_EDITOR_SETTINGS, minimap: true });
  });
});
