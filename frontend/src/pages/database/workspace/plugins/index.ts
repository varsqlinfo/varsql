import type { ComponentRegistry } from '@daracl/layout/react';
import type { ComponentAnchor, WorkspaceComponentClass, WorkspaceComponentMeta } from './core/WorkspaceComponent';
import { AiSqlComponent } from './ai/AiSqlComponent';
import { DbBoardComponent } from './board/DbBoardComponent';
import { componentPanel } from './core/ComponentHost';
import { GlossaryComponent } from './glossary/GlossaryComponent';
import { HistoryComponent } from './history/HistoryComponent';

/**
 * SQL 작업 화면의 컴포넌트(도구 > 컴포넌트보기에서 여는 패널).
 *
 * 새 컴포넌트 더하기:
 *   1. plugins/<모듈>/ 폴더를 만든다.
 *   2. WorkspaceComponent 를 상속한 클래스를 만든다: static meta(이름, 제목)와 render(), 필요하면 init() / destroy().
 *   3. 아래 WORKSPACE_COMPONENTS 에 한 줄 더한다.
 * 메뉴(컴포넌트보기), 패널 등록, 제목, 처음 열 자리, 저장된 배치 되살리기는 이 표에서 나온다.
 */
export const WORKSPACE_COMPONENTS: WorkspaceComponentClass[] = [
  GlossaryComponent,
  HistoryComponent,
  DbBoardComponent,
  AiSqlComponent,
];

/** 등록 정보(메뉴 순서) */
export function workspaceComponentMetas(): WorkspaceComponentMeta[] {
  return WORKSPACE_COMPONENTS.map((type) => type.meta);
}

export function workspaceComponentMeta(name: string): WorkspaceComponentMeta | undefined {
  return WORKSPACE_COMPONENTS.find((type) => type.meta.name === name)?.meta;
}

/** @daracl/layout 에 올리는 패널 표(이름 → 패널). 처음 보일 때 만든다 */
export function workspaceComponentPanels(): ComponentRegistry {
  return Object.fromEntries(WORKSPACE_COMPONENTS.map((type) => [type.meta.name, { component: componentPanel(type), lazy: true }]));
}

/** 처음 열 때 붙일 자리가 따로 없으면 결과 패널 옆 탭 */
const DEFAULT_ANCHORS: ComponentAnchor[] = [{ targetId: 'sqlData', position: 'center' }];

/** 컴포넌트를 처음 열 자리: 그 패널이 지금 있는 첫 자리, 모두 없으면 오른쪽 */
export function componentAnchor(meta: WorkspaceComponentMeta, hasPanel: (id: string) => boolean): { targetId?: string; position: ComponentAnchor['position'] } {
  const anchor = [...(meta.anchors ?? []), ...DEFAULT_ANCHORS].find((item) => hasPanel(item.targetId));
  return anchor ? { targetId: anchor.targetId, position: anchor.position } : { position: 'right' };
}

/** 컴포넌트 패널을 연다: 있으면 앞으로, 없으면 정해 둔 자리에 더한다. 모르는 이름이면 false */
export function openWorkspaceComponent(layout: OpenLayout | null | undefined, name: string): boolean {
  const meta = workspaceComponentMeta(name);
  if (!layout || !meta) return false;
  if (!layout.getPanel(name)) {
    layout.addPanel({ id: name, component: name, title: meta.title, closable: true }, componentAnchor(meta, (id) => !!layout.getPanel(id)));
  }
  layout.activatePanel(name);
  return true;
}

/** openWorkspaceComponent 가 쓰는 레이아웃 기능(LayoutView 가 맞는다) */
export interface OpenLayout {
  getPanel: (id: string) => unknown;
  addPanel: (panel: { id: string; component: string; title: string; closable: boolean }, target?: { targetId?: string; position?: ComponentAnchor['position'] }) => unknown;
  activatePanel: (id: string) => unknown;
}

export { DbBoardPanel } from './board/DbBoardPanel';
export { WorkspaceComponent } from './core/WorkspaceComponent';
export type { WorkspaceComponentClass, WorkspaceComponentContext, WorkspaceComponentMeta } from './core/WorkspaceComponent';
export { GlossaryPanel } from './glossary/GlossaryPanel';
export { HistoryPanel } from './history/HistoryPanel';
