/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DbPreferencesDialog } from '@/pages/database/workspace/tools/DbPreferencesDialog';

const api = vi.hoisted(() => ({ fetchPreference: vi.fn(), savePreference: vi.fn(), renderTemplate: vi.fn() }));
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchPreference: api.fetchPreference, savePreference: api.savePreference, renderTemplate: api.renderTemplate }));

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

describe('DB 설정 대화상자 > 코드 생성 설정', () => {
  beforeEach(() => {
    api.fetchPreference.mockReset().mockResolvedValue(JSON.stringify(SAVED));
    api.savePreference.mockReset().mockResolvedValue(undefined);
    api.renderTemplate.mockReset().mockImplementation(fakeRender);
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
    await waitFor(() => expect(api.savePreference).toHaveBeenCalledTimes(1));
    const [conuid, key, value] = api.savePreference.mock.calls[0];
    expect([conuid, key]).toEqual(['c1', 'main.contextmenu.serviceobject']);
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
    expect(api.savePreference).not.toHaveBeenCalled();
  });

  it('예전 Handlebars 템플릿이면 실행하지 않고 기본값으로 다시 만들도록 안내한다', async () => {
    api.fetchPreference.mockResolvedValue(JSON.stringify([{ name: 'Java', templateInfos: [{ name: 'VO', viewMode: 'editor', main: 'class {{table.name}}' }] }]));
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const alert = await screen.findByRole('alert');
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

  it('메뉴 추가 / 삭제, 기본값으로는 빈 값을 저장하고 다시 읽는다', async () => {
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });

    await userEvent.click(screen.getByRole('button', { name: '메뉴 추가' }));
    expect(screen.getByLabelText('메뉴 이름')).toHaveValue('새 메뉴');
    await userEvent.click(within(tree).getByRole('button', { name: 'Java 삭제' }));
    expect(within(tree).queryByRole('button', { name: 'Java' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.savePreference).toHaveBeenCalledWith('c1', 'main.contextmenu.serviceobject', ''));
    expect(api.fetchPreference).toHaveBeenCalledTimes(2);
    expect(await within(await screen.findByRole('list', { name: '코드 생성 메뉴' })).findByRole('button', { name: 'Java' })).toBeInTheDocument();
  });

  it('고급 설정(JSON)에서 다른 설정 값을 볼 수 있다', async () => {
    api.fetchPreference.mockImplementation(async (_c: string, key: string) => (key === 'main.database.setting' ? '{"layout":1}' : JSON.stringify(SAVED)));
    render(<DbPreferencesDialog conuid="c1" open onClose={() => {}} />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: '고급 설정(JSON)' }));
    await waitFor(() => expect(screen.getByLabelText('화면 설정 값(JSON)')).toHaveValue('{\n  "layout": 1\n}'));
  });
});
