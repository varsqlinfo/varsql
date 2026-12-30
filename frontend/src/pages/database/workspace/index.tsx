import type { LayoutConfigInput, LayoutView } from '@daracl/layout';
import type { ComponentRegistry } from '@daracl/layout/react';
import type { WorkspaceInfo } from './apis';
import type { SqlTabStore } from './sqlTabs';
import type { WorkspaceStore } from './store';
import { DaraclLayout } from '@daracl/layout/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorView, LoadingView } from '@/common/components/StatusView';
import { requestTheme } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { cancelSqlOnLeave, fetchWorkspace } from './apis';
import { createLayoutStorage, goldenLayoutOptions, readMainSetting } from './layoutStorage';
import { MetadataPanel } from './panels/MetadataPanel';
import { ObjectPanel } from './panels/ObjectPanel';
import { disposeSqlModels, SqlEditorPanel } from './panels/SqlEditorPanel';
import { SqlResultPanel } from './panels/SqlResultPanel';
import { openWorkspaceComponent, workspaceComponentPanels } from './plugins';
import { createSqlTabStore, isDirty, SqlTabContext } from './sqlTabs';
import { createWorkspaceStore, MAIN_THEME_PROP, SELECT_SCHEMA_PROP, WorkspaceContext } from './store';
import { registerWorkspace } from './workspaceHandles';
import { WorkspaceMenuBar } from './WorkspaceMenuBar';
import '@daracl/layout/style.css';
// 그리드 CSS 는 @daracl/grid 의 것을 쓴다. @daracl/grid-react/style.css 는 grid-react 를 만들 때의 그리드(1.0.7) CSS 사본이라 새 버전의 스타일(autocomplete 등)이 없다
import '@daracl/grid/dist/daracl.grid.css';

/** SQL 작업 화면 기본 배치(기존 Golden Layout 기본 설정과 같은 배치) */
export const defaultLayout: LayoutConfigInput = {
  root: {
    type: 'row',
    children: [
      {
        type: 'column',
        size: 25,
        children: [
          { type: 'stack', size: 60, children: [{ id: 'dbObject', component: 'dbObject', title: t('객체'), closable: false }] },
          { type: 'stack', size: 40, children: [{ id: 'dbMetadata', component: 'dbMetadata', title: t('메타 정보'), closable: false }] },
        ],
      },
      {
        type: 'column',
        size: 75,
        children: [
          { type: 'stack', size: 55, children: [{ id: 'sqlEditor', component: 'sqlEditor', title: 'SQL', closable: false }] },
          { type: 'stack', size: 45, children: [{ id: 'sqlData', component: 'sqlData', title: t('결과'), closable: false }] },
        ],
      },
    ],
  },
};

/**
 * 패널은 처음 보일 때 만든다(lazy). 같은 스택에 겹친 탭(예: 객체 / 용어집 / 이력)은 누를 때 불러온다.
 * 한 번 만든 패널은 탭을 옮겨도 그대로 둔다(편집기 내용, 결과 유지)
 */
const components: ComponentRegistry = {
  dbObject: { component: ObjectPanel, lazy: true },
  dbMetadata: { component: MetadataPanel, lazy: true },
  sqlEditor: { component: SqlEditorPanel, lazy: true },
  sqlData: { component: SqlResultPanel, lazy: true },
  // 컴포넌트(도구 > 컴포넌트보기): plugins/index.ts 의 등록 표
  ...workspaceComponentPanels(),
};

/**
 * DB 하나의 SQL 작업 화면(기존 database/main.jsp + varsql.db.ui.js).
 * 들어올 때 GET /api/databases/{conuid}/workspace 로 권한 검사와 접속 이력 저장을 한다.
 */
export default function DatabaseWorkspace({ conuid, name, active = true }: { conuid: string; name?: string; /** 지금 보고 있는 DB 탭인지 */ active?: boolean }) {
  // 다시 시도: 같은 DB 를 다시 읽는다
  const [attempt, setAttempt] = useState(0);
  const [store, setStore] = useState<WorkspaceStore | null>(null);
  const [tabStore, setTabStore] = useState<SqlTabStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const layoutRef = useRef<LayoutView | null>(null);
  const info = store?.getState().info ?? null;
  // 레이아웃은 DB 별 사용자 설정(main.database.setting)에 저장한다
  const storage = useMemo(() => (info ? createLayoutStorage(info.conuid, readMainSetting(info)) : null), [info]);

  useEffect(() => {
    let active = true;
    setStore(null);
    setTabStore(null);
    setError(null);
    let workspace: WorkspaceStore | null = null;
    // 닫은 탭의 결과를 버리고, 편집기 모델은 편집기가 다음 모델로 바꾼 뒤 정리한다
    const sqlTabs = createSqlTabStore(conuid, undefined, (sqlIds) => {
      workspace?.getState().dropResults(sqlIds);
      setTimeout(() => disposeSqlModels(conuid, sqlIds), 0);
    });
    fetchWorkspace(conuid)
      .then((info: WorkspaceInfo) => {
        if (!active) return;
        workspace = createWorkspaceStore(info);
        setStore(workspace);
        setTabStore(sqlTabs);
        void sqlTabs.getState().load();
      })
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
      disposeSqlModels(conuid, sqlTabs.getState().tabs.map((tab) => tab.sqlId));
    };
  }, [conuid, attempt]);

  // 고른 스키마를 화면 설정에 저장한다(기존 _ui.preferences.save({selectSchema}))
  useEffect(() => {
    if (!store || !storage) return undefined;
    return store.subscribe((state, prev) => {
      if (state.schema !== prev.schema) storage.update({ [SELECT_SCHEMA_PROP]: state.schema }).catch(() => undefined);
      // 테마는 DB 마다 따로 저장한다(기존 _ui.preferences.save({mainTheme}))
      if (state.theme !== prev.theme) storage.update({ [MAIN_THEME_PROP]: state.theme }).catch(() => undefined);
    });
  }, [store, storage]);

  // 이 DB 탭을 보는 동안 본문 테마는 이 DB 의 테마다(탭을 바꾸면 그 탭의 테마로 바뀐다). 상단 바는 사용자 테마 그대로
  useEffect(() => {
    if (!store || !active) return undefined;
    requestTheme(store.getState().theme);
    const unsubscribe = store.subscribe((state, prev) => {
      if (state.theme !== prev.theme) requestTheme(state.theme);
    });
    return () => {
      unsubscribe();
      // 이 화면을 떠나면 사용자 테마로 돌아간다(다른 DB 탭으로 가면 그 탭이 바로 다시 정한다)
      requestTheme(null);
    };
  }, [store, active]);

  // 메인 화면의 DB 새로 고침이 저장 안 한 SQL 을 묻고 저장할 수 있게 알린다
  useEffect(() => {
    if (!tabStore || !store) return undefined;
    return registerWorkspace(conuid, {
      dirtyCount: () => tabStore.getState().tabs.filter(isDirty).length,
      saveAll: async () => tabStore.getState().saveAll(),
      cancelRunning: async () => {
        if (store.getState().executing) await store.getState().cancel();
      },
    });
  }, [conuid, tabStore, store]);

  // 새로 고침 · 탭 닫기로 화면을 떠나면 실행 중인 SQL 을 바로 취소한다(못 보내도 서버의 감시가 정리한다)
  useEffect(() => {
    if (!store) return undefined;
    const onLeave = () => {
      const { executing, requid } = store.getState();
      if (executing && requid) cancelSqlOnLeave(conuid, requid);
    };
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, [conuid, store]);

  // 패널에서 다른 컴포넌트 패널(게시판 등)을 열 수 있게 스토어에 올린다
  useEffect(() => {
    if (!store) return undefined;
    store.getState().setOpenComponent((component) => {
      openWorkspaceComponent(layoutRef.current, component);
    });
    return () => store.getState().setOpenComponent(null);
  }, [store]);

  if (error) return <ErrorView title={t('{0} 를 열지 못했습니다.', name ?? t('데이터베이스'))} message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!store || !tabStore || !storage) return <LoadingView label={t('데이터베이스 불러오는 중…')} detail={name} />;

  return (
    <WorkspaceContext value={store}>
      <SqlTabContext value={tabStore}>
        <div className="flex h-full flex-col">
          <WorkspaceMenuBar layoutRef={layoutRef} />
          <DaraclLayout
            ref={layoutRef}
            className="min-h-0 flex-1"
            defaultLayout={defaultLayout}
            initialLayout={defaultLayout}
            components={components}
            storage={storage}
            saveDelay={1000}
            goldenLayout={goldenLayoutOptions}
          />
        </div>
      </SqlTabContext>
    </WorkspaceContext>
  );
}
