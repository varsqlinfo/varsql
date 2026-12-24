import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request, toForm } from '@/http/axios';
import { listRequest, pageParams, pageRequest } from '@/http/paged';

/* 매니저 API(/api/manager/**, docs/09). 요청 값은 form 파라미터 */

/** 매핑 화면처럼 한 번에 모두 보여 줄 때의 건수(기존 rows 10000) */
export const ALL_ROWS = 10000;

export function allQuery(searchValue = ''): PageQuery {
  return { page: 1, pageSize: ALL_ROWS, searchValue };
}

/* ---------------- 공통 ---------------- */

/** 등록자 정보(RegInfoEntity) */
export interface RegInfo {
  uid?: string;
  uname?: string;
  viewName?: string;
}

export interface ManagedDatabase {
  vconnid: string;
  vname: string;
  /** 기본 스키마(DB 비교의 스키마 기본값) */
  vdbschema?: string | null;
}

/** 매니저가 맡은 DB(관리자는 모두) */
export async function fetchManagedDatabases(query: PageQuery = allQuery()): Promise<PageResult<ManagedDatabase>> {
  return pageRequest<ManagedDatabase>('/manager/common/databases', pageParams(query));
}

/** 백업 / Task 화면의 DB 선택 목록 */
export async function fetchDatabaseOptions(): Promise<ManagedDatabase[]> {
  return listRequest<ManagedDatabase>('/manager/common/database-options');
}

export interface ObjectInfo {
  name: string;
  remarks?: string | null;
  [key: string]: unknown;
}

/** DB 객체 목록(테이블 등) */
export async function fetchObjects(vconnid: string, objectType: string, schema: string): Promise<ObjectInfo[]> {
  return listRequest<ObjectInfo>('/manager/common/objects', { vconnid, objectType, schema });
}

/** DB 객체 메타(컬럼 등, DB 비교) */
export async function fetchObjectMetadata(vconnid: string, objectType: string, schema: string): Promise<Record<string, unknown>[]> {
  return listRequest<Record<string, unknown>>('/manager/common/objects/metadata', { vconnid, objectType, schema });
}

/* ---------------- 사용자 ---------------- */

export interface ManagedUser {
  viewid: string;
  uid: string;
  uname: string;
  uemail: string | null;
  orgNm: string | null;
  deptNm: string | null;
  userRole: string;
  description: string | null;
  acceptYn: boolean;
  blockYn: boolean;
  regDt: string | null;
}

export async function fetchUsers(query: PageQuery): Promise<PageResult<ManagedUser>> {
  return pageRequest<ManagedUser>('/manager/users', pageParams(query));
}

/** 매핑 화면의 사용자 목록(승인된 사용자) */
export async function fetchCommonUsers(query: PageQuery): Promise<PageResult<ManagedUser>> {
  return pageRequest<ManagedUser>('/manager/common/users', pageParams(query));
}

export interface UserDbConnection {
  vconnid: string;
  vname: string;
  /** 이 DB 에서 차단됐는지 */
  blockYn: 'Y' | 'N' | string;
  /** 이 DB 의 매니저면 차단할 수 없다 */
  manager: boolean;
}

export interface UserGroup {
  groupId: string;
  groupName: string;
  groupDesc: string | null;
}

export interface UserDetail {
  user: ManagedUser;
  databases: UserDbConnection[];
  groups: UserGroup[];
}

export async function fetchUserDetail(viewid: string): Promise<UserDetail> {
  const result = await request({ url: `/manager/users/${encodeURIComponent(viewid)}`, method: 'get' });
  const metadata = (result.metadata ?? {}) as { dbConnList?: UserDbConnection[]; dbGroup?: UserGroup[] };
  return { user: result.item as ManagedUser, databases: metadata.dbConnList ?? [], groups: metadata.dbGroup ?? [] };
}

/** 가입 승인(Y) / 거절(N). 여러 명 */
export async function acceptUsers(viewids: string[], acceptyn: 'Y' | 'N'): Promise<void> {
  await request({ url: '/manager/users/accept', method: 'put', data: toForm({ acceptyn, selectItem: viewids.join(',') }) });
}

/** 사용자 차단(Y) / 해제(N). 자기보다 권한이 낮은 사용자만 바뀐다 */
export async function blockUser(viewid: string, blockYn: 'Y' | 'N'): Promise<void> {
  await request({ url: `/manager/users/${encodeURIComponent(viewid)}/block`, method: 'put', data: toForm({ blockYn }) });
}

/** 비밀번호 초기화(비밀번호 재설정 방식이 MANAGER 일 때). 새 임시 비밀번호 */
export async function resetUserPassword(viewid: string): Promise<string> {
  return (await request({ loading: true, url: `/manager/users/${encodeURIComponent(viewid)}/password-reset`, method: 'post' })).item as string;
}

/** DB 사용 차단(block) / 해제(cancel) */
export async function blockUserDatabase(viewid: string, vconnid: string, mode: 'block' | 'cancel'): Promise<void> {
  await request({ url: `/manager/users/${encodeURIComponent(viewid)}/db-block`, method: 'put', data: toForm({ vconnid, mode }) });
}

/** 사용자를 DB 그룹에서 빼기 */
export async function removeUserGroup(viewid: string, groupId: string): Promise<void> {
  await request({ url: `/manager/users/${encodeURIComponent(viewid)}/db-groups/${encodeURIComponent(groupId)}`, method: 'delete' });
}

/* ---------------- DB 그룹 ---------------- */

export interface DbGroup {
  groupId: string;
  groupName: string;
  groupDesc: string | null;
  regDt: string | null;
}

export async function fetchDbGroups(query: PageQuery): Promise<PageResult<DbGroup>> {
  return pageRequest<DbGroup>('/manager/db-groups', pageParams(query));
}

export async function saveDbGroup(form: { groupId?: string; groupName: string; groupDesc: string }): Promise<void> {
  if (form.groupId) {
    await request({ loading: true, url: `/manager/db-groups/${encodeURIComponent(form.groupId)}`, method: 'put', data: toForm({ ...form }) });
  } else {
    await request({ url: '/manager/db-groups', method: 'post', data: toForm({ groupName: form.groupName, groupDesc: form.groupDesc }) });
  }
}

export async function deleteDbGroup(groupId: string): Promise<void> {
  await request({ loading: true, url: `/manager/db-groups/${encodeURIComponent(groupId)}`, method: 'delete' });
}

export async function fetchGroupDatabases(groupId: string): Promise<ManagedDatabase[]> {
  return (await pageRequest<ManagedDatabase>(`/manager/db-groups/${encodeURIComponent(groupId)}/databases`, pageParams(allQuery()))).list;
}

/** 그룹 DB 추가(add) / 빼기(del). 바뀐 목록 */
export async function updateGroupDatabases(groupId: string, vconnids: string[], mode: 'add' | 'del'): Promise<ManagedDatabase[]> {
  await request({ url: `/manager/db-groups/${encodeURIComponent(groupId)}/databases`, method: 'put', data: toForm({ selectItem: vconnids.join(','), mode }) });
  return fetchGroupDatabases(groupId);
}

export async function fetchGroupUsers(groupId: string): Promise<ManagedUser[]> {
  return (await pageRequest<ManagedUser>(`/manager/db-groups/${encodeURIComponent(groupId)}/users`, pageParams(allQuery()))).list;
}

export async function updateGroupUsers(groupId: string, viewids: string[], mode: 'add' | 'del'): Promise<ManagedUser[]> {
  await request({ url: `/manager/db-groups/${encodeURIComponent(groupId)}/users`, method: 'put', data: toForm({ selectItem: viewids.join(','), mode }) });
  return fetchGroupUsers(groupId);
}

/* ---------------- 용어집 ---------------- */

export interface GlossaryWord {
  wordIdx?: number;
  word: string;
  wordEn: string;
  wordAbbr: string;
  wordDesc: string;
  wordType?: string;
  wordLength?: string;
  regDt?: string | null;
}

export async function fetchGlossary(query: PageQuery): Promise<PageResult<GlossaryWord>> {
  return pageRequest<GlossaryWord>('/manager/glossary', pageParams(query));
}

export async function saveGlossary(word: GlossaryWord): Promise<void> {
  const { regDt: _regDt, ...form } = word;
  if (word.wordIdx) {
    await request({ loading: true, url: `/manager/glossary/${word.wordIdx}`, method: 'put', data: toForm({ ...form }) });
  } else {
    await request({ url: '/manager/glossary', method: 'post', data: toForm({ ...form, wordIdx: undefined }) });
  }
}

export async function deleteGlossary(wordIdx: number): Promise<void> {
  await request({ loading: true, url: `/manager/glossary/${wordIdx}`, method: 'delete' });
}

/* ---------------- Q&A ---------------- */

export type AnswerFilter = 'ALL' | 'Y' | 'N';

export interface QnaItem {
  qnaid: string;
  title: string;
  question: string;
  answer: string | null;
  regDt: string | null;
  answerDt: string | null;
  /** 'Y' 답변 있음 */
  answerYn?: string;
  /** 등록자(목록 응답의 regInfo) */
  regInfo?: RegInfo | null;
}

export async function fetchQnaList(query: PageQuery, answer: AnswerFilter): Promise<PageResult<QnaItem>> {
  return pageRequest<QnaItem>('/manager/qna', pageParams(query, { search_category: answer }));
}

export async function answerQna(item: Pick<QnaItem, 'qnaid' | 'title' | 'question'>, answer: string): Promise<void> {
  await request({ loading: true, url: `/manager/qna/${encodeURIComponent(item.qnaid)}/answer`, method: 'put', data: toForm({ qnaid: item.qnaid, title: item.title, question: item.question, answer }) });
}

/* ---------------- SQL 통계 / 로그 ---------------- */

export interface StatsPeriod {
  startDate: string;
  currentDate: string;
}

/** 통계 기본 기간(최근 1주) */
export async function fetchStatsPeriod(): Promise<StatsPeriod> {
  return (await request({ url: '/manager/stats/default-period', method: 'get' })).item as StatsPeriod;
}

/** 기간 / 일별 / 순위 통계 행(SqlStatisticsReponseDTO) */
export interface SqlStat {
  startTime?: string | null;
  sMm?: number | null;
  sDd?: number | null;
  xCol?: string | null;
  yCol?: number | null;
}

/** s_date, e_date 는 'yyyy-MM-dd HH:mm:ss' */
function statParams(vconnid: string, from: string, to: string, extra: Record<string, unknown> = {}) {
  return { vconnid, s_date: `${from} 00:00:00`, e_date: `${to} 23:59:59`, ...extra };
}

/** 날짜별 실행 수 */
export async function fetchDateStats(vconnid: string, from: string, to: string): Promise<SqlStat[]> {
  return listRequest<SqlStat>('/manager/stats/date', statParams(vconnid, from, to));
}

/** 하루의 명령 유형(SELECT 등)별 실행 수 */
export async function fetchDayStats(vconnid: string, day: string): Promise<SqlStat[]> {
  return listRequest<SqlStat>('/manager/stats/day', statParams(vconnid, day, day));
}

/** 하루의 사용자별 실행 순위(commandType 이 비면 전체) */
export async function fetchUserRank(vconnid: string, day: string, commandType = ''): Promise<SqlStat[]> {
  return listRequest<SqlStat>('/manager/stats/user-rank', statParams(vconnid, day, day, { command_type: commandType }));
}

export interface SqlLog {
  historyId: string;
  vconnid: string;
  viewid: string;
  startTime: string | null;
  endTime: string | null;
  delayTime: number;
  logSql: string | null;
  errorLog: string | null;
  usrIp: string | null;
  regInfo?: RegInfo | null;
}

export async function fetchSqlLogs(vconnid: string, query: PageQuery): Promise<PageResult<SqlLog>> {
  return pageRequest<SqlLog>('/manager/stats/logs', pageParams(query, { vconnid }));
}

export interface ExecutingRequest {
  reqUid: string;
  threadId: string | number | null;
  ip: string | null;
  startTime: string | number | null;
  executeStatements?: { sql?: string | null }[] | null;
  [key: string]: unknown;
}

/** 지금 실행 중인 sql */
export async function fetchExecuting(): Promise<ExecutingRequest[]> {
  return listRequest<ExecutingRequest>('/manager/stats/executing');
}

/** 실행 취소(reqUid 'all' 은 모두) */
export async function cancelExecuting(reqUid: string): Promise<void> {
  await request({ url: '/manager/stats/executing/cancel', method: 'post', data: toForm({ requid$$: reqUid }) });
}

/* ---------------- Task ---------------- */

export interface TaskBase {
  taskId?: string;
  taskName: string;
  taskType?: string;
  /** 목록 응답은 boolean 또는 Y/N */
  useYn: 'Y' | 'N' | boolean;
  description: string | null;
  regDt?: string | null;
}

export interface SqlTask extends TaskBase {
  vconnid: string;
  vname?: string | null;
  /** DB 연결의 사용 상태(Task 의 사용 여부 useYn 과 다르다) */
  dbUseYn?: 'Y' | 'N' | null;
  sql: string;
  /** JSON 문자열(기존 화면과 같이 [{key, value}]. 백엔드 SQLUtils.stringParamListToMap) */
  parameter: string | null;
}

export interface MigTask extends TaskBase {
  transferType?: string | null;
  commitCount?: number | null;
  sourceVconnid: string;
  sourceVname?: string | null;
  /** JSON 문자열 */
  sourceConfig: string | null;
  targetVconnid: string;
  targetVname?: string | null;
  /** JSON 문자열 */
  targetConfig: string | null;
  /** 원본 / 대상 DB 연결의 사용 상태 */
  sourceUseYn?: 'Y' | 'N' | null;
  targetUseYn?: 'Y' | 'N' | null;
}

export interface ExecutionHistory {
  histSeq: number;
  runType?: string | null;
  startTime: string | null;
  endTime: string | null;
  runTime: number;
  resultCount: number;
  failCount: number;
  message: string | null;
  status: string | null;
  customInfo?: string | null;
}

export type TaskKind = 'sql' | 'data-migration';

export async function fetchTasks<T extends TaskBase>(kind: TaskKind, query: PageQuery): Promise<PageResult<T>> {
  return pageRequest<T>(`/manager/tasks/${kind}`, pageParams(query));
}

/** 저장(taskId 가 있으면 수정) */
export async function saveTask(kind: TaskKind, task: SqlTask | MigTask): Promise<void> {
  const data: Record<string, unknown> = {};
  Object.entries(task).forEach(([key, value]) => {
    if (value !== undefined && value !== null && typeof value !== 'object') data[key] = value;
  });
  await request({ loading: true, url: `/manager/tasks/${kind}`, method: 'post', data: toForm(data) });
}

export async function deleteTask(kind: TaskKind, taskId: string): Promise<void> {
  await request({ loading: true, url: `/manager/tasks/${kind}/${taskId}`, method: 'delete' });
}

export async function copyTask(kind: TaskKind, taskId: string): Promise<void> {
  await request({ loading: true, url: `/manager/tasks/${kind}/${taskId}/copy`, method: 'post' });
}

/** 실행(결과는 실행 이력으로 본다) */
export async function executeTask(kind: TaskKind, taskId: string): Promise<unknown> {
  const result = await request({ loading: true, url: `/manager/tasks/${kind}/${taskId}/execute`, method: 'post', data: toForm({ requid$$: taskId, progressUid: taskId, taskId }) });
  return result.item;
}

export async function fetchTaskHistory(kind: TaskKind, taskId: string, query: PageQuery): Promise<PageResult<ExecutionHistory>> {
  return pageRequest<ExecutionHistory>(`/manager/tasks/${kind}/${taskId}/history`, pageParams(query));
}

export interface MigOptions {
  transferTypes: CodeName[];
  sourceTypes: CodeName[];
  sourceReadTypes: CodeName[];
  targetTypes: CodeName[];
}

export interface CodeName {
  code: string;
  name: string;
}

export async function fetchMigOptions(): Promise<MigOptions> {
  return (await request({ url: '/manager/tasks/data-migration/options', method: 'get' })).item as MigOptions;
}

/* ---------------- 스케줄(백업 / Task Job) ---------------- */

export type JobKind = 'data-backups' | 'ddl-backups' | 'task-jobs' | 'system-jobs';

export interface Job {
  jobUid?: string;
  jobName: string;
  jobGroup?: string | null;
  vconnid: string;
  vname?: string | null;
  /** JSON 문자열 */
  jobData: string | null;
  jobDescription: string | null;
  cronExpression: string;
  regDt?: string | null;
  deleteVconnid?: boolean;
}

export interface JobTrigger {
  triggerName: string;
  /** 주기 트리거는 스케줄 그룹, 지금 실행은 simpleRun-… */
  triggerGroup?: string | null;
  triggerState: string | null;
  nextFireTime: number;
  prevFireTime: number;
  startTime: number;
}

export interface JobDetail extends Partial<Job> {
  triggerList: JobTrigger[];
}

export type JobControl = 'RUN' | 'PAUSE' | 'RESUME';

export async function fetchJobs(kind: JobKind, query: PageQuery): Promise<PageResult<Job>> {
  return pageRequest<Job>(`/manager/${kind}`, pageParams(query));
}

/** 저장(jobUid 가 있으면 수정) */
export async function saveJob(kind: JobKind, job: Job): Promise<void> {
  const data: Record<string, unknown> = {
    jobName: job.jobName,
    vconnid: job.vconnid,
    cronExpression: job.cronExpression,
    jobDescription: job.jobDescription ?? '',
    jobData: job.jobData ?? '',
  };
  if (job.jobUid) data.jobUid = job.jobUid;
  if (job.jobGroup) data.jobGroup = job.jobGroup;
  await request({ loading: true, url: `/manager/${kind}`, method: 'post', data: toForm(data) });
}

export async function fetchJobDetail(jobUid: string): Promise<JobDetail> {
  return (await request({ url: `/manager/jobs/${jobUid}`, method: 'get' })).item as JobDetail;
}

export async function deleteJob(jobUid: string): Promise<void> {
  await request({ loading: true, url: `/manager/jobs/${jobUid}`, method: 'delete' });
}

export async function controlJob(jobUid: string, mode: JobControl): Promise<void> {
  await request({ loading: true, url: `/manager/jobs/${jobUid}/control`, method: 'post', data: toForm({ mode }) });
}

export async function fetchJobHistory(jobUid: string, query: PageQuery): Promise<PageResult<ExecutionHistory>> {
  return pageRequest<ExecutionHistory>(`/manager/jobs/${jobUid}/history`, pageParams(query));
}

/** 데이터 백업: 스키마 목록 */
export async function fetchBackupSchemas(vconnid: string): Promise<string[]> {
  return listRequest<string>('/manager/data-backups/schemas', { vconnid });
}

/** 데이터 백업: 테이블 목록 */
export async function fetchBackupTables(vconnid: string, schema: string): Promise<ObjectInfo[]> {
  return listRequest<ObjectInfo>('/manager/data-backups/objects', { vconnid, schema });
}

export interface ObjectTypeInfo {
  name: string;
  contentid: string;
}

/** DDL 백업 / DB 비교: 객체 유형 목록 */
export async function fetchObjectTypes(kind: 'ddl-backups' | 'diff', vconnid: string): Promise<{ list: ObjectTypeInfo[]; schemas: string[] }> {
  const url = kind === 'diff' ? '/manager/diff/object-types' : '/manager/ddl-backups/objects';
  const result = await request({ url, method: 'get', params: { vconnid } });
  const metadata = (result.metadata ?? {}) as { schemaInfo?: string[] };
  return { list: (result.list ?? []) as ObjectTypeInfo[], schemas: metadata.schemaInfo ?? [] };
}

/** Task Job 에 넣을 작업 목록 */
export async function fetchJobTasks(): Promise<TaskBase[]> {
  return (await pageRequest<TaskBase>('/manager/task-jobs/tasks', pageParams(allQuery()))).list;
}

/** cron 식 검사와 다음 실행 시각(서버 Quartz). cron 빌더 미리 보기용 */
export interface CronPreview {
  valid: boolean;
  expression: string;
  timezone: string;
  baseTime: string;
  nextExecutions: string[];
  errors: string[];
}

export async function fetchCronPreview(expression: string, count: number, signal?: AbortSignal): Promise<CronPreview> {
  return (await request({ url: '/manager/jobs/cron-preview', method: 'get', params: { expression, count }, signal })).item as CronPreview;
}
