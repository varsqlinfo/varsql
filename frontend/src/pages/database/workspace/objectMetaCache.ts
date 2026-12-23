import type { ColumnInfo, DbObjectItem } from './apis';
import { useSyncExternalStore } from 'react';
import { fetchObjectColumns, fetchObjects } from './apis';
import { fetchObjectDdl } from './apis/tools';

/**
 * 객체 메타 정보(객체 목록, 컬럼, DDL) 캐시 — SQL 작업 화면이 함께 쓴다.
 * 객체 목록을 처음 읽으면 테이블 / 뷰는 컬럼 정보까지 함께 온다. 그것을 여기 두고
 * 객체 패널 · 메타 정보 패널 · 편집기 자동완성 · 테이블 컬럼 찾기 · SQL 만들기가 모두 이것을 쓴다(다시 조회하지 않는다).
 * 목록에 컬럼이 없는 객체만 필요할 때 하나씩 읽는다.
 * 새로 고침(객체 목록 / 메타 정보 패널)하면 버리고 다시 읽는다. 화면을 다시 열면 비어 있다.
 */
interface MetaTarget {
  objectType: string;
  name: string;
  schema?: string;
}

const listCache = new Map<string, Promise<DbObjectItem[]>>();
const columnCache = new Map<string, Promise<ColumnInfo[]>>();
const ddlCache = new Map<string, Promise<string>>();
/** 하나만 새로 고친 객체. 목록에 있는 컬럼 정보 대신 새로 읽는다 */
const staleColumns = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

/** 접속 → 스키마 → 유형. 접속 단위로 지울 수 있게 conuid 를 앞에 둔다 */
function listKeyOf(conuid: string, objectType: string, schema?: string): string {
  return [conuid, schema ?? '', objectType].join('\n');
}

/** 접속 → 스키마 → 유형 → 이름 */
function keyOf(conuid: string, objectType: string, name: string, schema?: string): string {
  return [conuid, schema ?? '', objectType, name].join('\n');
}

function cached<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let loading = cache.get(key);
  if (!loading) {
    loading = load();
    cache.set(key, loading);
    // 실패한 요청은 다음에 다시 읽는다
    loading.catch(() => {
      if (cache.get(key) === loading) cache.delete(key);
    });
  }
  return loading;
}

/**
 * 객체 목록(테이블 / 뷰는 컬럼 포함). 읽어 둔 것이 있으면 서버에 묻지 않는다.
 * refresh 면 서버의 캐시도 버리고 DB 에서 다시 읽는다.
 */
export async function loadObjectList(conuid: string, objectType: string, schema?: string, refresh = false): Promise<DbObjectItem[]> {
  const key = listKeyOf(conuid, objectType, schema);
  if (refresh) listCache.delete(key);
  return cached(listCache, key, async () => fetchObjects(conuid, objectType, refresh, schema));
}

/** 읽어 둔(읽는 중인) 목록에서 그 객체의 컬럼 정보. 없으면 null */
async function columnsFromList(conuid: string, objectType: string, name: string, schema?: string): Promise<ColumnInfo[] | null> {
  const loading = listCache.get(listKeyOf(conuid, objectType, schema));
  if (!loading) return null;
  const item = (await loading.catch(() => [] as DbObjectItem[])).find((object) => object.name === name);
  return Array.isArray(item?.colList) && item.colList.length > 0 ? (item.colList as ColumnInfo[]) : null;
}

/** 새로 읽은 컬럼 정보를 읽어 둔 목록에도 넣는다(자동완성 등 목록을 쓰는 곳이 같은 값을 보게) */
function putColumnsInList(conuid: string, objectType: string, name: string, schema: string | undefined, columns: ColumnInfo[]) {
  const listKey = listKeyOf(conuid, objectType, schema);
  const loading = listCache.get(listKey);
  if (!loading) return;
  const next = loading.then((list) => list.map((item) => (item.name === name ? { ...item, colList: columns } : item)));
  next.catch(() => undefined);
  listCache.set(listKey, next);
}

/** 컬럼 정보. 객체 목록에 함께 온 것이나 읽어 둔 것이 있으면 서버에 묻지 않는다 */
export async function loadObjectColumns(conuid: string, objectType: string, name: string, schema?: string): Promise<ColumnInfo[]> {
  const key = keyOf(conuid, objectType, name, schema);
  const loaded = columnCache.get(key);
  if (loaded) return loaded;
  if (!staleColumns.has(key)) {
    const fromList = await columnsFromList(conuid, objectType, name, schema);
    if (fromList) return fromList;
  }
  return cached(columnCache, key, async () => {
    const columns = await fetchObjectColumns(conuid, objectType, name, schema);
    if (staleColumns.delete(key)) putColumnsInList(conuid, objectType, name, schema, columns);
    return columns;
  });
}

/** 생성 스크립트(DDL). 읽어 둔 것이 있으면 서버에 묻지 않는다 */
export async function loadObjectDdl(conuid: string, objectType: string, name: string, schema?: string): Promise<string> {
  return cached(ddlCache, keyOf(conuid, objectType, name, schema), async () => fetchObjectDdl(conuid, objectType, name, schema));
}

/**
 * 읽어 둔 메타 정보를 버린다(새로 고침). target 이 있으면 그 객체의 컬럼 / DDL 만, 없으면 그 접속의 것 전부(객체 목록 포함).
 * 보고 있는 화면이 다시 읽도록 알린다(useObjectMetaVersion).
 */
export function invalidateObjectMeta(conuid: string, target?: MetaTarget): void {
  if (target) {
    const key = keyOf(conuid, target.objectType, target.name, target.schema);
    columnCache.delete(key);
    ddlCache.delete(key);
    staleColumns.add(key);
  } else {
    const prefix = `${conuid}\n`;
    [listCache, columnCache, ddlCache].forEach((cache) => {
      [...cache.keys()].filter((key) => key.startsWith(prefix)).forEach((key) => cache.delete(key));
    });
    [...staleColumns].filter((key) => key.startsWith(prefix)).forEach((key) => staleColumns.delete(key));
  }
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 새로 고침할 때마다 바뀌는 값. effect 의 의존 값으로 넣어 다시 읽게 한다 */
export function useObjectMetaVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}
