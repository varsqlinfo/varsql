/** 그리드 선택 영역 도우미 */

interface SelectionRangeLike {
  minIdx: number;
  maxIdx: number;
  minCol: number;
  maxCol: number;
  all?: boolean;
}

/** daracl grid 내부 선택 정보(공개 API 가 없는 부분만 쓴다) */
interface SelectionInfoLike {
  config?: {
    selection?: SelectionRangeLike;
    dataManager?: { getViewItems: () => { id: unknown; groupRowType?: unknown }[] };
  };
  isSelection?: (rowIdx: number, col: number) => boolean;
  isAllSelect?: () => boolean;
}

interface GridLike {
  getSelectedRowIds?: () => unknown[];
  gridMain?: { selectionInfo?: SelectionInfoLike };
}

/**
 * 셀이 하나라도 실제로 선택된 행 id(화면 순서).
 * multiCell 에서 Ctrl 로 떨어진 셀(예: 1, 3 행)을 고르면 getSelectedRowIds() 는 최소~최대 행(1~3)을 모두 주므로
 * 선택 영역마다 셀 선택 여부(isSelection)를 확인해 사이의 고르지 않은 행은 뺀다.
 * 내부 정보를 쓸 수 없으면 getSelectedRowIds() 를 그대로 쓴다.
 */
export function selectedRowIds(grid: unknown): unknown[] {
  const target = grid as GridLike | null | undefined;
  if (!target) return [];
  const info = target.gridMain?.selectionInfo;
  const selection = info?.config?.selection;
  const viewItems = info?.config?.dataManager?.getViewItems();
  if (!info?.isSelection || !selection || !viewItems) return target.getSelectedRowIds?.() ?? [];

  const rows = viewItems.filter((item) => item && !item.groupRowType);
  if (info.isAllSelect?.()) return rows.map((item) => item.id);
  const { minIdx, maxIdx, minCol, maxCol } = selection;
  if (minIdx < 0 || maxIdx < 0) return [];
  const result: unknown[] = [];
  for (let row = minIdx; row <= maxIdx && row < viewItems.length; row++) {
    const item = viewItems[row];
    if (!item || item.groupRowType) continue;
    for (let col = minCol; col <= maxCol; col++) {
      if (info.isSelection(row, col)) {
        result.push(item.id);
        break;
      }
    }
  }
  return result;
}
