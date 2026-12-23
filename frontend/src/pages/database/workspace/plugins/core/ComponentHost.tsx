import type { PanelComponent, PanelComponentProps } from '@daracl/layout/react';
import type { WorkspaceComponent, WorkspaceComponentClass } from './WorkspaceComponent';
import { useEffect, useReducer, useRef } from 'react';
import { useWorkspace } from '../../store';

/**
 * 컴포넌트 클래스를 @daracl/layout 패널로 바꾼다.
 * 패널이 처음 그려질 때 인스턴스를 만들어 setup → init → render 를 부르고, 패널이 사라질 때 destroy 를 부른다.
 */
export function componentPanel(type: WorkspaceComponentClass): PanelComponent {
  function ComponentHost({ panel }: PanelComponentProps) {
    const conuid = useWorkspace((state) => state.conuid);
    const [, redraw] = useReducer((count: number) => count + 1, 0);
    const ref = useRef<WorkspaceComponent | null>(null);
    ref.current ??= new type();
    const instance = ref.current;

    useEffect(() => () => {
      instance.destroy();
      // 다시 붙으면(개발 모드의 두 번 실행 등) 새로 만든다
      ref.current = null;
    }, [instance]);

    instance.setup({ conuid, panel }, redraw);
    return <>{instance.render()}</>;
  }
  ComponentHost.displayName = `WorkspaceComponent(${type.meta.name})`;
  return ComponentHost;
}
