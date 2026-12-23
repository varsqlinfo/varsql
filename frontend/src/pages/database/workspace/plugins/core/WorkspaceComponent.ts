import type { DropPosition } from '@daracl/layout';
import type { PanelHandle } from '@daracl/layout/react';
import type { ReactNode } from 'react';

/**
 * SQL 작업 화면 컴포넌트(도구 > 컴포넌트보기에서 여는 패널)의 공통 부모.
 *
 * @daracl/grid 의 renderer 와 같은 방식이다: 공통 클래스를 상속해 init / render 만 채우고,
 * 이름 → 클래스 표(plugins/index.ts 의 WORKSPACE_COMPONENTS)에 올리면 화면이 그 이름으로 찾아 그린다.
 *
 * 화면이 부르는 순서(ComponentHost): new → setup(context) → init() 한 번 → render() (다시 그릴 때마다) → destroy().
 * 패널은 @daracl/layout 의 탭이라 끌어서 옮기기(drag & drop), 닫기, 배치 저장은 따로 만들지 않아도 된다.
 */

/** 컴포넌트를 처음 열 때 붙일 자리. 앞에서부터 그 패널이 있는 것을 쓴다(모두 없으면 오른쪽) */
export interface ComponentAnchor {
  /** 기준 패널 id (sqlEditor, sqlData, dbObject …) */
  targetId: string;
  /** center 면 같은 묶음의 탭으로 */
  position: DropPosition;
}

/** 컴포넌트 등록 정보(클래스의 static meta) */
export interface WorkspaceComponentMeta {
  /** 패널 id 이자 레이아웃에 저장되는 컴포넌트 이름. 한 번 정하면 바꾸지 않는다(저장된 배치가 이 이름을 쓴다) */
  name: string;
  /** 탭 제목(지금 언어) */
  title: string;
  /** 도구 > 컴포넌트보기 메뉴 이름. 없으면 title */
  menuLabel?: string;
  /** 기존 Golden Layout 의 pluginComponent key(저장된 예전 배치를 바꿀 때 쓴다) */
  legacyKey?: string;
  /** 처음 열 때 붙일 자리. 없으면 결과 패널 옆 탭 */
  anchors?: ComponentAnchor[];
}

/** 컴포넌트가 그릴 때 쓰는 값 */
export interface WorkspaceComponentContext {
  /** 접속 DB */
  conuid: string;
  /** 이 컴포넌트의 패널(크기, 보이는지, 레이아웃) */
  panel: PanelHandle;
}

export abstract class WorkspaceComponent {
  private current: WorkspaceComponentContext | null = null;
  private initialized = false;
  private redraw: (() => void) | null = null;

  /** 지금 값(DB, 패널). init / render 안에서 쓴다 */
  protected get context(): WorkspaceComponentContext {
    if (!this.current) throw new Error('workspace component is not set up');
    return this.current;
  }

  /** 화면(ComponentHost)이 그리기 전에 부른다. 처음 한 번 init 을 부른다 */
  setup(context: WorkspaceComponentContext, redraw: () => void): void {
    this.current = context;
    this.redraw = redraw;
    if (this.initialized) return;
    this.initialized = true;
    this.init();
  }

  /** 처음 한 번: 값 준비, 구독 시작 등. 필요할 때만 채운다 */
  protected init(): void {}

  /** 화면을 그린다. React 요소를 돌려준다(훅은 여기서 쓰지 않고, 돌려주는 React 컴포넌트 안에서 쓴다) */
  abstract render(): ReactNode;

  /** 패널이 닫힐 때: init 에서 시작한 것을 정리한다 */
  destroy(): void {}

  /** 컴포넌트 안의 값이 바뀌어 다시 그려야 할 때 */
  protected requestRender(): void {
    this.redraw?.();
  }

  /** 이 패널을 닫는다 */
  protected close(): void {
    const { panel } = this.context;
    panel.layout.removePanel(panel.id);
  }
}

/** 등록하는 클래스: static meta 가 있고 인자 없이 만들 수 있다 */
export interface WorkspaceComponentClass {
  new (): WorkspaceComponent;
  readonly meta: WorkspaceComponentMeta;
}
