# 작업지시서 — @daracl/tree : 끌어 놓기 표시가 화면을 흔드는 문제와 Delete 키 · drop 처리 보완

작성일 2026-12-30 · 요청처 VarSQL(2.10.0) · 대상 `@daracl/tree` (npm)

## 1. 대상과 범위

| 항목 | 내용 |
| --- | --- |
| 고칠 저장소 | `F:\09.opensource\daracl\ui-tree` (`@daracl/tree`, 저장소 `package.json` 기준 `0.1.5`, npm 최신 `0.1.4`) |
| 고칠 곳 | `src/plugins/Dnd.ts`(`createHelperElement`, `mousemove`, `mouseup`, 제거 처리), `style/views/_dnd.scss`(`.dt-drag-helper`), `src/plugins/Keydown.ts`(Delete 키), `src/types/Options.d.ts`(`DndOptions`, `KeydownOptions`), `README.md` |
| 테스트 | `test/dnd.test.ts`(jest), `tests/dnd.spec.ts` · `tests/plugins.spec.ts`(Playwright) |
| 대상이 아닌 것 | node 이동 규칙(`move`) 자체, checkbox · edit · search 플러그인 |

작업 전에 대상 저장소의 `CLAUDE.md` 를 읽고 따른다.

아래 "지금 동작"은 **0.1.2 번들**(`dist/index.js`, `daracl.tree.css`)을 읽고 Chrome 에서 측정해 확인했다. 저장소 0.1.5 는 `Dnd.ts` 의 `createHelperElement` · `mouseup`(drop 콜백), `Keydown.ts` 의 Delete 처리, `_dnd.scss` 의 `.dt-drag-helper { position: absolute }` 가 **같은 구조인 것만** 확인했다.

## 2. 지금 동작

증상 : `plugins.dnd` 를 켠 트리에서 node 를 끌기 시작하면 **페이지 전체가 흔들린다**(페이지에 스크롤이 없을 때 뚜렷하다).

| # | 항목 | 지금 동작 | 근거 |
| --- | --- | --- | --- |
| T1 | 끌기 표시가 문서 크기를 늘린다 | `.dt-drag-helper` 는 `document.body` 에 붙고 `position: absolute` 다. 끌기를 시작하면 `dt-dragging` 으로 보이게 되는데, 이때는 아직 `top` · `left` 가 없어 **문서 맨 아래 바깥**에 놓인다. 문서 높이가 늘어 브라우저 스크롤 막대가 생겼다 없어지고, 그만큼 화면 폭이 바뀌어 흔들린다 | `Dnd.createHelperElement`, dragstart 처리(`addClass(dragHelper, 'dt-dragging')` 가 `mousemove` 보다 먼저), `_dnd.scss`. 측정값 2.1 |
| T2 | 화면 끝에서도 문서 크기를 늘린다 | 끌기 표시가 마우스 오른쪽 아래(`marginLeft` · `marginTop` 10px)에 붙어 다니므로, 화면 아래 · 오른쪽 끝으로 가면 표시가 화면 밖으로 나가 문서 크기를 늘린다 | `Dnd.mousemove`. 측정값 2.1 |
| T3 | 끌기 표시가 지워지지 않는다 | `dragHelper` 를 DOM 에서 떼는 코드가 없다. 트리를 `destroy()` 해도 `body` 에 `.dt-drag-helper` 가 남는다 | 번들에서 `dragHelper` 를 쓰는 곳 전부(생성 · 위치 · 클래스 변경뿐). 측정값 2.2 |
| T4 | Delete 키가 확인 없이 node 를 지운다 | keydown 플러그인(기본으로 켜짐)이 Delete 에서 `focusNode.remove()` 를 바로 부른다. 막거나 가로챌 옵션이 없다 | `Keydown.ts` 의 `key == 'delete'` |
| T5 | `drop` 이 `false` 를 돌려주면 정리를 건너뛴다 | `mouseup` 에서 `drop` 콜백이 `false` 면 바로 `return` 한다. 정상 경로 끝의 `setNotAllowed()` 를 부르지 않아 끌기 표시에 `dt-drop-allowed` · `dt-drop-child` 가 남는다. 다음 끌기를 시작하면 아직 어느 node 위에도 가지 않았는데 ✔ / ✚ 가 보인다 | `Dnd.mouseup`. 측정값 2.3 |
| T6 | 놓을 수 없는 곳을 끌기 중에 알릴 수 없다 | 놓을 수 있는지는 `drop` 콜백에서만 정할 수 있다. 끌기 중에는 트리가 정한 규칙(자기 자신 · 자기 하위)만 ✖ 로 보이고, 화면이 받지 않을 위치도 ✔ 로 보인다 | `Dnd.mousemove`, `setDragHelper` |

### 2.1 T1 · T2 측정값

Chrome, 화면 1500 x 900, 페이지 자체는 스크롤이 없는 상태.

| 시점 | 문서 크기(`documentElement.scrollWidth x scrollHeight`) | 끌기 표시 위치(x, y) |
| --- | --- | --- |
| 끌기 전 | 1500 x 900 | 없음 |
| 끌기 시작 직후 | 1500 x **927** | 0, 900 (화면 아래 바깥) |
| 트리 안에서 이동 중 | 1500 x 900 | 307, 364 |
| 화면 아래 끝 | 1500 x **917** | 307, 890 |
| 화면 오른쪽 끝 | **1562** x 900 | 1490, 410 |

`.dt-drag-helper` 를 `position: fixed` 로 덮어쓰면 모든 시점에서 1500 x 900 이었고 끌어 놓기도 그대로 동작했다.

### 2.2 T3 측정값

끌어 놓을 때마다 트리를 `destroy()` 하고 새로 `Tree.create()` 하는 화면에서 측정했다.

| 시점 | `document.querySelectorAll('.dt-drag-helper').length` |
| --- | --- |
| 처음(끌기 전) | 0 |
| 끌어 놓기 1회 뒤 | 1 |
| 끌어 놓기 3회 뒤(트리를 3번 다시 만듦) | **3** |

끌기를 한 트리마다 1개씩 `body` 에 남는다.

### 2.3 T5 측정값

`drop` 콜백이 항상 `false` 를 돌려주는 트리에서 측정했다.

| 시점 | 끌기 표시의 클래스 | 보임 |
| --- | --- | --- |
| `child` 위치에 놓은 뒤(`drop` 이 `false`) | `dt-drop-allowed dt-drop-child` 가 남음 | 숨김 |
| 바로 다음 끌기 시작 직후(다른 node 위로 가기 전) | `dt-drop-allowed dt-drop-child dt-dragging` | **✚ 로 보임** |
| 그 다음 끌어 놓기 | 정상 동작 | |

다음 끌기 자체는 동작한다. 남는 것은 끌기 시작 직후의 잘못된 표시다.

## 3. 요청 사항

### 3.1 필수

**R1. 끌기 표시가 문서 크기에 영향을 주지 않게 한다 (T1, T2)**

- `.dt-drag-helper` 를 `position: fixed` 로 바꾼다.
- 좌표를 화면 기준으로 바꾼다. 지금 `mousemove` 는 `eventPosition()`(`@daracl/core`, `pageX` · `pageY`)을 쓴다. `fixed` 에는 `clientX` · `clientY` 가 맞다.
- drop 위치 판정(`overElementTop`, `getScrollPosition()` 을 쓰는 부분)은 그대로 문서 기준이어야 하므로, **표시 위치 계산만** 바꾼다.
- 보이게 하기 전에 위치를 먼저 준다(dragstart 에서 `top` · `left` 를 넣은 뒤 `dt-dragging` 을 붙인다).
- `pointer-events: none` 을 준다(표시가 마우스 아래 node 의 `mouseover` 를 가리지 않게).

**R2. 트리를 제거할 때 끌기 표시를 지운다 (T3)**

- `destroy()` 에서 `dragHelper` 와 `helperLine` 을 DOM 에서 떼고, `document` 에 건 이벤트를 푼다.
- 끌기 도중에 `destroy()` 되는 경우도 포함한다.

**R3. Delete 키로 지우기 전에 물어볼 수 있게 한다 (T4)**

- `KeydownOptions` 에 콜백을 더한다. 예: `remove?: OptionCallback` — 파라미터 `{ item, evt }`, `false` 를 돌려주면 지우지 않는다. 이름과 모양은 기존 `keyNavHandler` · `dnd.drop` 과 맞춘다.
- 콜백이 없을 때의 기본 동작은 지금과 같게 둔다(호환).
- 가능하면 Delete 를 아예 끄는 값도 둔다(콜백에서 항상 `false` 를 돌려주는 것으로 충분하면 생략).

**R4. `drop` 이 `false` 를 돌려줘도 끌기 상태를 정리한다 (T5)**

- `return` 전에 정상 경로와 같은 정리(`setNotAllowed()`)를 한다.

### 3.2 권장

**R5. 끌기 중에 놓을 수 있는지 물어보는 콜백 (T6)**

- 예: `dnd.allow?: OptionCallback` — 파라미터 `{ item, dropItem, position }`, `false` 면 ✖ 로 보이고 놓아도 옮기지 않는다(`drop` 도 부르지 않는다).
- `mousemove` 마다 불리므로 가볍게 쓰도록 README 에 적는다.
- 쓰임새 예 : 2단계 고정 트리에서 "같은 부모 안에서 순서만 바꾸기"(다른 부모로 옮기기 금지, `child` 위치 금지).

## 4. 작업을 시작할 때 확인할 것

지금 동작은 0.1.2 에서 확인했다. 아래는 확인하지 못했으므로 고치기 전에 본다.

| # | 확인할 것 |
| --- | --- |
| C1 | 저장소 0.1.3 ~ 0.1.5 에서 `Dnd.ts` · `Keydown.ts` · `_dnd.scss` 가 2절과 달라진 곳이 있는지(같은 구조인 것만 확인했다) |
| C2 | 페이지가 스크롤된 상태에서 지금 끌기 표시가 어디에 보이는지(R1 의 좌표 변경 전 기준) |
| C3 | 터치(`touchstart` · `touchmove`) 끌기의 지금 동작 |

## 5. 검증 기준

| # | 기준 |
| --- | --- |
| V1 | 스크롤이 없는 페이지에서 node 를 끌기 시작 · 이동 · 화면 아래 끝 · 오른쪽 끝으로 가져가도 `document.documentElement.scrollWidth` · `scrollHeight` 가 끌기 전과 같다 |
| V2 | 스크롤된 페이지(세로로 내려간 상태)에서 끌기 표시가 마우스 옆에 붙어 다니고, drop 위치(prev · next · child)가 올바르다 |
| V3 | 끌기를 한 뒤 `destroy()` 하면 `document.querySelectorAll('.dt-drag-helper').length` 가 0 이다. 트리를 여러 번 다시 만들어도 늘지 않는다 |
| V4 | `keydown.remove`(R3)가 `false` 를 돌려주면 Delete 로 node 가 지워지지 않고, 콜백이 없으면 지금처럼 지워진다 |
| V5 | `drop` 이 `false` 를 돌려준 뒤 끌기 표시에 `dt-drop-allowed` · `dt-drop-child` 가 남지 않고, 다음 끌기 시작 직후에 ✔ / ✚ 가 보이지 않는다 (R4) |
| V6 | `allow`(R5)가 `false` 인 위치에서는 표시가 ✖ 이고 놓아도 `drop` 이 불리지 않는다 |
| V7 | 기존 `test/dnd.test.ts`, `tests/dnd.spec.ts`, `tests/plugins.spec.ts` 가 통과한다. 터치 끌기도 같은 좌표 기준으로 동작한다 |
