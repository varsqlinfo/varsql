/**
 * @daracl/grid 자체 검색(search) 설정.
 * 머리글의 검색 아이콘을 누르거나 그리드에서 Ctrl+F 로 검색 창을 열고, 맞지 않는 행은 숨긴다.
 */
export const GRID_SEARCH = { enabled: true, hideNonMatched: true } as const;

/** 검색만 켠 그리드 옵션(다른 옵션이 없는 그리드용) */
export const GRID_SEARCH_OPTIONS = { search: GRID_SEARCH };

/** 사용자 화면(DB 작업 공간) 그리드의 행 높이. 한 화면에 더 많은 행을 보여 준다 */
export const WORKSPACE_GRID_BODY = { row: { height: 24 } } as const;

/** 패널을 꽉 채우는 작업 공간 그리드(객체 / 메타 정보 / 결과)의 스타일. 바깥 테두리가 패널 테두리와 겹치지 않는다 */
export const WORKSPACE_GRID_STYLE = 'stripedCells' as const;
