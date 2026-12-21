import { describe, expect, it } from 'vitest';
import { selectedRowIds } from '@/common/components/grid/gridSelection';

/** 선택 영역 목록으로 가짜 그리드 만들기 */
function fakeGrid(ranges: { minIdx: number; maxIdx: number; minCol: number; maxCol: number }[], all = false) {
  const ids = ['A', 'B', 'C', 'D'];
  const minIdx = Math.min(...ranges.map((r) => r.minIdx));
  const maxIdx = Math.max(...ranges.map((r) => r.maxIdx));
  const minCol = Math.min(...ranges.map((r) => r.minCol));
  const maxCol = Math.max(...ranges.map((r) => r.maxCol));
  return {
    // 기존 API: 최소~최대 행 전부
    getSelectedRowIds: () => ids.slice(minIdx, maxIdx + 1),
    gridMain: {
      selectionInfo: {
        config: { selection: { minIdx, maxIdx, minCol, maxCol }, dataManager: { getViewItems: () => ids.map((id) => ({ id })) } },
        isSelection: (row: number, col: number) => ranges.some((r) => row >= r.minIdx && row <= r.maxIdx && col >= r.minCol && col <= r.maxCol),
        isAllSelect: () => all,
      },
    },
  };
}

describe('selectedRowIds', () => {
  it('Ctrl 로 떨어진 셀(1, 3 행)을 고르면 사이 행은 빼고 두 행만', () => {
    const grid = fakeGrid([{ minIdx: 0, maxIdx: 0, minCol: 0, maxCol: 0 }, { minIdx: 2, maxIdx: 2, minCol: 0, maxCol: 0 }]);
    expect(grid.getSelectedRowIds()).toEqual(['A', 'B', 'C']);
    expect(selectedRowIds(grid)).toEqual(['A', 'C']);
  });

  it('다른 열의 셀이 떨어져 있어도 셀이 있는 행만', () => {
    expect(selectedRowIds(fakeGrid([{ minIdx: 0, maxIdx: 1, minCol: 0, maxCol: 0 }, { minIdx: 3, maxIdx: 3, minCol: 2, maxCol: 2 }]))).toEqual(['A', 'B', 'D']);
  });

  it('전체 선택이면 모든 행, 내부 정보가 없으면 getSelectedRowIds', () => {
    expect(selectedRowIds(fakeGrid([{ minIdx: 1, maxIdx: 1, minCol: 0, maxCol: 0 }], true))).toEqual(['A', 'B', 'C', 'D']);
    expect(selectedRowIds({ getSelectedRowIds: () => ['X'] })).toEqual(['X']);
    expect(selectedRowIds(undefined)).toEqual([]);
  });
});
