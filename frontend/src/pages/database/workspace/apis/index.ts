import { request, toForm } from '@/http/axios';

/** DB 진입 정보(GET /api/databases/{conuid}/workspace) */
export interface WorkspaceInfo {
  conuid: string;
  vname: string;
  type: string;
  limitSelectRow: number;
  maxExportCount: number;
  screenConfigInfo?: Record<string, unknown> | null;
  screenSetting?: Record<string, unknown> | null;
}

/** 객체 유형(서비스 메뉴). contentid 가 objectType 이다 */
export interface ServiceMenuItem {
  name: string;
  contentid: string;
}

export interface DbObjectItem {
  name: string;
  schema?: string | null;
  remarks?: string | null;
  [key: string]: unknown;
}

export interface ColumnInfo {
  no: number;
  name: string;
  typeName?: string;
  typeAndLength?: string;
  nullable?: string;
  constraints?: string;
  defaultVal?: string;
  comment?: string;
}

/** 결과 컬럼(GridColumnInfo) */
export interface ResultColumn {
  no: number;
  label: string;
  key: string;
  width?: number;
  align?: string;
  number?: boolean;
  lob?: boolean;
  /** DB 타입 이름(VARCHAR 등) */
  dbType?: string;
  /** 자바 타입 분류(STRING, NUMBER 등) */
  type?: string;
}

/** SQL 실행 결과(문장 하나, SqlSourceResultVO) */
export interface SqlResult {
  viewType?: string;
  resultType?: string;
  delay?: number;
  resultCnt?: number;
  resultMessage?: string;
  /** 끝난 시각(epoch ms) */
  endtime?: number;
  column?: ResultColumn[];
  data?: Record<string, unknown>[];
}

const base = (conuid: string) => `/databases/${encodeURIComponent(conuid)}`;

export async function fetchWorkspace(conuid: string): Promise<WorkspaceInfo> {
  const result = await request({ url: `${base(conuid)}/workspace`, method: 'get' });
  return result.item as WorkspaceInfo;
}

export async function fetchServiceMenu(conuid: string): Promise<ServiceMenuItem[]> {
  const result = await request({ url: `${base(conuid)}/service-menu`, method: 'get' });
  return (result.list ?? []) as ServiceMenuItem[];
}

/** schema: 보고 있는 스키마(없으면 서버가 접속 기본 스키마) */
export async function fetchObjects(conuid: string, objectType: string, refresh = false, schema?: string): Promise<DbObjectItem[]> {
  const result = await request({ url: `${base(conuid)}/objects`, method: 'get', params: { objectType, refresh: refresh || undefined, schema: schema || undefined } });
  return (result.list ?? []) as DbObjectItem[];
}

export async function fetchObjectColumns(conuid: string, objectType: string, objectName: string, schema?: string): Promise<ColumnInfo[]> {
  const result = await request({ url: `${base(conuid)}/objects/metadata`, method: 'get', params: { objectType, objectName, schema: schema || undefined } });
  const first = (result.list ?? [])[0] as { colList?: ColumnInfo[] } | undefined;
  return first?.colList ?? [];
}

export interface ExecuteParams {
  sql: string;
  limit: number;
  requid: string;
  schema?: string;
  /** SQL 파라미터(JSON 문자열) */
  sqlParam?: string;
}

/** SQL 실행(여러 문장이면 문장별 결과). 오류면 ApiError(body.metadata.errorLine) */
export async function executeSql(conuid: string, params: ExecuteParams): Promise<SqlResult[]> {
  const result = await request({
    url: `${base(conuid)}/sql/execute`,
    method: 'post',
    data: toForm({ sql: params.sql, limit: params.limit, schema: params.schema, sqlParam: params.sqlParam, requid$$: params.requid }),
  });
  return (result.list ?? []) as SqlResult[];
}

/** 실행 취소 */
export async function cancelSql(conuid: string, requid: string): Promise<void> {
  await request({ url: `${base(conuid)}/sql/cancel`, method: 'post', data: toForm({ requid$$: requid }) });
}

/** SQL 포맷 */
export async function formatSql(conuid: string, sql: string): Promise<string> {
  const result = await request({ url: `${base(conuid)}/sql/format`, method: 'post', data: toForm({ sql }) });
  return String(result.item ?? sql);
}
