import type { DaraGridOptions } from '@daracl/grid-react';
import type { ContainerNode, LayoutConfig, LayoutConfigInput, LayoutStorageAdapter, LayoutView, PanelEvent } from '@daracl/layout';
import type { ComponentRegistry, PanelComponentProps } from '@daracl/layout/react';
import type { SqlResult } from '../apis';
import { DaraGrid } from '@daracl/grid-react';
import { DaraclLayout } from '@daracl/layout/react';
import { LayoutTemplate, Play } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { GRID_SEARCH, WORKSPACE_GRID_BODY, WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { createUid } from '@/common/utils/uid';
import { FormAlert } from '@/layouts/AuthLayout';
import { executeSql } from '../apis';
import { fetchMultiDbInfo, parseSetting, savePreference } from '../apis/tools';
import { toGridFields } from '../panels/SqlResultPanel';

/** 설정 키(기존과 같다): { sql, conuids, layout } */
const SETTING_KEY = 'multiple.database.sqlexecute';
/** 패널 컴포넌트 이름 */
const SQL_COMPONENT = 'mdbSql';
const RESULT_COMPONENT = 'mdbResult';
const SQL_PANEL_ID = 'mdbSql';

interface DbItem {
  conuid: string;
  type: string;
  name: string;
}

interface DbRun {
  status: 'running' | 'done' | 'error';
  result?: SqlResult;
  message?: string;
}

/** 결과 패널 id */
export const resultPanelId = (conuid: string) => `mdbResult-${conuid}`;

/** 결과 패널 하나 */
function resultPanel(db: DbItem, current: string) {
  return { type: 'panel' as const, id: resultPanelId(db.conuid), component: RESULT_COMPONENT, title: db.name, closable: db.conuid !== current, state: { conuid: db.conuid } };
}

/**
 * 기본 레이아웃(기존 화면과 같다): 위 SQL(DB 목록 + 편집기), 아래 DB 별 결과를 가로로.
 * 결과가 없으면 SQL 패널만.
 */
export function buildMultiDbLayout(results: DbItem[], current: string): LayoutConfigInput {
  const sql = { type: 'stack' as const, size: 40, children: [{ id: SQL_PANEL_ID, component: SQL_COMPONENT, title: 'SQL', closable: false }] };
  if (results.length === 0) return { root: sql };
  const stacks = results.map((db) => ({ type: 'stack' as const, children: [resultPanel(db, current)] }));
  const bottom = stacks.length === 1 ? { ...stacks[0], size: 60 } : { type: 'row' as const, size: 60, children: stacks };
  return { root: { type: 'column', children: [sql, bottom] } };
}

/** 레이아웃의 결과 패널 DB(왼쪽 위부터) */
function resultConuids(layout: LayoutView): string[] {
  return layout.findPanels(RESULT_COMPONENT).map((panel) => String(panel.state?.conuid ?? '')).filter(Boolean);
}

/**
 * 결과 패널들이 나란히 있는 분할(row / column) 중 결과 패널이 가장 많은 것.
 * 자식이 모두 결과 패널만 있는 stack 일 때만 고른다(사용자가 다른 패널과 섞어 놓았으면 건드리지 않는다).
 */
export function findResultSplit(root: ContainerNode | null): { id: string; count: number } | null {
  let best: { id: string; count: number } | null = null;
  const visit = (node: ContainerNode) => {
    if (node.type === 'stack') return;
    const allResults = node.children.every((child) => child.type === 'stack' && child.children.length > 0 && child.children.every((panel) => panel.component === RESULT_COMPONENT));
    if (allResults && node.children.length > 1 && (!best || node.children.length > best.count)) best = { id: node.id, count: node.children.length };
    node.children.forEach(visit);
  };
  if (root) visit(root);
  return best;
}

/** 결과 패널 크기를 같게(DB 를 넣거나 뺄 때 마지막 패널만 반씩 작아지지 않게) */
export function equalizeResults(layout: LayoutView) {
  const split = findResultSplit(layout.getConfig().root);
  if (!split) return;
  const size = 100 / split.count;
  layout.resizeChildren(split.id, Array.from({ length: split.count }, () => size));
}

/** @daracl/layout 저장값인지(기존 Golden Layout 저장값은 컴포넌트가 달라 쓰지 않는다) */
function isLayoutConfig(value: unknown): value is LayoutConfig {
  return !!value && typeof value === 'object' && 'root' in value && 'version' in value;
}

interface MultiDbState {
  current: string;
  dbs: DbItem[];
  chosen: string[];
  toggle: (conuid: string, checked: boolean) => void;
  toggleAll: (checked: boolean) => void;
  sql: string;
  setSql: (sql: string) => void;
  run: () => void;
  running: boolean;
  runs: Record<string, DbRun>;
  limit: number;
  error: string | null;
  resetLayout: () => void;
}

const MultiDbContext = createContext<MultiDbState | null>(null);

function useMultiDb(): MultiDbState {
  const value = use(MultiDbContext);
  if (!value) throw new Error('MultiDbContext 가 없습니다.');
  return value;
}

/** SQL 패널: 실행 툴바 + 왼쪽 DB 목록 + 편집기(기존 Sql 컴포넌트) */
function SqlPanel({ panel }: PanelComponentProps) {
  const { dbs, chosen, toggle, toggleAll, sql, setSql, run, running, limit, error, resetLayout } = useMultiDb();
  const allChecked = dbs.length > 0 && chosen.length === dbs.length;
  return (
    <div className="flex flex-col gap-1.5 p-1.5" style={{ height: panel.height }}>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" disabled={running} title={`${t('실행')} (Ctrl+Enter)`} onClick={run}>
          <Play />
          {t('실행')}
        </Button>
        <span className="text-xs text-muted-foreground">{`LIMIT ${limit}`}</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={resetLayout}>
          <LayoutTemplate />
          {t('레이아웃 초기화')}
        </Button>
      </div>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div className="flex min-h-0 flex-1 gap-1.5">
        <fieldset className="flex w-48 shrink-0 flex-col gap-1 overflow-auto rounded-md border p-1.5">
          <legend className="px-1 text-xs font-medium">{t('실행할 DB ({0}/{1})', chosen.length, dbs.length)}</legend>
          <label className="flex items-center gap-1.5 border-b pb-1 text-xs text-muted-foreground">
            <input type="checkbox" checked={allChecked} onChange={(e) => toggleAll(e.target.checked)} />
            {t('전체')}
          </label>
          {dbs.map((db) => (
            <label key={db.conuid} className="flex items-center gap-1.5 text-sm" title={db.name}>
              <input type="checkbox" checked={chosen.includes(db.conuid)} onChange={(e) => toggle(db.conuid, e.target.checked)} />
              <span className="min-w-0 flex-1 truncate">{db.name}</span>
              <span className="text-[11px] text-muted-foreground">{db.type}</span>
            </label>
          ))}
        </fieldset>
        <div
          className="min-w-0 flex-1"
          onKeyDownCapture={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              run();
            }
          }}
        >
          <LazyCodeViewer value={sql} language="sql" label="SQL" onChange={setSql} className="h-full overflow-hidden rounded-md border" />
        </div>
      </div>
    </div>
  );
}

const GRID_OPTIONS = { body: WORKSPACE_GRID_BODY, search: GRID_SEARCH, aside: { lineNumber: { enabled: true, width: 40 } } } as unknown as DaraGridOptions;
/** 결과 패널 위 상태 줄 높이 */
const STATUS_HEIGHT = 24;

/** DB 하나의 결과(기존 Result 컴포넌트). 크기는 레이아웃 나누기로 조절 */
function ResultPanel({ panel }: PanelComponentProps<{ conuid: string }>) {
  const { dbs, runs } = useMultiDb();
  const conuid = panel.state.conuid;
  const db = dbs.find((item) => item.conuid === conuid);
  const run = runs[conuid];
  const fields = useMemo(() => (run?.status === 'done' && run.result ? toGridFields(run.result) : []), [run]);
  const count = run?.result?.resultCnt ?? run?.result?.data?.length ?? 0;
  return (
    <section aria-label={panel.title} className="flex flex-col" style={{ height: panel.height }}>
      <div className="flex shrink-0 items-center gap-2 border-b px-2 text-xs" style={{ height: STATUS_HEIGHT }}>
        <span className="text-muted-foreground">{db?.type}</span>
        <span className={cn('ml-auto', run?.status === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
          {!run ? t('실행 전') : run.status === 'running' ? t('실행 중…') : run.status === 'error' ? t('오류') : t('{0} 건', count)}
        </span>
      </div>
      {run?.status === 'done' && run.result && fields.length > 0
        ? <DaraGrid items={run.result.data ?? []} fields={fields} height={Math.max(60, Math.floor(panel.height) - STATUS_HEIGHT)} gridStyle={WORKSPACE_GRID_STYLE} options={GRID_OPTIONS} />
        : (
            <div className="min-h-0 flex-1 overflow-auto p-2">
              {run?.status === 'error' && <FormAlert type="error">{run.message}</FormAlert>}
              {run?.status === 'done' && <p className="text-sm">{run.result?.resultMessage || t('{0} 건 처리', count)}</p>}
            </div>
          )}
    </section>
  );
}

const COMPONENTS: ComponentRegistry = {
  [SQL_COMPONENT]: SqlPanel,
  [RESULT_COMPONENT]: ResultPanel,
};

/**
 * 여러 DB 에 같은 SQL 실행(기존 utils/multiDbSqlExecute.jsp, Golden Layout → @daracl/layout).
 * 위 SQL 패널, 아래 DB 별 결과 패널. DB 를 고르면 결과 패널이 생기고 패널을 닫으면 고른 것이 풀린다(지금 DB 는 닫을 수 없다).
 * 패널 크기 / 위치는 레이아웃으로 바꾸고 설정(multiple.database.sqlexecute 의 layout)에 저장한다.
 */
export function MultiDbSqlDialog({ conuid, open, onClose, limit }: { conuid: string; open: boolean; onClose: () => void; limit: number }) {
  const [dbs, setDbs] = useState<DbItem[] | null>(null);
  const [initialChosen, setInitialChosen] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [sql, setSql] = useState('');
  const [runs, setRuns] = useState<Record<string, DbRun>>({});
  const [error, setError] = useState<string | null>(null);
  const layoutRef = useRef<LayoutView | null>(null);
  /** 저장된 설정(다른 값은 그대로 두고 sql / conuids / layout 만 바꾼다) */
  const settingRef = useRef<Record<string, unknown>>({});
  const sqlRef = useRef(sql);
  sqlRef.current = sql;

  useEffect(() => {
    if (!open) return;
    fetchMultiDbInfo(conuid)
      .then((info) => {
        const saved = parseSetting(info.settingInfo, {} as Record<string, unknown>);
        settingRef.current = saved;
        const list = info.dblist ?? [];
        const ids = list.map((db) => db.conuid);
        const savedIds = Array.isArray(saved.conuids) ? (saved.conuids as unknown[]).map(String).filter((id) => ids.includes(id)) : [];
        const first = savedIds.length > 0 ? savedIds : ids.includes(conuid) ? [conuid] : [];
        setSql(typeof saved.sql === 'string' ? saved.sql : '');
        setInitialChosen(first);
        setChosen(first);
        setDbs(list);
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, open]);

  const save = useCallback((patch: Record<string, unknown>) => {
    settingRef.current = { ...settingRef.current, ...patch };
    return savePreference(conuid, SETTING_KEY, JSON.stringify(settingRef.current)).catch(() => undefined);
  }, [conuid]);

  const dbMap = useMemo(() => new Map((dbs ?? []).map((db) => [db.conuid, db])), [dbs]);
  const defaultLayout = useMemo(
    () => buildMultiDbLayout(initialChosen.map((id) => dbMap.get(id)).filter((db): db is DbItem => !!db), conuid),
    [initialChosen, dbMap, conuid],
  );
  /** 레이아웃 저장소: 설정의 layout 값. 기존 Golden Layout 저장값은 쓰지 않고 기본 레이아웃으로 */
  const storage = useMemo<LayoutStorageAdapter>(() => ({
    load: () => (isLayoutConfig(settingRef.current.layout) ? settingRef.current.layout : null),
    save: async (config) => save({ layout: config }),
    clear: async () => save({ layout: undefined }),
  }), [save]);

  /** 레이아웃의 결과 패널 → 고른 DB(패널을 닫거나 옮겨도 맞춘다) */
  const syncChosen = useCallback(() => {
    const layout = layoutRef.current;
    if (!layout) return;
    const ids = resultConuids(layout);
    setChosen((prev) => (prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids));
  }, []);

  const onReady = useCallback((layout: LayoutView) => {
    layoutRef.current = layout;
    // 저장된 레이아웃에 없어진 DB 패널이 있으면 뺀다
    layout.findPanels(RESULT_COMPONENT).forEach((panel) => {
      if (!dbMap.has(String(panel.state?.conuid ?? ''))) layout.removePanel(panel.id);
    });
    syncChosen();
  }, [dbMap, syncChosen]);

  /** 결과 패널 넣기: 마지막 결과 패널 오른쪽(없으면 SQL 아래) */
  const addResult = useCallback((id: string) => {
    const layout = layoutRef.current;
    const db = dbMap.get(id);
    if (!layout || !db || layout.getPanel(resultPanelId(id))) return;
    const last = layout.findPanels(RESULT_COMPONENT).at(-1);
    layout.addPanel(resultPanel(db, conuid), last ? { targetId: last.id, position: 'right' } : { targetId: SQL_PANEL_ID, position: 'bottom' });
  }, [dbMap, conuid]);

  const toggle = useCallback((id: string, checked: boolean) => {
    const layout = layoutRef.current;
    if (!layout) return;
    if (checked) addResult(id);
    else layout.removePanel(resultPanelId(id));
    equalizeResults(layout);
    syncChosen();
  }, [addResult, syncChosen]);

  const toggleAll = useCallback((checked: boolean) => {
    const layout = layoutRef.current;
    if (!layout) return;
    layout.batch(() => (dbs ?? []).forEach((db) => (checked ? addResult(db.conuid) : layout.removePanel(resultPanelId(db.conuid)))));
    equalizeResults(layout);
    syncChosen();
  }, [dbs, addResult, syncChosen]);

  const running = Object.values(runs).some((item) => item.status === 'running');
  const runningRef = useRef(running);
  runningRef.current = running;
  const chosenRef = useRef(chosen);
  chosenRef.current = chosen;

  const run = useCallback(() => {
    const text = sqlRef.current;
    const ids = chosenRef.current;
    if (runningRef.current) return;
    if (!text.trim()) {
      setError(t('SQL 을 입력하세요.'));
      return;
    }
    if (ids.length === 0) {
      setError(t('실행할 DB 를 고르세요.'));
      return;
    }
    setError(null);
    // 기존과 같이 SQL 과 고른 DB 를 설정에 저장
    void save({ sql: text, conuids: ids });
    setRuns(Object.fromEntries(ids.map((id) => [id, { status: 'running' }])));
    void Promise.all(ids.map(async (id) => {
      try {
        const results = await executeSql(id, { sql: text, limit, requid: createUid() });
        const grid = results.find((item) => item.column && item.column.length > 0) ?? results[results.length - 1];
        setRuns((prev) => ({ ...prev, [id]: { status: 'done', result: grid } }));
      } catch (e) {
        setRuns((prev) => ({ ...prev, [id]: { status: 'error', message: (e as Error).message } }));
      }
    }));
  }, [limit, save]);

  const resetLayout = useCallback(async () => {
    if (!await confirmDialog({ title: t('레이아웃 초기화'), message: t('패널 배치를 처음 상태로 되돌릴까요?'), confirmLabel: t('초기화') })) return;
    layoutRef.current?.reset();
    syncChosen();
  }, [syncChosen]);

  const state = useMemo<MultiDbState>(() => ({
    current: conuid,
    dbs: dbs ?? [],
    chosen,
    toggle,
    toggleAll,
    sql,
    setSql,
    run,
    running,
    runs,
    limit,
    error,
    resetLayout: () => void resetLayout(),
  }), [conuid, dbs, chosen, toggle, toggleAll, sql, run, running, runs, limit, error, resetLayout]);

  return (
    <Dialog open={open} title={t('여러 DB 에 SQL 실행')} onClose={onClose} className="h-[90vh] max-w-7xl">
      <div className="h-full min-h-[30rem]">
        {!dbs && error && <FormAlert type="error">{error}</FormAlert>}
        {dbs && (
          <MultiDbContext value={state}>
            <DaraclLayout
              className="h-full"
              initialLayout={defaultLayout}
              defaultLayout={defaultLayout}
              components={COMPONENTS}
              storage={storage}
              saveDelay={500}
              onReady={onReady}
              onLayoutChange={syncChosen}
              onPanelRemove={(event: PanelEvent) => {
                if (event.panel.component !== RESULT_COMPONENT) return;
                // 탭의 닫기로 뺐을 때도 남은 결과 패널 크기를 같게
                if (layoutRef.current) equalizeResults(layoutRef.current);
                syncChosen();
              }}
            />
          </MultiDbContext>
        )}
      </div>
    </Dialog>
  );
}
