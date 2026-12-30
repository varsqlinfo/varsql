/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import CodeTemplatesPage from '@/pages/manager/pages/CodeTemplatesPage';

const api = vi.hoisted(() => ({ fetchCodeTemplates: vi.fn(), saveCodeTemplates: vi.fn(), renderCodeTemplate: vi.fn(), fetchDatabaseOptions: vi.fn() }));
vi.mock('@/common/components/tree/DaraTreeView', () => import('../mocks/daraTreeView'));
vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true) }));
// Monaco 대신 textarea(편집) / pre(보기)
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, label, onChange }: { value: string; label: string; onChange?: (v: string) => void }) => (onChange
    ? <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    : <pre aria-label={label}>{value}</pre>),
}));

const group = (name: string, main = 'class ${table.name}') => ({ name, templateInfos: [{ name: 'VO', viewMode: 'editor', main }] });

describe('매니저 > 코드 생성 템플릿', () => {
  beforeEach(() => {
    api.fetchDatabaseOptions.mockReset().mockResolvedValue([{ vconnid: '00001', vname: 'alpha' }, { vconnid: '00002', vname: 'beta' }]);
    api.fetchCodeTemplates.mockReset().mockImplementation(async (scope: string, vconnid?: string) => (scope === 'SYSTEM'
      ? { value: JSON.stringify([group('default-menu')]), usingDefault: true }
      : { value: JSON.stringify(vconnid === '00002' ? [group('beta-menu')] : []), usingDefault: false }));
    api.saveCodeTemplates.mockReset().mockResolvedValue(undefined);
    api.renderCodeTemplate.mockReset().mockImplementation(async (template: string) => template.replace('${table.name}', 'test_table'));
    vi.mocked(confirmDialog).mockReset().mockResolvedValue(true);
  });
  afterEach(cleanup);

  it('공통 범위를 먼저 보여 주고, 저장한 것이 없으면 기본 템플릿임을 알린다', async () => {
    render(<CodeTemplatesPage />);
    const tree = await screen.findByRole('list', { name: '코드 생성 메뉴' });
    expect(within(tree).getByRole('button', { name: 'default-menu' })).toBeInTheDocument();
    expect(screen.getByText(/저장한 공통 템플릿이 없어 기본 템플릿을 보여 줍니다/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '공통' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('DB 선택')).not.toBeInTheDocument();
    expect(api.fetchCodeTemplates).toHaveBeenCalledWith('SYSTEM', undefined);
    // 결과 확인은 매니저 API 로 실행한다(접속 없이)
    await waitFor(() => expect(screen.getByLabelText('결과 확인')).toHaveTextContent('class test_table'));
  });

  it('공통을 고쳐 적용하면 SYSTEM 범위로 저장하고 기본 템플릿 안내를 지운다', async () => {
    render(<CodeTemplatesPage />);
    const name = await screen.findByLabelText('하위 메뉴 이름');
    await userEvent.clear(name);
    await userEvent.type(name, 'DTO');
    await userEvent.click(screen.getByRole('button', { name: '적용' }));

    await waitFor(() => expect(api.saveCodeTemplates).toHaveBeenCalledTimes(1));
    const [scope, vconnid, value] = api.saveCodeTemplates.mock.calls[0];
    expect([scope, vconnid]).toEqual(['SYSTEM', undefined]);
    expect(JSON.parse(value)[0].templateInfos[0].name).toBe('DTO');
    await waitFor(() => expect(screen.queryByText(/저장한 공통 템플릿이 없어/)).not.toBeInTheDocument());
  });

  it('DB 별 범위는 고른 DB 의 템플릿을 읽고 그 DB 로 저장한다', async () => {
    render(<CodeTemplatesPage />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: 'DB 별' }));

    // 첫 DB 는 템플릿이 없다
    await waitFor(() => expect(api.fetchCodeTemplates).toHaveBeenCalledWith('DB', '00001'));
    expect(await screen.findByText(/이 DB 의 템플릿이 없습니다/)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('DB 선택'), '00002');
    expect(await within(await screen.findByRole('list', { name: '코드 생성 메뉴' })).findByRole('button', { name: 'beta-menu' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '메뉴 추가' }));
    await userEvent.click(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => expect(api.saveCodeTemplates).toHaveBeenCalledTimes(1));
    const [scope, vconnid, value] = api.saveCodeTemplates.mock.calls[0];
    expect([scope, vconnid]).toEqual(['DB', '00002']);
    expect(JSON.parse(value).map((item: { name: string }) => item.name)).toEqual(['beta-menu', '새 메뉴']);
  });

  it('적용하지 않은 변경이 있으면 물어보고, 취소하면 범위를 바꾸지 않는다', async () => {
    render(<CodeTemplatesPage />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: '메뉴 추가' }));

    vi.mocked(confirmDialog).mockResolvedValueOnce(false);
    await userEvent.click(screen.getByRole('button', { name: 'DB 별' }));
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ title: '대상 바꾸기' }));
    expect(screen.getByRole('button', { name: '공통' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.fetchCodeTemplates).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'DB 별' }));
    await waitFor(() => expect(api.fetchCodeTemplates).toHaveBeenCalledWith('DB', '00001'));
  });

  it('기본값으로는 그 범위를 비운다', async () => {
    render(<CodeTemplatesPage />);
    await screen.findByRole('list', { name: '코드 생성 메뉴' });
    await userEvent.click(screen.getByRole('button', { name: '기본값으로' }));
    await waitFor(() => expect(api.saveCodeTemplates).toHaveBeenCalledWith('SYSTEM', undefined, ''));
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('공통 템플릿을 기본 템플릿으로') }));
  });
});
