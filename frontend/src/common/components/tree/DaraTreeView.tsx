import { Tree } from '@daracl/tree';
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import '@daracl/tree/dist/daracl.tree.css';

/** 트리 노드 하나. pid 는 상위 노드의 id(최상위는 rootNode 의 id) */
export interface TreeItem {
  id: string;
  pid: string;
  text: string;
}

/** 노드 오른쪽 버튼(트리 컴포넌트의 buttons). 마우스를 올린 노드와 고른 노드에만 보인다 */
export interface TreeNodeButton {
  name: string;
  /** 툴팁 · 스크린 리더용 이름 */
  title: string;
  /** 아이콘 모양(assets/styles 의 .varsql-tree-icon-*) */
  icon: 'edit' | 'add' | 'delete';
  /** 이 노드에 버튼을 둘지. 없으면 모든 노드 */
  visible?: (id: string) => boolean;
  onClick: (id: string) => void;
}

/** 끌어 놓은 위치 : 대상 노드의 앞 · 뒤 · 안 */
export type TreeDropPosition = 'prev' | 'next' | 'child';

type TreeOptions = Parameters<typeof Tree.create>[1];

let sequence = 0;

/**
 * @daracl/tree 를 React 에서 쓰는 공통 트리.
 * 노드 그리기 · 펼치기 · 선택 · 키보드 이동은 트리 컴포넌트의 기능을 그대로 쓴다.
 * items 가 바뀌면 트리를 다시 만들고, 고른 노드(selectedId)는 그대로 둔다.
 */
export function DaraTreeView({ label, items, rootNode, selectedId, onSelect, height = 420, className, selectOnWholeRow = false, expandButtons = false, buttons, showRoot = true, onMove, canMove, onDeleteKey }: {
  /** 스크린 리더용 이름 */
  label: string;
  items: TreeItem[];
  /** 맨 위 노드. items 의 최상위 노드는 pid 로 이 id 를 가리킨다 */
  rootNode: { id: string; text: string };
  selectedId?: string;
  onSelect?: (id: string) => void;
  height?: number | string;
  className?: string;
  /** true 면 행 어디를 눌러도 고른다. 기본은 노드 이름(dt-node-title)을 눌렀을 때만 */
  selectOnWholeRow?: boolean;
  /** 트리 위에 이름과 [모두 펼치기] [모두 접기] 아이콘 버튼이 있는 머리줄을 둔다 */
  expandButtons?: boolean;
  /** 노드 오른쪽 버튼 */
  buttons?: TreeNodeButton[];
  /** false 면 맨 위 노드를 그리지 않는다 */
  showRoot?: boolean;
  /**
   * 주면 트리의 끌어 놓기(dnd)를 켠다. 놓을 때 부르고, 옮긴 결과는 items 로 다시 준다
   * (트리가 스스로 옮기지 않으므로 받아들이지 않을 위치는 아무 것도 하지 않으면 된다).
   */
  onMove?: (id: string, targetId: string, position: TreeDropPosition) => void;
  /** 끄는 동안 그 위치에 놓을 수 있는지. false 면 트리가 ✖ 로 보여 주고 놓아도 onMove 를 부르지 않는다. 마우스를 움직일 때마다 불리므로 가볍게 판단한다 */
  canMove?: (id: string, targetId: string, position: TreeDropPosition) => boolean;
  /** 노드에서 Delete 키를 눌렀을 때. 트리가 확인 없이 노드를 지우는 기본 동작은 항상 막는다 */
  onDeleteKey?: (id: string) => void;
}) {
  const containerId = useMemo(() => `varsql-tree-${++sequence}`, []);
  const treeRef = useRef<Tree | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const buttonsRef = useRef(buttons);
  buttonsRef.current = buttons;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const canMoveRef = useRef(canMove);
  canMoveRef.current = canMove;
  const onDeleteKeyRef = useRef(onDeleteKey);
  onDeleteKeyRef.current = onDeleteKey;
  const dnd = onMove !== undefined;
  /** 화면이 고른 노드를 맞출 때는 onSelect 를 부르지 않는다 */
  const syncingRef = useRef(false);

  const select = (id: string | undefined) => {
    const tree = treeRef.current;
    if (!tree || id === undefined) return;
    syncingRef.current = true;
    try {
      tree.setSelectNode(id, true);
    } finally {
      syncingRef.current = false;
    }
  };

  // 목록이나 맨 위 노드가 바뀌면 다시 만든다
  const shape = JSON.stringify({ items, rootNode, buttons: (buttons ?? []).map((button) => [button.name, button.title, button.icon]) });
  useEffect(() => {
    const tree = Tree.create(`#${containerId}`, {
      // 트리가 항목 객체에 값을 더하므로 복사해서 넘긴다
      items: items.map((item) => ({ ...item })),
      rootNode: { ...rootNode },
      enableRootNode: showRoot,
      plugins: {
        keydown: {
          // Delete 키 : 트리가 바로 지우지 않게 하고 화면에 알린다(지우기는 화면이 확인한 뒤 items 로 반영한다)
          remove: (info: { item?: { id?: string | number } }) => {
            const id = info?.item?.id;
            if (id !== undefined && String(id) !== rootNode.id) onDeleteKeyRef.current?.(String(id));
            return false;
          },
        },
        ...(dnd
          ? {
              dnd: {
                allow: (info: { item?: { id?: string | number }; dropItem?: { id?: string | number }; position?: TreeDropPosition }) => {
                  if (info?.item?.id === undefined || info.dropItem?.id === undefined || !info.position) return true;
                  return canMoveRef.current?.(String(info.item.id), String(info.dropItem.id), info.position) ?? true;
                },
                // 순서는 화면 상태가 정한다. 트리가 직접 옮기지 않게 항상 false
                drop: (info: { item?: { id?: string | number }; dropItem?: { id?: string | number }; position?: TreeDropPosition }) => {
                  if (info?.item?.id !== undefined && info.dropItem?.id !== undefined && info.position) {
                    onMoveRef.current?.(String(info.item.id), String(info.dropItem.id), info.position);
                  }
                  return false;
                },
              },
            }
          : {}),
      },
      enableIcon: true,
      selectOnWholeRow,
      buttonViewMode: 'hover',
      // 콜백은 ref 로 읽어 화면의 최신 상태를 쓴다
      buttons: (buttonsRef.current ?? []).map((button) => ({
        name: button.name,
        title: button.title,
        className: `varsql-tree-icon varsql-tree-icon-${button.icon}`,
        visible: (node: { id?: string | number }) => buttonsRef.current?.find((item) => item.name === button.name)?.visible?.(String(node.id)) ?? true,
        click: (info: { item?: { id?: string | number } }) => {
          if (info?.item?.id !== undefined) buttonsRef.current?.find((item) => item.name === button.name)?.onClick(String(info.item.id));
        },
      })),
      // 모두 펼친다
      openDepth: -1,
      selectNode: (info: { item?: { id?: string | number } }) => {
        if (syncingRef.current || info?.item?.id === undefined) return;
        onSelectRef.current?.(String(info.item.id));
      },
    } as unknown as TreeOptions);
    treeRef.current = tree;
    select(selectedRef.current);
    return () => {
      treeRef.current = null;
      tree.destroy();
    };
    // shape 가 같으면 같은 트리를 쓴다
  }, [shape, containerId, selectOnWholeRow, showRoot, dnd]);

  // 고른 노드만 바뀌었을 때
  useEffect(() => {
    select(selectedId);
  }, [selectedId]);

  const tree = <div id={containerId} role="tree" aria-label={label} className={expandButtons ? undefined : className} style={{ height, overflow: 'auto' }} />;
  if (!expandButtons) return tree;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center gap-0.5 border-b pb-1.5 pl-1">
        <span className="mr-auto truncate text-xs font-medium text-muted-foreground">{label}</span>
        <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-foreground" title={t('모두 펼치기')} aria-label={t('모두 펼치기')} onClick={() => treeRef.current?.allOpen()}>
          <ChevronsUpDown />
        </Button>
        <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-foreground" title={t('모두 접기')} aria-label={t('모두 접기')} onClick={() => treeRef.current?.allClose()}>
          <ChevronsDownUp />
        </Button>
      </div>
      {tree}
    </div>
  );
}
