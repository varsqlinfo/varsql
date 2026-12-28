import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request, toForm } from '@/http/axios';
import { itemRequest, listRequest, pageParams, pageRequest } from '@/http/paged';

/* 관리자 API(/api/admin/**, docs/09). 요청 값은 form 파라미터 */

/* ---------------- 공통 ---------------- */

export interface DbType {
  typeid: string;
  name: string;
  langkey: string;
  urlprefix: string;
}

export async function fetchDbTypes(): Promise<DbType[]> {
  return listRequest<DbType>('/admin/drivers/db-types');
}

/** DB 종류별 JDBC 드라이버 클래스(기본 검사 쿼리, URL 형식 포함) */
export interface DriverClassInfo {
  driverId: string;
  dbtype: string;
  dbdriver: string;
  validationQuery: string | null;
  urlFormat: string | null;
  defaultPort: number;
  schemaType: string | null;
  driverDesc: string | null;
}

export async function fetchDriverClasses(dbtype: string): Promise<DriverClassInfo[]> {
  return listRequest<DriverClassInfo>('/admin/drivers/driver-classes', { dbtype });
}

/** driverId → JDBC URL 예시 */
export async function fetchJdbcUrlFormats(): Promise<Record<string, string>> {
  return itemRequest<Record<string, string>>('/admin/jdbc-url-formats');
}

/* ---------------- DB 연결 ---------------- */

/** 연결 상태(ConnectionInfoManager): STOP 은 연결 풀 없음, SHUTDOWN 은 닫힘 */
export type DbStatus = 'STOP' | 'SHUTDOWN' | string;

export interface DatabaseItem {
  vconnid: string;
  vname: string;
  vdbschema: string | null;
  status: DbStatus;
  regDt: string | null;
  regId: string | null;
}

export async function fetchDatabases(query: PageQuery): Promise<PageResult<DatabaseItem>> {
  return pageRequest<DatabaseItem>('/admin/databases', pageParams(query));
}

/** DB 이름 검색(DB & 매니저 관리) */
export async function fetchDatabaseNames(query: PageQuery): Promise<PageResult<DatabaseItem>> {
  return pageRequest<DatabaseItem>('/admin/databases/names', pageParams(query));
}

export interface DbVersion {
  version: string;
  defultFlag: boolean;
}

/** DB 연결에서 고를 JDBC 제공자 */
export interface JdbcProvider {
  driverProviderId: string;
  driverId: string | null;
  providerName: string;
  dbType: string;
  versionList: DbVersion[];
}

export async function fetchJdbcProviders(): Promise<JdbcProvider[]> {
  return listRequest<JdbcProvider>('/admin/databases/jdbc-providers');
}

type Yn = 'Y' | 'N';

/** DB 연결 정보(DBConnectionRequestDTO) */
export interface DatabaseForm {
  vconnid?: string;
  vname: string;
  vdriver: string;
  vdbversion: string;
  urlDirectYn: Yn;
  vserverip: string;
  vport: number;
  vdatabasename: string;
  vurl: string;
  vid: string;
  vpw: string;
  confirmPw: string;
  /** 수정할 때 비밀번호를 바꿀지 */
  passwordChange: boolean;
  vdbschema: string;
  useYn: Yn;
  enableConnectionPool: Yn;
  lazyloadYn: Yn;
  /** 읽기 전용. Y 면 이 DB 에서는 SELECT 만 실행할 수 있다 */
  onlySelectYn: Yn;
  basetableYn: Yn;
  schemaViewYn: Yn;
  useColumnLabel: Yn;
  testWhileIdle: Yn;
  minIdle: number;
  maxActive: number;
  timeout: number;
  exportcount: number;
  maxSelectCount: number;
}

/** 새 연결 기본값(기존 databaseMgmt.jsp setDetailItem) */
export function newDatabaseForm(): DatabaseForm {
  return {
    vname: '',
    vdriver: '',
    vdbversion: '',
    urlDirectYn: 'Y',
    vserverip: '',
    vport: 0,
    vdatabasename: '',
    vurl: '',
    vid: '',
    vpw: '',
    confirmPw: '',
    passwordChange: false,
    vdbschema: '',
    useYn: 'Y',
    enableConnectionPool: 'N',
    lazyloadYn: 'N',
    onlySelectYn: 'N',
    basetableYn: 'Y',
    schemaViewYn: 'Y',
    useColumnLabel: 'Y',
    testWhileIdle: 'N',
    minIdle: 2,
    maxActive: 5,
    timeout: 18000,
    exportcount: 1000,
    maxSelectCount: 10000,
  };
}

export async function fetchDatabase(vconnid: string): Promise<DatabaseForm> {
  const item = await itemRequest<Partial<DatabaseForm>>(`/admin/databases/${encodeURIComponent(vconnid)}`);
  const base = newDatabaseForm();
  const merged = { ...base } as Record<string, unknown>;
  Object.entries(item).forEach(([key, value]) => {
    if (key in base && value !== null && value !== undefined) merged[key] = value;
  });
  return { ...(merged as unknown as DatabaseForm), vconnid, vpw: '', confirmPw: '', passwordChange: false };
}

function databaseParams(form: DatabaseForm): URLSearchParams {
  const { vpw, confirmPw, passwordChange, ...rest } = form;
  // 수정에서 비밀번호를 바꾸지 않으면 비밀번호를 보내지 않는다(서버는 passwordChange 로 판단)
  const sendPassword = !form.vconnid || passwordChange;
  return toForm({ ...rest, passwordChange, vpw: sendPassword ? vpw : undefined, confirmPw: sendPassword ? confirmPw : undefined });
}

/** 저장(vconnid 가 있으면 수정) */
export async function saveDatabase(form: DatabaseForm): Promise<void> {
  if (form.vconnid) {
    await request({ loading: true, url: `/admin/databases/${encodeURIComponent(form.vconnid)}`, method: 'put', data: databaseParams(form) });
  } else {
    await request({ url: '/admin/databases', method: 'post', data: databaseParams(form) });
  }
}

export async function checkDatabaseConnection(form: DatabaseForm): Promise<void> {
  await request({ loading: true, url: '/admin/databases/connection-check', method: 'post', data: databaseParams(form) });
}

export async function deleteDatabase(vconnid: string): Promise<void> {
  await request({ loading: true, url: `/admin/databases/${encodeURIComponent(vconnid)}`, method: 'delete' });
}

/** 연결 복사. 새 vconnid */
export async function copyDatabase(vconnid: string): Promise<string> {
  return (await request({ loading: true, url: `/admin/databases/${encodeURIComponent(vconnid)}/copy`, method: 'post' })).item as string;
}

/** 연결 풀 초기화 */
export async function resetDatabasePool(vconnid: string): Promise<void> {
  await request({ loading: true, url: `/admin/databases/${encodeURIComponent(vconnid)}/connection-reset`, method: 'post' });
}

/** 연결 풀 닫기 */
export async function closeDatabasePool(vconnid: string): Promise<void> {
  await request({ loading: true, url: `/admin/databases/${encodeURIComponent(vconnid)}/connection-close`, method: 'post' });
}

/** DB 비밀번호 보기(로그인 사용자 비밀번호 확인) */
export async function viewDatabasePassword(vconnid: string, userPw: string): Promise<string> {
  return (await request({ url: `/admin/databases/${encodeURIComponent(vconnid)}/password-view`, method: 'post', data: toForm({ userPw }) })).item as string;
}

/* ---------------- JDBC 제공자(드라이버) ---------------- */

export interface DriverFile {
  fileId: string;
  fileName: string;
  fileSize: number;
  displaySize: string | null;
}

export interface DriverProvider {
  driverProviderId: string;
  driverId: string | null;
  providerName: string;
  dbType: string;
  directYn: Yn | null;
  driverClass: string | null;
  /** file: 올린 jar, path: 서버 경로 */
  pathType: 'file' | 'path' | null;
  validationQuery: string | null;
  driverDesc: string | null;
  driverPath: string | null;
  fileList: DriverFile[];
}

export async function fetchDrivers(query: PageQuery): Promise<PageResult<DriverProvider>> {
  return pageRequest<DriverProvider>('/admin/drivers', pageParams(query));
}

export async function fetchDriver(driverProviderId: string): Promise<DriverProvider> {
  return itemRequest<DriverProvider>(`/admin/drivers/${encodeURIComponent(driverProviderId)}`);
}

export interface DriverForm {
  driverProviderId: string;
  driverId: string;
  providerName: string;
  dbType: string;
  directYn: Yn;
  driverClass: string;
  pathType: 'file' | 'path';
  validationQuery: string;
  driverDesc: string;
  driverPath: string;
}

export function newDriverForm(): DriverForm {
  return { driverProviderId: '', driverId: '', providerName: '', dbType: '', directYn: 'N', driverClass: '', pathType: 'file', validationQuery: '', driverDesc: '', driverPath: '' };
}

function driverFormData(form: DriverForm, files: File[], removeFileIds: string[]): FormData {
  const data = new FormData();
  Object.entries(form).forEach(([key, value]) => {
    if (value !== null && value !== undefined) data.append(key, String(value));
  });
  if (removeFileIds.length > 0) data.append('removeFileIds', removeFileIds.join(','));
  files.forEach((file) => data.append('file', file));
  return data;
}

/** 저장(jar 파일은 multipart `file`, 뺄 파일은 removeFileIds). driverProviderId 가 비면 새로 만든다 */
export async function saveDriver(form: DriverForm, files: File[], removeFileIds: string[]): Promise<void> {
  await request({ loading: true, url: '/admin/drivers', method: 'post', data: driverFormData(form, files, removeFileIds) });
}

/** 드라이버 클래스 확인(저장된 jar 기준) */
export async function checkDriver(form: DriverForm): Promise<void> {
  await request({ loading: true, url: '/admin/drivers/check', method: 'post', data: toForm({ ...form }) });
}

export async function deleteDriver(driverProviderId: string): Promise<void> {
  await request({ loading: true, url: `/admin/drivers/${encodeURIComponent(driverProviderId)}`, method: 'delete' });
}

/* ---------------- 매니저 ---------------- */

export interface RoleUser {
  viewid: string;
  uid: string;
  uname: string;
  orgNm: string | null;
  deptNm: string | null;
}

/** 매니저로 지정할 수 있는 사용자(USER 권한) */
export async function fetchManagerCandidates(query: PageQuery): Promise<PageResult<RoleUser>> {
  return pageRequest<RoleUser>('/admin/managers/candidates', pageParams(query));
}

export async function fetchManagers(query: PageQuery): Promise<PageResult<RoleUser>> {
  return pageRequest<RoleUser>('/admin/managers', pageParams(query));
}

/** 매니저 권한 주기(add) / 빼기(del) */
export async function updateManagerRole(viewid: string, mode: 'add' | 'del'): Promise<void> {
  await request({ url: `/admin/managers/${encodeURIComponent(viewid)}/role`, method: 'put', data: toForm({ mode }) });
}

/** DB 를 맡은 매니저 */
export async function fetchDbManagers(vconnid: string): Promise<RoleUser[]> {
  return listRequest<RoleUser>(`/admin/managers/databases/${encodeURIComponent(vconnid)}`);
}

/** DB 매니저 추가(add) / 빼기(del). 바뀐 목록을 돌려준다 */
export async function updateDbManagers(vconnid: string, viewids: string[], mode: 'add' | 'del'): Promise<RoleUser[]> {
  const result = await request({ url: `/admin/managers/databases/${encodeURIComponent(vconnid)}`, method: 'put', data: toForm({ selectItem: viewids.join(','), mode }) });
  return (result.list ?? []) as RoleUser[];
}

/* ---------------- 오류 로그 / 환경 ---------------- */

export type ErrorLogCategory = 'title' | 'cont' | 'type' | 'server';

export interface ErrorLog {
  excpId: string;
  serverId: string | null;
  excpType: string | null;
  excpTitle: string | null;
  excpCont: string | null;
  regDt: string | null;
}

export async function fetchErrorLogs(query: PageQuery, category: ErrorLogCategory): Promise<PageResult<ErrorLog>> {
  return pageRequest<ErrorLog>('/admin/error-logs', pageParams(query, { search_category: category }));
}

export async function fetchAppConfig(): Promise<Record<string, unknown>> {
  return itemRequest<Record<string, unknown>>('/admin/env/app-config');
}

export async function fetchSystemInfo(): Promise<Record<string, unknown>> {
  return itemRequest<Record<string, unknown>>('/admin/env/system-info');
}

/* ---------------- 내용 템플릿(메일 제목 · 본문) ---------------- */

/** 메일 등으로 보내는 내용의 템플릿(VTCONTENT_TEMPLATE). 제목 · 본문의 ${이름} 자리에 값을 넣는다 */
export interface ContentTemplate {
  templateId: string;
  templateName: string;
  /** TEXT, HTML */
  templateType: string;
  templateCont: string | null;
  templateDesc: string | null;
  sendUser: string | null;
  sendSubject: string | null;
  useYn: Yn;
  updDt?: string | null;
}

export interface ContentTemplateForm {
  templateId: string;
  templateName: string;
  templateType: string;
  templateCont: string;
  templateDesc: string;
  sendUser: string;
  sendSubject: string;
  useYn: Yn;
}

export function newContentTemplateForm(): ContentTemplateForm {
  return { templateId: '', templateName: '', templateType: 'TEXT', templateCont: '', templateDesc: '', sendUser: '', sendSubject: '', useYn: 'Y' };
}

export async function fetchContentTemplates(): Promise<ContentTemplate[]> {
  return listRequest<ContentTemplate>('/admin/content-templates');
}

export async function fetchContentTemplate(templateId: string): Promise<ContentTemplate> {
  return itemRequest<ContentTemplate>(`/admin/content-templates/${encodeURIComponent(templateId)}`);
}

/** 저장. isNew 면 등록(POST), 아니면 수정(PUT) */
export async function saveContentTemplate(form: ContentTemplateForm, isNew: boolean): Promise<ContentTemplate> {
  const url = isNew ? '/admin/content-templates' : `/admin/content-templates/${encodeURIComponent(form.templateId)}`;
  return (await request({ loading: true, url, method: isNew ? 'post' : 'put', data: toForm({ ...form }) })).item as ContentTemplate;
}

export async function deleteContentTemplate(templateId: string): Promise<void> {
  await request({ loading: true, url: `/admin/content-templates/${encodeURIComponent(templateId)}`, method: 'delete' });
}

/** 저장하지 않은 제목 · 본문에 예시 값을 넣어 본 결과 */
export interface ContentTemplatePreview {
  subject: string;
  content: string;
  variables: Record<string, unknown>;
}

export async function previewContentTemplate(sendSubject: string, templateCont: string): Promise<ContentTemplatePreview> {
  return (await request({ url: '/admin/content-templates/preview', method: 'post', data: toForm({ sendSubject, templateCont }) })).item as ContentTemplatePreview;
}
