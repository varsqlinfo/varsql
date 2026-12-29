import type { FormatSettings } from '../tools/formatSettings';
import type { ApiSuccess } from '@/http/api-result';
import { ApiError } from '@/http/api-result';
import { request, sendOnLeave, toForm } from '@/http/axios';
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

/** 결과를 물어보다 통신이 끊겼을 때 다시 물어보는 횟수와 간격(ms) */
export const RESULT_RETRY = { count: 3, delay: 1000 };

/** 서버가 아직 실행 중이라고 답했는지(body.item.jobStatus) */
function isRunning(result: ApiSuccess): boolean {
  return !result.list && (result.item as { jobStatus?: string } | null)?.jobStatus === 'running';
}

/**
 * SQL 실행(여러 문장이면 문장별 결과). 오류면 ApiError(body.metadata.errorLine)
 *
 * 실행과 결과 받기를 나눈다(async). 금방 끝나는 SQL 은 실행 요청이 결과를 바로 돌려주고,
 * 오래 걸리면 "실행 중" 을 받아 끝날 때까지 결과를 물어본다. 서버는 물어보는 요청이 끊기면(새로 고침, 브라우저 종료, 연결 끊김) 그 실행을 취소한다.
 */
export async function executeSql(conuid: string, params: ExecuteParams): Promise<SqlResult[]> {
  let result = await request({
    url: `${base(conuid)}/sql/execute`,
    method: 'post',
    data: toForm({ sql: params.sql, limit: params.limit, offset: params.offset, schema: params.schema, sqlParam: params.sqlParam, requid$$: params.requid, async: 'true' }),
  });
  let failures = 0;
  while (isRunning(result)) {
    try {
      // 서버가 끝날 때까지 잠깐 기다렸다가 답하므로 바로 다시 물어본다
      result = await request({ url: `${base(conuid)}/sql/execute/result`, method: 'post', data: toForm({ requid$$: params.requid }) });
      failures = 0;
    } catch (e) {
      // 서버가 답한 오류(SQL 오류, 취소 등)는 그대로 알리고, 통신이 안 된 경우만 다시 물어본다
      const network = e instanceof ApiError && e.httpStatus === undefined;
      if (!network || ++failures > RESULT_RETRY.count) throw e;
      await new Promise((resolve) => window.setTimeout(resolve, RESULT_RETRY.delay));
    }
  }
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

/** 화면을 떠날 때(새로 고침, 탭 닫기)의 실행 취소. 응답을 기다리지 않는다 */
export function cancelSqlOnLeave(conuid: string, requid: string): void {
  sendOnLeave({ url: `${base(conuid)}/sql/cancel`, data: toForm({ requid$$: requid }) });
}

/** SQL 포맷. settings(설정 > SQL 포맷 설정)를 주면 그 모양으로, 없으면 서버 기본 모양으로 포맷한다 */
export async function formatSql(conuid: string, sql: string, settings?: FormatSettings): Promise<string> {
  const result = await request({ url: `${base(conuid)}/sql/format`, method: 'post', data: toForm({ sql, ...(settings ? toFormatParams(settings) : {}) }) });
  return String(result.item ?? sql);
}
