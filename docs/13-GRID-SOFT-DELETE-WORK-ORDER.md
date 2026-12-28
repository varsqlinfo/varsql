# 작업지시서 — @daracl/grid : soft 삭제 표시를 행별로 풀고 상태를 읽을 수 있게 보완

> **처리됨(2026-12-28)** : @daracl/grid 1.0.7 에 반영됐다(`restoreItems`, `getItemStatus`, `getChanges`, `softDeleteNewRows`, `enabledOnDeleted`, `--dg-row-delete-*`). VarSQL 은 vendor 를 1.0.7 로 올리고 데이터 수정 화면을 그리드의 soft 삭제로 바꿨다(docs/10-FRONTEND.md). 아래는 요청 당시의 내용이다.

작성일 2026-12-28 · 요청처 VarSQL(2.5.0) · 대상 `@daracl/grid` (npm)

## 1. 대상과 범위

| 항목 | 내용 |
| --- | --- |
| 고칠 저장소 | `F:\09.opensource\daracl\ui-grid` (`@daracl/grid`, 저장소 `package.json` 기준 `1.0.4`) |
| 고칠 곳 | `src/service/DataManager.ts`(`removeSoftItem`, `setItemStatus`), `src/service/ListDataManager.ts` · `TreeDataManager.ts`(`removeItems`), `src/DaraGrid.ts`(공개 API), `src/types/GridOptions.ts`, 삭제 행 스타일(SCSS 의 `.dg-row.dg-status-delete`) |
| 함께 볼 곳 | `F:\09.opensource\daracl\ui-grid-react`(`@daracl/grid-react`) — 새 API 가 `DaraGridHandle.grid` 로 그대로 보이는지, 타입만 확인한다 |
| VarSQL 이 쓰는 곳 | `frontend/vendor/daracl-grid-1.0.2.tgz` → `src/pages/database/workspace/tools/TableDataEditDialog.tsx`(데이터 수정 창) |
| 대상이 아닌 것 | `dataSource.save` 흐름의 동작 변경, 트리 · 그룹 표시 방식, VarSQL 소스(그리드가 배포된 뒤 별도 작업) |

작업 전에 대상 저장소의 `AGENTS.md` · `CLAUDE.md` 를 읽고 따른다.
아래 "지금 동작"은 VarSQL 에 설치된 **1.0.2 번들**(`node_modules/@daracl/grid/dist/daracl.grid.umd.js`)을 읽어 확인했고, 저장소 1.0.4 의 `removeSoftItem` · `removeItems` · `dg-status-delete` 는 같은 구조인 것만 확인했다. 1.0.3 · 1.0.4 에서 달라진 다른 부분은 확인하지 않았다 — 작업을 시작할 때 다시 확인한다.

## 2. 배경 — 지금 무슨 일이 일어나는가

VarSQL 데이터 수정 창의 요구 동작은 다음과 같다.

1. 행 앞의 휴지통을 누르면 **행을 표에서 빼지 않고 삭제 표시만** 한다(저장할 때 삭제).
2. 휴지통을 **다시 누르면 그 행만** 표시가 풀린다.
3. 아직 저장하지 않은 **추가 행**은 휴지통을 누르면 표에서 바로 빠진다.
4. 저장할 때 삭제 표시한 행을 가려 서버로 보낸다.

그리드의 soft 삭제(`deleteMode: 'soft'`)로는 1 만 되고 2 ~ 4 가 되지 않아, VarSQL 은 그리드 기능을 쓰지 않고 직접 처리하고 있다(행에 `vsqlDeleted: 'Y'` 값을 넣고 `cellClassName` 콜백으로 칸마다 클래스를 붙인 뒤, 조회한 값과 비교해 삭제 행을 구한다. 배경색은 그리드의 선택 규칙에 덮여 안쪽 그림자로 칠한다).

### 2.1 지금 동작 (1.0.2 번들에서 확인)

| # | 항목 | 지금 동작 | 근거 |
| --- | --- | --- | --- |
| G1 | 삭제 표시 | `removeItems(ids)` → `removeSoftItem` 이 행 상태(`_$CUD`)를 `D` 로 바꾼다. 행은 남는다 | `DataManager.removeSoftItem`, `setItemStatus` |
| G2 | 표시 모양 | 행(`tr`)에 `dg-status-delete` 가 붙고 `pointer-events:none; cursor:not-allowed; opacity:.5` 가 적용된다 | `BodyRenderer`, CSS `.dg-row.dg-status-delete` |
| G3 | 행별 취소 | **공개 API 가 없다.** 푸는 길은 Ctrl+Z(`dataManager.undo()`) 뿐이고, 마지막 작업부터 차례로 되돌려 특정 행만 풀 수 없다 | `DaraGrid.d.ts` 에 undo / restore 류 없음, 키 처리의 `KeyZ` |
| G4 | 삭제 행의 버튼 | 행 전체의 클릭이 막혀(`pointer-events:none`) 그 행의 `renderer.type: 'button'` 칸도 눌리지 않는다. 다시 눌러 취소하는 화면을 만들 수 없다 | G2 의 CSS |
| G5 | 상태 읽기 | `getAllItems()` · `getItemById()` · `getChangedItems()` 는 내부 필드(`_$` 로 시작)를 빼고 준다. 어느 행이 삭제 표시인지 밖에서 알 수 없다 | `filterRowItem` |
| G6 | 추가 행 삭제 | soft 모드에서는 저장하지 않은 추가 행(상태 `C`)도 삭제 표시로 남는다(1.0.2 `ListDataManager.removeItems` 는 상태를 가리지 않고 `removeSoftItem` 을 부른다) | `removeItems` |
| G7 | 삭제 행 편집 | 클릭은 막히지만 `updateItems()` 로 삭제 행을 고칠 때 상태가 어떻게 되는지는 **확인하지 않았다** | 미확인 |

## 3. 요구 사항

### R1. 행별 삭제 표시 해제 API (필수)

- 공개 메서드를 추가한다. 이름 예: `restoreItems(ids: RowId[]): RowId[]` (실제로 풀린 행 ID 를 돌려준다).
- 삭제 표시(`D`)인 행만 대상이다. 풀린 뒤의 상태는 **삭제 표시 직전 상태**로 돌아간다(`R` 이었으면 `R`, 고친 행이었으면 `U`, 추가 행이었으면 `C`). 직전 상태는 이력에 기대지 말고 행에 따로 보관한다 — Undo 이력이 비워진 뒤에도 풀 수 있어야 한다.
- 없는 ID 는 `removeSoftItem` 과 같은 방식으로 다룬다(변경 전에 전체 검증). 삭제 표시가 아닌 행은 조용히 건너뛴다.
- Undo / Redo 이력에 한 건으로 남긴다(Ctrl+Z 로 다시 삭제 표시가 된다).
- 화면을 다시 그려 `dg-status-delete` 가 빠져야 하고, 변경 이벤트(`onItemsChange` 에 해당하는 콜백)도 삭제할 때와 같이 발생해야 한다.

### R2. 삭제 표시 여부를 읽는 API (필수)

다음 가운데 하나 이상을 제공한다. 권장은 (a)+(b).

- (a) `getItemStatus(rowId): 'C' | 'U' | 'D' | 'R' | undefined`
- (b) `getChangedItems()` 에 상태를 함께 받는 형태 추가. 기존 반환 형식은 바꾸지 않는다(호환). 예: `getChanges(): { created: T[]; updated: T[]; deleted: T[] }` — `dataSource.save` 가 내부에서 만드는 스냅샷 분류와 같은 기준을 쓴다.
- 행 데이터에 내부 필드(`_$CUD`)를 섞어 돌려주는 방식은 쓰지 않는다(기존 사용처가 깨진다).

### R3. 삭제 표시 행에서도 지정한 칸은 누를 수 있게 (필수)

- 지금은 행 전체가 `pointer-events:none` 이다. 삭제 표시 행의 **버튼 렌더러 칸**은 눌려야 한다(휴지통을 다시 눌러 R1 을 부를 수 있게).
- 방법은 구현에 맡긴다. 예: 필드 옵션 `enabledOnDeleted?: boolean`(기본 false) 를 두고 그 칸만 `pointer-events:auto`. 또는 행의 막힘을 없애고 편집 진입만 코드에서 막는다.
- 삭제 표시 행의 **값 편집은 계속 막는다**(더블 클릭, 키 입력, 붙여 넣기 모두). 선택과 복사는 되어도 된다.

### R4. 저장하지 않은 추가 행은 soft 모드에서도 바로 빼기 (선택 옵션)

- 상태가 `C` 인 행을 `removeItems` 하면 표에서 실제로 빼는 동작을 고를 수 있게 한다. 예: 옵션 `softDeleteNewRows?: boolean`(기본은 지금 동작 유지 — 호환).
- `dataSource.save` 를 쓰는 화면의 동작은 바꾸지 않는다. 지금 `acceptChanges` 가 `localOnly` 로 다루는 경우와 충돌하지 않는지 확인한다.

### R5. 삭제 표시 모양을 바꿀 수 있게 (권장)

- 지금은 반투명만 된다. 테마 변수로 조정할 수 있게 한다. 예: `--dg-row-delete-bg`, `--dg-row-delete-color`, `--dg-row-delete-decoration`(기본은 지금 모양).
- 선택(`dg-selection`) · 줄무늬 · hover 배경보다 삭제 표시 배경이 **위에 보여야 한다**. VarSQL 은 지금 칸 배경이 선택 규칙에 덮여 `box-shadow: inset` 으로 우회하고 있다.
- 고정 열(left / center / right 영역)의 행 모두에 같은 모양이 적용되어야 한다.

### R6. 미확인 항목 정리 (필수)

- G7: 삭제 표시 행에 `updateItems()` 를 부르면 상태가 `U` 로 바뀌는지 확인하고, **삭제 표시가 유지되도록** 한다(값은 바뀌어도 상태는 `D`). 결과를 문서에 적는다.
- `setItems()` 로 다시 채우면 삭제 표시 · 보관한 직전 상태가 모두 비워지는지 확인한다.

## 4. 호환성

- 옵션을 주지 않으면 지금과 **같게** 동작해야 한다(`deleteMode` 기본값, `dataSource.save` 의 soft 강제, 기존 `getChangedItems()` 반환 형식).
- 공개 타입(`DaraGrid.d.ts`, `types/GridOptions.d.ts`)에 새 API · 옵션을 넣고 한국어 주석을 단다.
- `@daracl/grid-react` · `@daracl/grid-vue` 는 `grid` 인스턴스를 그대로 넘기므로 코드 변경이 필요 없을 것으로 보지만 확인하지 않았다. 타입이 보이는지만 확인한다.

## 5. 검증 기준

대상 저장소의 테스트 방식(`REPORT-TESTS.md`, `e2e/`)을 따른다. 최소한 다음을 테스트로 남긴다.

| # | 시나리오 | 기대 |
| --- | --- | --- |
| T1 | `R` 행을 soft 삭제 → `restoreItems` | 상태 `R`, `dg-status-delete` 없음, `getChangedItems()` 에서 빠짐 |
| T2 | 고친 행(`U`)을 삭제 → 복원 | 상태 `U`, 고친 값 유지 |
| T3 | 추가 행(`C`)을 삭제 → 복원(R4 옵션 꺼짐) | 상태 `C` |
| T4 | 추가 행을 삭제(R4 옵션 켜짐) | 표에서 빠짐, `getAllItems()` 에 없음 |
| T5 | 삭제 → 복원 → Ctrl+Z → Ctrl+Shift+Z | 삭제 표시 ↔ 해제가 차례로 되돌려짐 |
| T6 | 이력을 비운 뒤(`setItems` 가 아닌 방법) 복원 | 풀림(직전 상태를 행에 보관했는지) |
| T7 | 삭제 표시 행의 버튼 칸 클릭(R3) | `renderer.click` 이 불린다. 같은 행의 일반 칸은 편집에 들어가지 않는다 |
| T8 | `getItemStatus` / `getChanges`(R2) | 추가 · 수정 · 삭제가 맞게 분류됨. 기존 `getChangedItems()` 결과는 그대로 |
| T9 | 삭제 표시 행에 `updateItems`(R6) | 상태 `D` 유지 |
| T10 | 고정 열 + 선택 상태의 삭제 표시 행(R5) | 세 영역 모두 삭제 모양, 선택 배경에 덮이지 않음 |
| T11 | 트리 그리드에서 부모 soft 삭제 → 복원 | 자손까지 같이 풀리는지 정하고 문서에 적는다(지금 `TreeDataManager.removeItems` 는 자손을 함께 표시한다) |
| T12 | 옵션 없이 기존 예제 · 테스트 전체 | 변화 없음 |

## 6. 산출물

- 소스 변경과 테스트, 타입 선언, `docs/` · `README` 의 API 설명(한국어).
- 버전은 대상 저장소의 규칙대로 올린다(기능 추가이므로 minor 또는 patch — 저장소 규칙을 따른다).
- 배포(`pnpm publish`)와 커밋 · 푸시는 사용자가 한다.

## 7. 그리드가 배포된 뒤 VarSQL 에서 할 일 (참고, 이 지시서의 범위 밖)

1. `frontend/vendor/` 의 tgz 교체(`/update-vendor`, 사용자 실행). 1.0.2 → 새 버전 사이의 다른 변경도 함께 들어오므로 그리드를 쓰는 화면 전체를 다시 확인한다.
2. `TableDataEditDialog.tsx` : `deleteMode: 'soft'`(+R4 옵션)로 바꾸고, 휴지통은 `removeItems` / `restoreItems` 를 번갈아 부른다. `vsqlDeleted` 필드와 `deletedClass` 콜백을 없앤다.
3. `tableDataEdit.ts` 의 `diffGridItems` : 삭제 행은 R2 의 API 로 구한다(수정 · 추가의 비교는 지금 방식 유지 — 조회한 값으로 되돌린 칸을 변경에서 빼기 위해서다).
4. `src/assets/styles/index.css` 의 `.varsql-row-deleted` 규칙을 없애고 R5 의 변수로 모양을 정한다.
5. `tests/workspace/table-data-edit.test.tsx` 의 가짜 그리드와 삭제 테스트를 새 API 에 맞춘다.
