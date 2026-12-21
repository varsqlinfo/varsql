import type { EditorCursor, SqlFileTabItem } from './sqlFileApis';
import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { t } from '@/common/i18n';
import * as fileApi from './sqlFileApis';

/* SQL 파일 탭(기존 varsql.db.ui.js 의 sqlFileTab). DB 작업 공간마다 하나 */

export const SQL_TITLE_MAX = 1000;

/** SQL 파라미터 한 줄(#{이름} 에 넣을 값) */
export interface SqlParamRow {
  id: string;
  key: string;
  value: string;
}

let rowSeq = 0;
export function newParamRow(key = '', value = ''): SqlParamRow {
  rowSeq += 1;
  return { id: `p${rowSeq}`, key, value };
}

/** 저장된 파라미터(JSON 객체 문자열) 읽기. 비어 있으면 빈 줄 하나(기존 화면과 같음) */
export function parseSqlParam(value: string | null | undefined): SqlParamRow[] {
  let rows: SqlParamRow[] = [];
  try {
    const data = value ? JSON.parse(value) as unknown : null;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      rows = Object.entries(data as Record<string, unknown>).map(([key, item]) => newParamRow(key, item == null ? '' : String(item)));
    }
  } catch {
    rows = [];
  }
  return rows.length > 0 ? rows : [newParamRow()];
}

/** 파라미터를 서버 형식(JSON 객체)으로. 이름과 값이 모두 빈 줄은 빼고, 이름이 없으면 순번(기존 화면과 같음) */
export function serializeSqlParam(rows: SqlParamRow[]): string {
  const data: Record<string, string> = {};
  rows.forEach((row, index) => {
    const key = row.key.trim();
    if (key !== '' || row.value.trim() !== '') data[key === '' ? String(index) : key] = row.value;
  });
  return JSON.stringify(data);
}

/** SQL 에 쓰인 파라미터 중 값 줄이 없는 이름 */
export function missingParams(names: string[], rows: SqlParamRow[]): string[] {
  const keys = new Set(rows.map((row) => row.key.trim()));
  return names.filter((name) => !keys.has(name));
}

export interface SqlTab {
  sqlId: string;
  sqlTitle: string;
  /** 편집 중인 내용 */
  content: string;
  /** 마지막으로 저장한 내용(같지 않으면 변경됨) */
  savedContent: string;
  /** 파라미터 줄 */
  params: SqlParamRow[];
  /** 마지막으로 저장한 파라미터(serializeSqlParam) */
  savedParam: string;
  /** 처음 열 때 둘 커서 */
  initialCursor: EditorCursor | null;
}

export function isDirty(tab: Pick<SqlTab, 'content' | 'savedContent'> & Partial<Pick<SqlTab, 'params' | 'savedParam'>>): boolean {
  if (tab.content !== tab.savedContent) return true;
  return !!tab.params && tab.savedParam !== undefined && serializeSqlParam(tab.params) !== tab.savedParam;
}

/** 저장된 커서 문자열(JSON) 읽기 */
export function parseCursor(value: string | null | undefined): EditorCursor | null {
  if (!value) return null;
  try {
    const cursor = JSON.parse(value) as Partial<EditorCursor>;
    const lineNumber = Number(cursor.lineNumber);
    const column = Number(cursor.column);
    return lineNumber > 0 && column > 0 ? { lineNumber, column } : null;
  } catch {
    return null;
  }
}

/** 파일 이름 검사 */
export function validateSqlTitle(title: string): string | undefined {
  if (!title.trim()) return t('파일 이름을 입력하세요.');
  if (title.length > SQL_TITLE_MAX) return t('파일 이름은 {0}자 이하로 입력하세요.', SQL_TITLE_MAX);
  return undefined;
}

/** index 의 탭을 to 위치로 옮긴 순서 */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function toTab(item: Pick<SqlFileTabItem, 'sqlId' | 'sqlTitle' | 'sqlCont' | 'sqlParam' | 'editorCursor'>): SqlTab {
  const content = item.sqlCont ?? '';
  const params = parseSqlParam(item.sqlParam);
  return {
    sqlId: item.sqlId,
    sqlTitle: item.sqlTitle ?? '',
    content,
    savedContent: content,
    params,
    savedParam: serializeSqlParam(params),
    initialCursor: parseCursor(item.editorCursor),
  };
}

export interface SqlTabState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  tabs: SqlTab[];
  activeId: string | null;
  load: () => Promise<void>;
  activate: (sqlId: string) => void;
  setContent: (sqlId: string, content: string) => void;
  setCursor: (sqlId: string, cursor: EditorCursor) => void;
  setParams: (sqlId: string, params: SqlParamRow[]) => void;
  save: (sqlId?: string) => Promise<void>;
  saveAll: () => Promise<void>;
  createFile: (title: string) => Promise<void>;
  openFile: (sqlId: string) => Promise<void>;
  rename: (sqlId: string, title: string) => Promise<void>;
  close: (sqlId: string) => Promise<void>;
  closeOthers: (sqlId: string) => Promise<void>;
  closeAll: () => Promise<void>;
  move: (sqlId: string, toIndex: number) => Promise<void>;
  /** 파일 삭제(탭도 닫는다) */
  deleteFile: (sqlId: string) => Promise<void>;
}

export type SqlTabStore = ReturnType<typeof createSqlTabStore>;

/** 탭이 닫힐 때(편집기 모델 정리 등) */
export type TabClosedListener = (sqlIds: string[]) => void;

export function createSqlTabStore(conuid: string, deps: typeof fileApi = fileApi, onClosed?: TabClosedListener) {
  // 탭 구조(순서 / 열기 / 닫기) 요청은 서버의 탭 연결 정보가 꼬이지 않도록 순서대로 보낸다
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };
  // 커서는 화면을 다시 그릴 필요가 없어 store 상태 밖에 둔다
  const cursors = new Map<string, EditorCursor>();

  return createStore<SqlTabState>((set, get) => {
    const findTab = (sqlId: string) => get().tabs.find((tab) => tab.sqlId === sqlId);
    const lastId = () => get().tabs.at(-1)?.sqlId;

    /** 닫은 탭을 빼고 활성 탭을 정한다(닫은 탭이 활성이면 그 자리의 탭) */
    const removeTabs = (removed: string[]) => {
      const { tabs, activeId } = get();
      const index = tabs.findIndex((tab) => tab.sqlId === activeId);
      const next = tabs.filter((tab) => !removed.includes(tab.sqlId));
      let nextActive = activeId;
      if (!activeId || removed.includes(activeId)) {
        nextActive = next[Math.min(Math.max(index, 0), next.length - 1)]?.sqlId ?? null;
      }
      removed.forEach((id) => cursors.delete(id));
      set({ tabs: next, activeId: nextActive });
      onClosed?.(removed);
      return nextActive;
    };

    const addTab = (tab: SqlTab) => {
      const prev = lastId();
      set((state) => ({ tabs: [...state.tabs, tab], activeId: tab.sqlId }));
      return enqueue(() => deps.addSqlTab(conuid, tab.sqlId, prev));
    };

    return {
      status: 'idle',
      error: null,
      tabs: [],
      activeId: null,

      load: async () => {
        set({ status: 'loading', error: null });
        try {
          const items = await deps.fetchSqlFileTabs(conuid);
          const tabs = items.map(toTab);
          const active = items.find((item) => item.viewYn) ?? items[0];
          set({ status: 'ready', tabs, activeId: active?.sqlId ?? null });
        } catch (e) {
          set({ status: 'error', error: (e as Error).message });
        }
      },

      activate: (sqlId) => {
        if (get().activeId === sqlId || !findTab(sqlId)) return;
        set({ activeId: sqlId });
        // 마지막으로 본 탭 기억(실패해도 화면은 그대로)
        void enqueue(() => deps.viewSqlTab(conuid, sqlId)).catch(() => undefined);
      },

      setContent: (sqlId, content) => {
        set((state) => ({ tabs: state.tabs.map((tab) => (tab.sqlId === sqlId ? { ...tab, content } : tab)) }));
      },

      setCursor: (sqlId, cursor) => {
        cursors.set(sqlId, cursor);
      },

      setParams: (sqlId, params) => {
        set((state) => ({ tabs: state.tabs.map((tab) => (tab.sqlId === sqlId ? { ...tab, params } : tab)) }));
      },

      save: async (sqlId = get().activeId ?? undefined) => {
        const tab = sqlId ? findTab(sqlId) : undefined;
        if (!tab) return;
        const content = tab.content;
        const sqlParam = serializeSqlParam(tab.params);
        await deps.saveSqlContent(conuid, tab.sqlId, content, cursors.get(tab.sqlId), sqlParam);
        set((state) => ({ tabs: state.tabs.map((item) => (item.sqlId === tab.sqlId ? { ...item, savedContent: content, savedParam: sqlParam } : item)) }));
      },

      saveAll: async () => {
        const dirty = get().tabs.filter(isDirty);
        if (dirty.length === 0) return;
        const saved = new Map(dirty.map((tab) => [tab.sqlId, { content: tab.content, sqlParam: serializeSqlParam(tab.params) }]));
        await deps.saveAllSqlContent(conuid, dirty.map((tab) => ({ sqlId: tab.sqlId, sqlCont: tab.content, sqlParam: saved.get(tab.sqlId)?.sqlParam ?? '{}', cursor: cursors.get(tab.sqlId) })));
        set((state) => ({
          tabs: state.tabs.map((tab) => {
            const item = saved.get(tab.sqlId);
            return item ? { ...tab, savedContent: item.content, savedParam: item.sqlParam } : tab;
          }),
        }));
      },

      createFile: async (title) => {
        const sqlTitle = title.trim();
        const sqlId = await enqueue(() => deps.createSqlFile(conuid, sqlTitle, lastId()));
        const params = [newParamRow()];
        await addTab({ sqlId, sqlTitle, content: '', savedContent: '', params, savedParam: serializeSqlParam(params), initialCursor: null });
      },

      openFile: async (sqlId) => {
        if (findTab(sqlId)) {
          get().activate(sqlId);
          return;
        }
        const detail = await deps.fetchSqlFileDetail(conuid, sqlId);
        if (!detail) throw new Error(t('SQL 파일을 찾을 수 없습니다.'));
        if (findTab(sqlId)) return;
        await addTab(toTab(detail));
      },

      rename: async (sqlId, title) => {
        const sqlTitle = title.trim();
        await deps.renameSqlFile(conuid, sqlId, sqlTitle);
        set((state) => ({ tabs: state.tabs.map((tab) => (tab.sqlId === sqlId ? { ...tab, sqlTitle } : tab)) }));
      },

      close: async (sqlId) => {
        if (!findTab(sqlId)) return;
        removeTabs([sqlId]);
        await enqueue(() => deps.closeSqlTab(conuid, sqlId, 'delTab', get().tabs.length));
      },

      closeOthers: async (sqlId) => {
        const others = get().tabs.filter((tab) => tab.sqlId !== sqlId).map((tab) => tab.sqlId);
        if (others.length === 0) return;
        removeTabs(others);
        set({ activeId: sqlId });
        // len 을 보내지 않으면 서버가 남길 탭까지 모두 지운다
        await enqueue(() => deps.closeSqlTab(conuid, sqlId, 'delTab-other', 1));
      },

      closeAll: async () => {
        const all = get().tabs.map((tab) => tab.sqlId);
        if (all.length === 0) return;
        removeTabs(all);
        await enqueue(() => deps.closeSqlTab(conuid, all[0], 'delTab-all', 0));
      },

      move: async (sqlId, toIndex) => {
        const { tabs } = get();
        const from = tabs.findIndex((tab) => tab.sqlId === sqlId);
        const to = Math.max(0, Math.min(toIndex, tabs.length - 1));
        if (from < 0 || from === to) return;
        const next = moveItem(tabs, from, to);
        set({ tabs: next });
        const prevSqlId = to > 0 ? next[to - 1].sqlId : undefined;
        // 맨 앞으로 옮기면 원래 첫 탭(지금 두 번째)이 옮긴 탭 뒤에 온다
        const firstSqlId = to === 0 ? next[1]?.sqlId : undefined;
        await enqueue(() => deps.moveSqlTab(conuid, sqlId, prevSqlId, firstSqlId));
      },

      deleteFile: async (sqlId) => {
        const opened = !!findTab(sqlId);
        const remain = get().tabs.length - (opened ? 1 : 0);
        await enqueue(() => deps.deleteSqlFile(conuid, sqlId, remain));
        if (opened) removeTabs([sqlId]);
      },
    };
  });
}

export const SqlTabContext = createContext<SqlTabStore | null>(null);

export function useSqlTabs<T>(selector: (state: SqlTabState) => T): T {
  const store = useContext(SqlTabContext);
  if (!store) throw new Error(t('SqlTabContext 가 없습니다.'));
  return useStore(store, selector);
}

export function useSqlTabStore(): SqlTabStore {
  const store = useContext(SqlTabContext);
  if (!store) throw new Error(t('SqlTabContext 가 없습니다.'));
  return store;
}
