import type { FormatSettings } from '../tools/formatSettings';
import { request, toForm } from '@/http/axios';
import { toFormatParams } from '../tools/formatSettings';

/** DB 진입 정보(GET /api/databases/{conuid}/workspace) */
export interface WorkspaceInfo {
  conuid: string;
  vname: string;
  type: string;
  limitSelectRow: number;
  maxExportCount: number;
  /** 실행계획 지원 여부(DB 종류마다 다르다). analyze 는 실제 실행 계획 */
  executionPlan?: { supported: boolean; analyze: boolean };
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
  /** 결과에서 건너뛸 행 수(이어 읽기). 그 다음 행부터 limit 만큼 읽는다 */
  offset?: number;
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
    data: toForm({ sql: params.sql, limit: params.limit, offset: params.offset, schema: params.schema, sqlParam: params.sqlParam, requid$$: params.requid }),
  });
  return (result.list ?? []) as SqlResult[];
}

/** 실행계획의 한 단계 */
export interface PlanNode {
  id?: string;
  operation?: string;
  object?: string;
  cost?: number | null;
  rows?: number | null;
  actualRows?: number | null;
  /** 실제 걸린 시간(ms) */
  actualTime?: number | null;
  detail?: string;
  /** 테이블 전체를 읽는 단계 */
  fullScan?: boolean;
  children?: PlanNode[];
}

/** 문장 하나의 실행계획. DB 마다 주는 형태가 달라 있는 것만 온다(nodes 트리 / columns + rows 표 / text 글) */
export interface PlanResult {
  sql: string;
  dbType?: string;
  analyze?: boolean;
  nodes?: PlanNode[];
  columns?: string[];
  rows?: Record<string, unknown>[];
  text?: string;
}

/** 실행계획(문장별). analyze 면 실제로 실행해서 구한다(조회 문장만). 오류면 ApiError */
export async function explainSql(conuid: string, params: { sql: string; sqlParam?: string; schema?: string; analyze?: boolean }): Promise<PlanResult[]> {
  const result = await request({
    url: `${base(conuid)}/sql/explain`,
    method: 'post',
    data: toForm({ sql: params.sql, sqlParam: params.sqlParam, schema: params.schema, analyze: params.analyze ? 'true' : 'false' }),
  });
  return (result.list ?? []) as PlanResult[];
}

/** 실행 취소 */
export async function cancelSql(conuid: string, requid: string): Promise<void> {
  await request({ url: `${base(conuid)}/sql/cancel`, method: 'post', data: toForm({ requid$$: requid }) });
}

/** SQL 포맷. settings(설정 > SQL 포맷 설정)를 주면 그 모양으로, 없으면 서버 기본 모양으로 포맷한다 */
export async function formatSql(conuid: string, sql: string, settings?: FormatSettings): Promise<string> {
  const result = await request({ url: `${base(conuid)}/sql/format`, method: 'post', data: toForm({ sql, ...(settings ? toFormatParams(settings) : {}) }) });
  return String(result.item ?? sql);
}
