/**
 * DaraTreeView 대신 쓰는 테스트용 트리. 노드를 목록(list)의 버튼으로 그리고,
 * 노드 버튼은 "{노드 이름} {버튼 title}" 이름의 버튼으로, 끌어 놓기는 moves 로 흉내 낸다.
 */
interface Item { id: string; pid: string; text: string }
interface NodeButton { name: string; title: string; visible?: (id: string) => boolean; onClick: (id: string) => void }
type Move = (id: string, targetId: string, position: 'prev' | 'next' | 'child') => void;

/** 마지막으로 그린 트리의 onMove (끌어 놓기 흉내용) */
export const treeMock: { onMove?: Move; items: Item[] } = { items: [] };

export function DaraTreeView({ label, items, selectedId, onSelect, buttons = [], onMove }: {
  label: string;
  items: Item[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  buttons?: NodeButton[];
  onMove?: Move;
}) {
  treeMock.onMove = onMove;
  treeMock.items = items;
  return (
    <ul aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" aria-current={selectedId === item.id ? 'true' : undefined} onClick={() => onSelect?.(item.id)}>{item.text}</button>
          {buttons.filter((button) => button.visible?.(item.id) ?? true).map((button) => (
            <button key={button.name} type="button" aria-label={`${item.text} ${button.title}`} onClick={() => button.onClick(item.id)} />
          ))}
        </li>
      ))}
    </ul>
  );
}
