import type { PlanResult, SqlResult, WorkspaceInfo } from './apis';
import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { readUserTheme } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { unescapeHtml } from '@/common/utils/html';
import { createUid } from '@/common/utils/uid';
import { ApiError } from '@/http/api-result';
import * as api from './apis';
import { readMainSetting } from './layoutStorage';

export interface SelectedObject {
  objectType: string;
  name: string;
}

export interface SqlError {
  message: string;
  /** 오류가 난 문장 순번(0부터, 백엔드 body.metadata.errorLine). 편집기 줄 번호가 아니다 */
  statementIndex?: number;
}

/** SQL 파일 탭 하나의 결과(기존 화면은 파일 탭마다 결과 그리드를 따로 유지했다) */
export interface ResultView {
  results: SqlResult[];
  activeResult: number;
  error: SqlError | null;
  /** 이 탭에서 마지막으로 구한 실행계획(문장별) */
  plans: PlanResult[];
  planError: string | null;
  /** 이 탭에서 마지막으로 계획을 구한 SQL(같은 SQL 로 다시 구할 때 쓴다) */
  planRequest: { sql: string; sqlParam?: string } | null;
}

/** 실행 로그 한 줄(기존 화면의 결과 > 로그 탭) */
export interface SqlLogEntry {
  id: number;
  /** 끝난 시각(epoch ms) */
  time: number;
  ok: boolean;
  message: string;
  /** 실패한 SQL(앞부분) */
  sql?: string;
}

/** 조회(SELECT) 이력 한 건: 실행한 SQL 과 그때의 결과(결과 패널의 이력) */
export interface SelectHistoryEntry {
  id: number;
  /** 끝난 시각(epoch ms) */
  time: number;
  /** 실행한 SQL(앞부분) */
  sql: string;
  /** 여러 문장을 실행했을 때 몇 번째 결과인지(1 부터). 하나면 없다 */
  seq?: number;
  result: SqlResult;
}

/** 조회 이력은 최근 것부터 이만큼만 둔다 */
export const MAX_SELECT_HISTORY = 10;

/** 로그는 최근 것부터 이만큼만 둔다 */
export const MAX_SQL_LOGS = 300;

/** 결과 한 건의 로그 문구 */
export function resultLogMessage(result: SqlResult): string {
  const delay = result.delay != null ? t(' ({0}초)', result.delay) : '';
  if (result.column && result.column.length > 0) return t('{0}건 조회{1}', result.resultCnt ?? result.data?.length ?? 0, delay);
  return result.resultMessage ?? t('{0}건 처리{1}', result.resultCnt ?? 0, delay);
}

const EMPTY_VIEW: ResultView = { results: [], activeResult: 0, error: null, plans: [], planError: null, planRequest: null };

export interface RunOptions {
  /** SQL 파라미터(JSON 문자열, #{이름} 값) */
  sqlParam?: string;
  /** 결과를 둘 탭(기본: 지금 보이는 탭) */
  key?: string | null;
}

/** 상단 메뉴가 SQL Editor 에 보내는 명령 */
/** 게시판 글쓰기에 채울 내용. id 는 같은 내용을 다시 보내도 새 요청으로 알아보게 하는 번호 */
export interface BoardDraft {
  id: number;
  title: string;
  contents: string;
}

export type EditorCommand = 'new' | 'open' | 'save' | 'saveAll' | 'undo' | 'redo' | 'find' | 'replace' | 'format' | 'run';

/** 기존 화면의 LIMIT 선택값: 100, 500, 1000, 5000, 10000 중 최대 조회 건수보다 작은 것 + 최대 조회 건수 */
export function limitOptions(limitSelectRow: number): number[] {
  const max = limitSelectRow > 0 ? limitSelectRow : 1000;
  const list = [100, 500, 1000, 5000, 10000].filter((value) => value < max);
  return [...list, max];
}

/** 처음 LIMIT(기존 화면 기본값 100, 최대 건수가 더 작으면 최대 건수) */
export function defaultLimit(limitSelectRow: number): number {
  return limitOptions(limitSelectRow)[0];
}

/** 화면 설정(main.database.setting)에 저장하는 선택 스키마 속성(기존 screenSetting.selectSchema) */
export const SELECT_SCHEMA_PROP = 'selectSchema';

/** 화면 설정(main.database.setting)에 저장하는 테마 속성(기존 screenSetting.mainTheme). DB 마다 따로 둔다 */
export const MAIN_THEME_PROP = 'mainTheme';
export type WorkspaceTheme = 'light' | 'dark';

/** DB 에 저장해 둔 테마. 없으면 fallback(사용자 테마) */
export function initialTheme(info: Pick<WorkspaceInfo, 'screenSetting'>, fallback: WorkspaceTheme): WorkspaceTheme {
  const saved = readMainSetting(info)[MAIN_THEME_PROP];
  return saved === 'dark' || saved === 'light' ? saved : fallback;
}

/** 접속 기본 스키마(기존 _g_options.schema) */
export function defaultSchemaOf(info: Pick<WorkspaceInfo, 'screenConfigInfo'>): string {
  return String(info.screenConfigInfo?.schema ?? '');
}

/** 읽기 전용 접속인지(관리자 > Database 관리의 "읽기 전용(SELECT 만 실행)"). 서버도 SELECT 외의 실행과 데이터 수정 저장을 막는다 */
export function isReadOnlyOf(info: Pick<WorkspaceInfo, 'screenConfigInfo'>): boolean {
  return info.screenConfigInfo?.onlySelect === true;
}

/** 고를 수 있는 스키마(DB 이름을 쓰는 DB 는 데이터베이스) 목록 */
export function schemaListOf(info: Pick<WorkspaceInfo, 'screenConfigInfo'>): string[] {
  const list = info.screenConfigInfo?.schemaList;
  return Array.isArray(list) ? list.map(String) : [];
}

/** 처음 스키마: 사용자가 고른 스키마가 목록에 있으면 그것, 아니면 기본 스키마(기존 initSchema) */
export function initialSchema(info: Pick<WorkspaceInfo, 'screenConfigInfo' | 'screenSetting'>): string {
  const saved = readMainSetting(info)[SELECT_SCHEMA_PROP];
  return typeof saved === 'string' && schemaListOf(info).includes(saved) ? saved : defaultSchemaOf(info);
}

/** SQL 에 쓰는 객체 이름: 기본 스키마가 아닌 스키마를 보고 있으면 스키마.이름(기존 getTableName) */
export function qualifiedName(name: string, schema: string, defaultSchema: string): string {
  return schema && schema !== defaultSchema ? `${schema}.${name}` : name;
}

export interface WorkspaceState {
  conuid: string;
  info: WorkspaceInfo;
  /** 객체 패널에서 보고 있는 스키마(기존 _g_options.param.schema). 객체 / 메타 / SQL 실행 요청에 넣는다 */
  schema: string;
  /** 스키마 바꾸기: 고른 객체를 비운다 */
  setSchema: (schema: string) => void;
  /** 이 DB 탭의 테마(기존 screenSetting.mainTheme). 탭을 보는 동안 화면 테마가 된다 */
  theme: WorkspaceTheme;
  setTheme: (theme: WorkspaceTheme) => void;
  selectedObject: SelectedObject | null;
  results: SqlResult[];
  activeResult: number;
  executing: boolean;
  requid: string | null;
  error: SqlError | null;
  /** 지금 결과를 보여 주는 SQL 파일 탭 */
  resultKey: string | null;
  /** 보이지 않는 탭의 결과 */
  resultViews: Record<string, ResultView>;
  /** 실행 로그(최근 것이 앞). 작업 공간 전체에 하나 */
  logs: SqlLogEntry[];
  /** 조회(SELECT) 이력(최근 것이 앞, 최대 MAX_SELECT_HISTORY). 작업 공간 전체에 하나, 화면을 닫으면 없어진다 */
  selectHistory: SelectHistoryEntry[];
  /** 이력의 결과를 결과 영역에 다시 보여 준다(SQL 을 다시 실행하지 않는다) */
  showSelectHistory: (id: number) => void;
  clearSelectHistory: () => void;
  /** 실행할 때마다 1 씩 는다(결과 패널이 결과 / 로그 탭을 고르는 데 쓴다) */
  runSeq: number;
  /** 지금 보는 SQL 파일 탭의 실행계획(문장별). 결과와 같이 탭마다 따로 둔다 */
  plans: PlanResult[];
  planLoading: boolean;
  /** 계획을 구하고 있는 SQL 파일 탭 */
  planTarget: string | null;
  planError: string | null;
  /** 실행계획을 구할 때마다 1 씩 는다(결과 패널이 실행계획 탭으로 옮기는 데 쓴다) */
  planSeq: number;
  /** 마지막으로 계획을 구한 SQL(같은 SQL 로 다시 구할 때 쓴다) */
  planRequest: { sql: string; sqlParam?: string } | null;
  /** 실행계획 구하기. analyze 면 실제로 실행해서 구한다 */
  /** key 는 계획을 둘 SQL 파일 탭(없으면 지금 보는 탭) */
  explainSql: (sql: string, options?: { key?: string | null; sqlParam?: string; analyze?: boolean }) => Promise<void>;
  /** SQL 실행 LIMIT(편집기 위 선택) */
  limit: number;
  setLimit: (limit: number) => void;
  clearLogs: () => void;
  /** SQL Editor 가 등록하는 텍스트 넣기 함수(객체 이름 넣기 등) */
  editorInsert: ((text: string) => void) | null;
  /** SQL Editor 가 등록하는 명령 처리 함수 */
  editorCommand: ((command: EditorCommand) => void) | null;
  /** 작업 화면이 등록하는 컴포넌트 패널 열기(게시판 등) */
  openComponent: ((name: string) => void) | null;
  setOpenComponent: (fn: ((name: string) => void) | null) => void;
  /** 게시판 글쓰기에 채울 내용(SQL 편집기의 [게시판에 추가]). 게시판이 받아 가면 비운다 */
  boardDraft: BoardDraft | null;
  setBoardDraft: (draft: Omit<BoardDraft, 'id'> | null) => void;
  selectObject: (object: SelectedObject | null) => void;
  setActiveResult: (index: number) => void;
  setEditorInsert: (fn: ((text: string) => void) | null) => void;
  setEditorCommand: (fn: ((command: EditorCommand) => void) | null) => void;
  runSql: (sql: string, options?: RunOptions) => Promise<void>;
  /** 결과 영역을 다른 SQL 파일 탭으로 바꾼다 */
  setResultKey: (key: string | null) => void;
  /** 닫은 탭의 결과 버리기 */
  dropResults: (keys: string[]) => void;
  cancel: () => Promise<void>;
}

export type WorkspaceStore = ReturnType<typeof createWorkspaceStore>;

/** DB 작업 공간(탭) 하나의 상태. 탭마다 따로 만든다 */
export function createWorkspaceStore(info: WorkspaceInfo, deps: Pick<typeof api, 'executeSql' | 'cancelSql'> & Partial<Pick<typeof api, 'explainSql'>> = api) {
  return createStore<WorkspaceState>((set, get) => {
    // 실행 중에 다른 탭으로 옮겨도 결과 / 계획은 실행한 탭에 둔다
    const applyView = (key: string | null, view: Partial<ResultView>) => {
      if (get().resultKey === key) {
        set(view);
      } else if (key) {
        const views = get().resultViews;
        set({ resultViews: { ...views, [key]: { ...(views[key] ?? EMPTY_VIEW), ...view } } });
      }
    };
    return {
      conuid: info.conuid,
      info,
      schema: initialSchema(info),
      setSchema: (schema) => {
        if (!schema || schema === get().schema) return;
        set({ schema, selectedObject: null });
      },
      // 저장한 값이 없으면 사용자 테마(사용자 메뉴)에서 시작한다
      theme: initialTheme(info, readUserTheme()),
      setTheme: (theme) => set({ theme }),
      selectedObject: null,
      results: [],
      activeResult: 0,
      executing: false,
      requid: null,
      error: null,
      resultKey: null,
      resultViews: {},
      logs: [],
      selectHistory: [],
      showSelectHistory: (id) => {
        const entry = get().selectHistory.find((item) => item.id === id);
        if (entry) set({ results: [entry.result], activeResult: 0, error: null });
      },
      clearSelectHistory: () => set({ selectHistory: [] }),
      runSeq: 0,
      plans: [],
      planLoading: false,
      planError: null,
      planSeq: 0,
      planRequest: null,
      planTarget: null,
      explainSql: async (sql, options = {}) => {
        const text = sql.trim();
        if (!text || get().planLoading) return;
        const key = options.key === undefined ? get().resultKey : options.key;
        set({ planLoading: true, planTarget: key, planSeq: get().planSeq + 1 });
        applyView(key, { planError: null, planRequest: { sql: text, sqlParam: options.sqlParam } });
        try {
          const plans = await (deps.explainSql ?? api.explainSql)(info.conuid, { sql: text, sqlParam: options.sqlParam, schema: get().schema || undefined, analyze: options.analyze });
          applyView(key, { plans });
        } catch (e) {
          const index = e instanceof ApiError ? Number(e.body?.metadata?.errorLine ?? Number.NaN) : Number.NaN;
          const message = unescapeHtml(e instanceof Error ? e.message : String(e));
          applyView(key, { plans: [], planError: `${Number.isFinite(index) && index >= 0 ? t('[{0}번째 문장] ', index + 1) : ''}${message}` });
        } finally {
          set({ planLoading: false, planTarget: null });
        }
      },
      limit: defaultLimit(info.limitSelectRow),
      setLimit: (limit) => set({ limit: Math.min(limit, info.limitSelectRow > 0 ? info.limitSelectRow : limit) }),
      editorInsert: null,
      editorCommand: null,
      openComponent: null,
      setOpenComponent: (openComponent) => set({ openComponent }),
      boardDraft: null,
      setBoardDraft: (draft) => set({ boardDraft: draft ? { ...draft, id: (get().boardDraft?.id ?? 0) + 1 } : null }),
      selectObject: (selectedObject) => set({ selectedObject }),
      clearLogs: () => set({ logs: [] }),
      setActiveResult: (activeResult) => set({ activeResult }),
      setEditorInsert: (editorInsert) => set({ editorInsert }),
      setEditorCommand: (editorCommand) => set({ editorCommand }),
      setResultKey: (key) => {
        const state = get();
        if (state.resultKey === key) return;
        const views = { ...state.resultViews };
        if (state.resultKey) views[state.resultKey] = { results: state.results, activeResult: state.activeResult, error: state.error, plans: state.plans, planError: state.planError, planRequest: state.planRequest };
        const next = (key && views[key]) || EMPTY_VIEW;
        if (key) delete views[key];
        set({ resultKey: key, resultViews: views, ...next });
      },
      dropResults: (keys) => {
        const views = { ...get().resultViews };
        keys.forEach((key) => delete views[key]);
        set({ resultViews: views });
        // 보이던 탭을 닫았으면 결과를 비우고 연결도 끊는다(다음 탭으로 바꿀 때 닫은 탭 결과를 다시 저장하지 않게)
        if (keys.includes(get().resultKey ?? '')) set({ ...EMPTY_VIEW, resultKey: null });
      },
      runSql: async (sql, options = {}) => {
        const text = sql.trim();
        if (!text || get().executing) return;
        const key = options.key === undefined ? get().resultKey : options.key;
        const apply = (view: Partial<ResultView>) => applyView(key, view);
        const addLogs = (entries: Omit<SqlLogEntry, 'id'>[]) => {
          const { logs } = get();
          let id = logs[0]?.id ?? 0;
          // 문장 순서대로 들어오므로 뒤집어 최근 것이 앞에 오게 한다
          const added = entries.map((entry) => ({ ...entry, id: ++id })).reverse();
          set({ logs: [...added, ...logs].slice(0, MAX_SQL_LOGS) });
        };
        const requid = createUid();
        set({ executing: true, requid });
        apply({ error: null });
        try {
          const results = await deps.executeSql(info.conuid, { sql: text, limit: get().limit, requid, schema: get().schema || undefined, sqlParam: options.sqlParam });
          apply({ results, activeResult: 0 });
          // 조회 결과(컬럼이 있는 결과)만 이력에 둔다
          const grids = results.filter((result) => (result.column?.length ?? 0) > 0);
          if (grids.length > 0) {
            const { selectHistory } = get();
            let id = selectHistory[0]?.id ?? 0;
            const shortSql = text.length > 500 ? `${text.slice(0, 500)}…` : text;
            const added = grids.map((result) => ({ id: ++id, time: result.endtime || Date.now(), sql: shortSql, seq: results.length > 1 ? results.indexOf(result) + 1 : undefined, result })).reverse();
            set({ selectHistory: [...added, ...selectHistory].slice(0, MAX_SELECT_HISTORY) });
          }
          addLogs(results.map((result) => ({ time: result.endtime || Date.now(), ok: result.resultType !== 'fail', message: resultLogMessage(result) })));
        } catch (e) {
          const index = e instanceof ApiError ? Number(e.body?.metadata?.errorLine ?? Number.NaN) : Number.NaN;
          const error = {
            message: unescapeHtml(e instanceof Error ? e.message : String(e)),
            statementIndex: Number.isFinite(index) && index >= 0 ? index : undefined,
          };
          apply({ results: [], error });
          addLogs([{
            time: Date.now(),
            ok: false,
            message: `${error.statementIndex != null ? t('[{0}번째 문장] ', error.statementIndex + 1) : ''}${error.message}`,
            sql: text.length > 500 ? `${text.slice(0, 500)}…` : text,
          }]);
        } finally {
          set({ executing: false, requid: null, runSeq: get().runSeq + 1 });
        }
      },
      cancel: async () => {
        const { requid } = get();
        if (requid) await deps.cancelSql(info.conuid, requid);
      },
    };
  });
}

export const WorkspaceContext = createContext<WorkspaceStore | null>(null);

/** 패널에서 현재 작업 공간 상태 읽기 */
export function useWorkspace<T>(selector: (state: WorkspaceState) => T): T {
  const store = useContext(WorkspaceContext);
  if (!store) throw new Error(t('WorkspaceContext 가 없습니다.'));
  return useStore(store, selector);
}
