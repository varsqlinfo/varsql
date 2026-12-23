import type { PanelHandle } from '@daracl/layout/react';
import type { WorkspaceComponentMeta } from '@/pages/database/workspace/plugins/core/WorkspaceComponent';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// 무거운 패널은 이름만 그린다(등록 표와 공통 클래스만 본다)
vi.mock('@/pages/database/workspace/plugins/glossary/GlossaryPanel', () => ({ GlossaryPanel: () => <div>glossary</div> }));
vi.mock('@/pages/database/workspace/plugins/history/HistoryPanel', () => ({ HistoryPanel: () => <div>history</div> }));
vi.mock('@/pages/database/workspace/plugins/board/DbBoardPanel', () => ({ DbBoardPanel: () => <div>board</div> }));
vi.mock('@/pages/database/workspace/plugins/ai/AiSqlChatPanel', () => ({
  AiSqlChatPanel: ({ hasEditor, onClose }: { hasEditor: boolean; onClose: () => void }) => (
    <button type="button" data-testid="ai" onClick={onClose}>{hasEditor ? 'editor' : 'no-editor'}</button>
  ),
}));
vi.mock('@/pages/database/workspace/store', () => ({ useWorkspace: (selector: (state: { conuid: string }) => unknown) => selector({ conuid: 'C1' }) }));

const { componentPanel } = await import('@/pages/database/workspace/plugins/core/ComponentHost');
const { WorkspaceComponent } = await import('@/pages/database/workspace/plugins/core/WorkspaceComponent');
const { componentAnchor, openWorkspaceComponent, WORKSPACE_COMPONENTS, workspaceComponentMeta, workspaceComponentMetas, workspaceComponentPanels } = await import('@/pages/database/workspace/plugins');
const { setAiEditorBridge } = await import('@/pages/database/workspace/plugins/ai/aiEditorBridge');
const { goldenLayoutOptions, panelTitles } = await import('@/pages/database/workspace/layoutStorage');

const panelOf = (id: string, removePanel = vi.fn()) => ({ id, component: id, title: id, height: 200, width: 300, layout: { removePanel } }) as unknown as PanelHandle;

describe('WorkspaceComponent(공통 부모)', () => {
  it('init 은 한 번, render 는 그릴 때마다, 닫히면 destroy 를 부른다', () => {
    const calls: string[] = [];
    let bump: () => void = () => {};
    class Counter extends WorkspaceComponent {
      static readonly meta: WorkspaceComponentMeta = { name: 'counter', title: 'Counter' };
      private count = 0;

      protected init() {
        calls.push('init');
        bump = () => {
          this.count += 1;
          this.requestRender();
        };
      }

      render() {
        calls.push('render');
        return <p>{`${this.context.conuid}:${this.context.panel.id}:${this.count}`}</p>;
      }

      destroy() {
        calls.push('destroy');
      }
    }
    const Panel = componentPanel(Counter);
    const view = render(<Panel panel={panelOf('counter')} />);
    expect(screen.getByText('C1:counter:0')).toBeInTheDocument();

    act(() => bump());
    expect(screen.getByText('C1:counter:1')).toBeInTheDocument();
    expect(calls.filter((name) => name === 'init')).toHaveLength(1);
    expect(calls.filter((name) => name === 'render').length).toBeGreaterThanOrEqual(2);

    view.unmount();
    expect(calls.at(-1)).toBe('destroy');
  });
});

describe('컴포넌트 등록 표', () => {
  it('이름은 겹치지 않고, 메뉴 · 패널 · 제목이 표에서 나온다', () => {
    const names = workspaceComponentMetas().map((meta) => meta.name);
    expect(names).toEqual(['glossary', 'history', 'board', 'ai']);
    expect(new Set(names).size).toBe(WORKSPACE_COMPONENTS.length);
    expect(Object.keys(workspaceComponentPanels())).toEqual(names);
    expect(panelTitles()).toMatchObject({ glossary: '용어집', history: 'SQL 이력', board: '게시판', ai: 'AI' });
    expect(workspaceComponentMeta('history')?.menuLabel).toBe('History');
    expect(workspaceComponentMeta('nope')).toBeUndefined();
  });

  it('예전 Golden Layout 의 pluginComponent 는 legacyKey 로 찾는다', () => {
    expect(goldenLayoutOptions.mapComponent?.('pluginComponent', { key: 'glossary' }, { type: 'component' })).toEqual({ component: 'glossary', title: '용어집' });
    expect(goldenLayoutOptions.mapComponent?.('pluginComponent', { key: 'ai' }, { type: 'component' })).toBeNull();
  });

  it('처음 열 자리: 컴포넌트가 정한 자리 → 결과 패널 옆 탭 → 오른쪽', () => {
    const ai = workspaceComponentMeta('ai')!;
    const glossary = workspaceComponentMeta('glossary')!;
    expect(componentAnchor(ai, () => true)).toEqual({ targetId: 'sqlEditor', position: 'right' });
    expect(componentAnchor(ai, (id) => id === 'sqlData')).toEqual({ targetId: 'sqlData', position: 'center' });
    expect(componentAnchor(glossary, () => true)).toEqual({ targetId: 'sqlData', position: 'center' });
    expect(componentAnchor(glossary, () => false)).toEqual({ position: 'right' });
  });

  it('openWorkspaceComponent: 없으면 더하고, 있으면 앞으로만 가져온다', () => {
    const panels = new Set(['sqlEditor', 'sqlData']);
    const layout = {
      getPanel: (id: string) => (panels.has(id) ? { id } : undefined),
      addPanel: vi.fn((panel: { id: string }) => panels.add(panel.id)),
      activatePanel: vi.fn(),
    };
    expect(openWorkspaceComponent(layout, 'ai')).toBe(true);
    expect(layout.addPanel).toHaveBeenCalledWith({ id: 'ai', component: 'ai', title: 'AI', closable: true }, { targetId: 'sqlEditor', position: 'right' });
    expect(openWorkspaceComponent(layout, 'ai')).toBe(true);
    expect(layout.addPanel).toHaveBeenCalledTimes(1);
    expect(layout.activatePanel).toHaveBeenCalledTimes(2);
    expect(openWorkspaceComponent(layout, 'nope')).toBe(false);
    expect(openWorkspaceComponent(null, 'ai')).toBe(false);
  });
});

describe('AI 컴포넌트', () => {
  it('편집기 패널이 올린 값을 따라가고, 닫기는 자기 패널을 지운다', async () => {
    const removePanel = vi.fn();
    const Panel = workspaceComponentPanels().ai as { component: ReturnType<typeof componentPanel> };
    render(<Panel.component panel={panelOf('ai', removePanel)} />);
    expect(screen.getByTestId('ai')).toHaveTextContent('no-editor');

    const noop = () => {};
    let release: () => void = noop;
    act(() => {
      release = setAiEditorBridge('C1', { hasEditor: true, lastError: null, getContext: () => ({ schema: 'PUBLIC', capture: { tab: 't', sql: '', selection: null }, selectedTables: [] }), onReplace: noop, onInsert: noop, onSelection: noop, onCompare: noop });
    });
    expect(screen.getByTestId('ai')).toHaveTextContent('editor');

    act(() => release());
    expect(screen.getByTestId('ai')).toHaveTextContent('no-editor');

    screen.getByTestId('ai').click();
    expect(removePanel).toHaveBeenCalledWith('ai');
  });
});
