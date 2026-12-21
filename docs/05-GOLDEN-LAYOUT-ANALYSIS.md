# 05. Golden Layout 사용 분석

## 1. 라이브러리

| 항목 | 내용 |
| --- | --- |
| 파일 | `webstatic/js/plugins/layout/goldenlayout.js`, `goldenlayout.min.js` (jQuery 기반 1.x 계열, `lm` 네임스페이스, `new GoldenLayout(config, $el)` 생성자) |
| CSS | `webstatic/css/plugins/layout/goldenlayout-base.css`, `goldenlayout-light-theme.css`, `default-theme.css` |
| 로드 위치 | `WEB-INF/include/database-head.jsp` (SQL 작업 메인), `WEB-INF/include/database-extension.jsp` (확장/팝업 화면) |
| 버전 | 파일 내 버전 문자열 없음. 코드 형태(`lm.utils.extend`, `toConfig`, `_$getItemsByProperty`, `popoutWholeStack`)상 1.5.x 계열로 판단 |

## 2. 사용 위치 (3곳)

| # | 화면 | 파일 | 레이아웃 저장 위치 |
| --- | --- | --- | --- |
| L1 | SQL 작업 메인 | `webstatic/js/varsql.db.ui.js` `_ui.layout` (854~1163행) | 서버 `_ui.preferences.save({layoutConfig})` → 사용자 DB 환경설정(`VTPREFERENCES`) |
| L2 | 확장 상세보기(목록/상세 2분할) | `WEB-INF/views/database/extensions/detailView.jsp` | 브라우저 `localStorage['varsqlDetailLayout']` |
| L3 | 다중 DB SQL 실행 | `WEB-INF/views/database/utils/multiDbSqlExecute.jsp` | 서버 `componentCtrl.saveChangeData({layout})` |

## 3. 공통 설정 (L1, L3 동일)

```
settings: hasHeaders:true, constrainDragToContainer:true, reorderEnabled:true, selectionEnabled:false,
          popoutWholeStack:false, blockedPopoutsThrowError:true, closePopoutsOnUnload:true,
          showPopoutIcon:false, showMaximiseIcon:true, showCloseIcon:false
dimensions: borderWidth:5, minItemHeight:10, minItemWidth:10, headerHeight:20, dragProxyWidth:300, dragProxyHeight:200
```

## 4. L1 SQL 작업 메인 레이아웃

기본 구성:

```
row
└─ row
   ├─ column (width 30)
   │   ├─ component id=dbObject   componentName=dbObjectComponent   (height 60, title 'serviceObject', isClosable:false)
   │   └─ component id=dbMetadata componentName=dbMetadataComponent (height 40, title 'Meta', isClosable:false)
   └─ column (width 70)
       ├─ component id=sqlEditor  componentName=sqlEditorComponent  (title 'Editor', isClosable:false)
       └─ component id=sqlData    componentName=sqlDataComponent    (title 'sql result', isClosable:false)
```

동적 추가 컴포넌트: `pluginComponent` (상단 메뉴 `show > glossary`, `show > history`) — `_ui.layout.addComponent({nm, key})`.

컴포넌트 레지스트리 `ALL_COMPONENT_INFO` (106행): `dbObject`, `dbMetadata`, `sqlEditor`, `sqlData`, `plugin`. 각 항목은 `template`(HTML 템플릿 selector), `init(componentState)`, `resize(componentState, {width,height})` 를 가진다.

## 5. 실제 사용 API / 기능 목록

| 기능 | 사용 여부 | 근거 |
| --- | --- | --- |
| Row / Column / Stack / Component | 사용 | 기본 config, 드래그 시 stack 생성(`stackCreated`) |
| 컴포넌트 등록 `registerComponent` | 사용 | L1·L2·L3 |
| 초기화 `init()` / `destroy()` | 사용 | L1·L2·L3 (L2·L3 재생성 시 destroy) |
| Drag & Drop (탭 이동, 분할 생성) | 사용 | `reorderEnabled:true`, `constrainDragToContainer:true` |
| 스플리터 리사이즈 | 사용 | borderWidth 5, container `resize` 이벤트 |
| 최소 크기 | 사용 | minItemWidth/Height 10 |
| 최대화/복원 | 사용 | `showMaximiseIcon:true`, 탭 제목 `dblclick` → `toggleMaximise()` |
| 탭 활성화 | 사용 | `getItemsById(id)` → `header.parent.setActiveContentItem(item)` |
| 동적 Panel 추가 | 사용 | `parent.addChild({...})`, `root.contentItems[0].addChild` |
| Panel 크기 지정 | 사용 | `container.setSize(250)`, `contentItem.setSize()` |
| Panel 닫기 | 일부 | 기본 컴포넌트는 `isClosable:false` + `tab.closeElement.remove()`; plugin·L3 Result 는 닫기 가능 |
| Panel 제거 이벤트 | 사용 | `itemDestroyed` → plugin `destroy()`, L3 `componentCtrl.destroyed` |
| 활성 탭 변경 이벤트 | 사용 | `activeContentItemChanged` → 지연 초기화(lazy init) |
| 레이아웃 변경 이벤트 + 저장 | 사용 | `initialised` 후 `stateChanged` → 300ms 디바운스 → `toConfig()` 저장, 최대화 중(`_maximisedItem`)에는 저장 안 함 |
| 레이아웃 복원 | 사용 | 저장된 JSON 으로 `new GoldenLayout(saved)`; 파싱 실패 시 기본값 |
| 레이아웃 초기화 | 사용 | 메뉴 `tool_layout` → `_ui.preferences.save('init')` 후 페이지 새로고침 (`varsql.db.ui.js` 574행) |
| 창 리사이즈 대응 | 사용 | `$(window).resize` 20ms 디바운스 → `updateSize()` |
| 내부 API 의존 | 사용 | `_$getItemsByProperty`, `_maximisedItem`, `container._config` (비공개 API) |
| Popout(별도 창) | **미사용** | `showPopoutIcon:false`, popout 호출 코드 없음 |
| Selection | 미사용 | `selectionEnabled:false` |
| eventHub(창 간 통신) | 미사용 | 호출 없음 |
| createDragSource(외부 드래그 소스) | 미사용 | 호출 없음 |
| setTitle(제목 변경) | 미사용 | 호출 없음 |
| 최소화 | 미사용 | 라벨만 정의 |

## 6. 이벤트 사용 상세

| 이벤트 | 처리 |
| --- | --- |
| `componentCreated` | 닫기 버튼 제거, 동적 추가 플래그 처리, 활성 탭이면 `initComponent` |
| `tabCreated` | 제목 더블클릭 → 최대화 토글 |
| `itemDestroyed` | plugin 컴포넌트 `destroy()` 호출 |
| `stackCreated` | stack 내 컴포넌트 `initFlag=false` (재배치 후 재초기화 유도) |
| `activeContentItemChanged` | 미초기화 컴포넌트 lazy init, sqlEditor 활성 시 z-index 보정 |
| `initialised` / `stateChanged` | 레이아웃 자동 저장 |
| container `resize` | 첫 resize 무시 후 컴포넌트 `resize(state,{width,height})` 호출 |

## 7. 화면 배치와 SQL 기능의 분리

- **Golden Layout 담당**: 4개 고정 패널 + 동적 plugin 패널의 배치, 탭, 분할, 리사이즈, 최대화, 레이아웃 저장/복원.
- **Golden Layout 비담당(애플리케이션 담당)**:
  - **여러 SQL Editor 탭**은 Golden Layout 이 아니라 `sqlEditor` 패널 내부의 `$.pubTab('#varsqlSqlFileTab')` (`pub.tab.js`) 로 구현되어 있다(`_ui.SQL._initTab`, 2989행). SQL 파일 탭 저장은 서버 `/sql/file/sqlFileTab`.
  - SQL 실행, 결과 그리드(`pub.grid.js`), DB 객체 트리, 메타 탭(`$.pubTab`)은 각 컴포넌트의 `init()` 내부 로직.
- Editor ↔ Result 연결: 전역 `_ui.SQL` → `_ui.sqlDataArea` 직접 호출(전역 객체 공유). 레이아웃 계층을 통한 통신은 없다.

## 8. varsql-layout 이전 요구사항 (도출)

필수: Row/Column/Stack/Component 트리, 비율 기반 크기, 스플리터 리사이즈(최소 크기), 탭 헤더(활성/순서 변경/닫기 가능 여부), 탭·패널 DnD(stack 합치기, 상하좌우 분할 생성, 드롭 영역 표시, 컨테이너 내 제한), 최대화/복원(더블클릭 포함), id 기반 탐색·활성화, 동적 패널 추가(특정 stack 또는 root), 이벤트(created/destroyed/activeChanged/stateChanged/resize), lazy init, JSON 저장/복원 + 버전, **기존 Golden Layout `toConfig()` JSON 변환기**(사용자 저장 레이아웃 호환), 컨테이너 ResizeObserver.

불필요(구현 제외): Popout, eventHub, selection, 외부 drag source. 사용자 요청 목록의 "Panel 제목 변경", "최소화"는 현재 미사용이지만 SQL Editor 탭 요구사항(5.4.E)이 있어 API 로만 단순 제공한다.
