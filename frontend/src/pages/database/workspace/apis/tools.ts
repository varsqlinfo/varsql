import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { t } from '@/common/i18n';
import { request, toForm } from '@/http/axios';
import { fileIdFromUrl, postDownload } from '@/http/download';
import { pageParams, pageRequest } from '@/http/paged';

/* SQL 작업 화면 도구(내보내기, 유틸, 플러그인, 설정). 기존 database/tools, database/utils 화면 */

const base = (conuid: string) => `/databases/${encodeURIComponent(conuid)}`;

async function item<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  return (await request({ url, method: 'get', params })).item as T;
}

/** 저장된 사용자 설정(JSON 문자열, 없으면 '{}') 읽기 */
export function parseSetting<T extends object>(value: unknown, fallback: T): T {
  if (value && typeof value === 'object') return { ...fallback, ...(value as object) };
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' ? { ...fallback, ...(parsed as object) } : fallback;
  } catch {
    return fallback;
  }
}

export interface NamedItem {
  name: string;
  remarks?: string | null;
  [key: string]: unknown;
}

/* ---------- 설정(DB 별 사용자 설정) ---------- */

export type PrefKey = 'main.database.setting' | 'tool.table.export' | 'main.converttext.sqleditor' | 'main.contextmenu.serviceobject' | 'tool.table_data.export' | 'multiple.database.sqlexecute' | 'main.sqleditor.setting' | 'main.sqlformat.setting' | 'main.sqleditor.shortcut';

/** 설정 값(JSON 문자열) */
export async function fetchPreference(conuid: string, prefKey: PrefKey): Promise<string> {
  const value = await item<unknown>(`${base(conuid)}/preferences/${prefKey}`);
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export async function savePreference(conuid: string, prefKey: PrefKey, prefVal: string): Promise<void> {
  await request({ url: `${base(conuid)}/preferences/${prefKey}`, method: 'put', data: toForm({ prefVal }) });
}

/** 물려받는 코드 생성 메뉴(공통 SYSTEM / 접속별 DB) */
export interface InheritedTemplateGroup {
  scope: string;
  name: string;
  templateCount: number;
}

/** 내 코드 생성 템플릿(개인 범위). value : 메뉴 배열(JSON 문자열), inherited : 함께 보이는 공통 / DB 메뉴 */
export async function fetchUserCodeTemplates(conuid: string): Promise<{ value: string; inherited: InheritedTemplateGroup[] }> {
  const result = await item<{ value?: string; inherited?: InheritedTemplateGroup[] }>(`${base(conuid)}/preferences/code-templates/user`);
  return { value: typeof result?.value === 'string' ? result.value : '', inherited: Array.isArray(result?.inherited) ? result.inherited : [] };
}

/** 내 코드 생성 템플릿 저장. 빈 값이면 모두 지운다 */
export async function saveUserCodeTemplates(conuid: string, prefVal: string): Promise<void> {
  await request({ url: `${base(conuid)}/preferences/code-templates/user`, method: 'put', data: toForm({ prefVal }) });
}

/* ---------- 내보내기 ---------- */

export interface SpecColumn {
  code: string;
  title: string;
  /** 엑셀 컬럼 너비(명세서 컬럼 그리드에서 고친다. 서버 VarsqlReportConfig.MapperKey.width) */
  width?: number;
  custom?: { width?: number };
}

export interface SpecInfo {
  currentSchemaName: string;
  /** 스키마 보기를 켠 DB 에서만 온다 */
  schemaList?: string[];
  userSettingInfo: string | Record<string, unknown> | null;
  columnInfo: SpecColumn[];
}

export async function fetchSpecInfo(conuid: string): Promise<SpecInfo> {
  return item<SpecInfo>(`${base(conuid)}/export/spec`);
}

export async function fetchExportTables(conuid: string, schema: string): Promise<NamedItem[]> {
  return ((await request({ url: `${base(conuid)}/export/spec/tables`, method: 'get', params: { schema } })).list ?? []) as NamedItem[];
}

export interface SpecExport {
  exportName: string;
  schema: string;
  sheetFlag: 'true' | 'false';
  addTableDefinitionFlag: boolean;
  tables: { name: string }[];
  columns: SpecColumn[];
}

/** 테이블 명세서(엑셀) 내려받기 */
export async function downloadSpec(conuid: string, value: SpecExport): Promise<string> {
  return postDownload(`${base(conuid)}/export/spec/download`, { prefVal: JSON.stringify(value), schema: value.schema }, `${value.exportName || 'table_spec'}.xlsx`);
}

export interface DdlExportInfo {
  currentSchemaName: string;
  /** 스키마 보기를 켠 DB 에서만 온다 */
  schemaList?: string[];
  exportServiceMenu: { name: string; contentid: string }[];
}

export async function fetchDdlExportInfo(conuid: string): Promise<DdlExportInfo> {
  return item<DdlExportInfo>(`${base(conuid)}/export/ddl`);
}

/** 객체 유형별 목록(body.metadata[유형]) */
export async function fetchDdlObjects(conuid: string, schema: string, types: string[]): Promise<Record<string, NamedItem[]>> {
  const result = await request({ url: `${base(conuid)}/export/ddl/objects`, method: 'get', params: { schema, ddlObjInfo: types.join(',') } });
  const metadata = (result.metadata ?? {}) as Record<string, unknown>;
  return Object.fromEntries(types.map((type) => [type, Array.isArray(metadata[type]) ? metadata[type] as NamedItem[] : []]));
}

export async function downloadDdl(conuid: string, schema: string, exportName: string, exportInfo: Record<string, { name: string }[]>): Promise<string> {
  return postDownload(`${base(conuid)}/export/ddl/download`, { prefVal: JSON.stringify({ exportName, exportInfo }), schema }, `${exportName || 'ddl'}.sql`);
}

export async function fetchTableDataInfo(conuid: string): Promise<SpecInfo> {
  return item<SpecInfo>(`${base(conuid)}/export/table-data`);
}

export type DataExportType = 'json' | 'xml' | 'csv' | 'sql';

export interface TableDataExport {
  schema: string;
  exportType: DataExportType;
  fileName: string;
  limit: number;
  charset: string;
  exportItems: { name: string; condition?: string }[];
}

/** 테이블 데이터 내보내기: 서버가 zip 을 만들고 내 파일에 저장한다. 돌려준 fileId 로 내려받는다 */
export async function exportTableData(conuid: string, value: TableDataExport, progressUid: string): Promise<string | null> {
  return (await exportTableDataResult(conuid, value, progressUid)).fileId;
}

/** {@link exportTableData} + 내보내지 못한 테이블 이름(zip 안에 `이름-export-error.txt` 로 들어간다). 모두 실패면 ApiError */
export async function exportTableDataResult(conuid: string, value: TableDataExport, progressUid: string): Promise<{ fileId: string | null; failedTables: string[] }> {
  const result = await request({
    url: `${base(conuid)}/export/table-data/download`,
    method: 'post',
    data: toForm({ prefVal: JSON.stringify({ ...value, conuid }), progressUid, schema: value.schema, isDataDownload: true }),
    timeout: 0,
    loading: { content: t('내보내는 중…'), time: true },
  });
  const failed = (result.metadata as { failedTables?: unknown } | undefined)?.failedTables;
  return { fileId: fileIdFromUrl(result.item), failedTables: Array.isArray(failed) ? failed.map(String) : [] };
}

/* ---------- 유틸 ---------- */

export interface SchemaInfo {
  currentSchemaName: string;
  /** 스키마 보기를 켠 DB 에서만 온다 */
  schemaList?: string[];
  dbTypeList?: string[];
}

export async function fetchDdlConvertInfo(conuid: string): Promise<SchemaInfo> {
  return item<SchemaInfo>(`${base(conuid)}/utils/table-ddl-convert`);
}

export async function fetchColumnSearchInfo(conuid: string): Promise<SchemaInfo> {
  return item<SchemaInfo>(`${base(conuid)}/utils/table-column-search`);
}

/** 테이블 DDL 을 다른 DB 문법으로 */
export async function convertTableDdl(conuid: string, schema: string, convertDb: string, tables: string[]): Promise<string[]> {
  const result = await request({
    url: `${base(conuid)}/utils/gen/convert-table-ddl`,
    method: 'post',
    loading: t('만드는 중…'),
    data: toForm({ schema, convertDb, prefVal: JSON.stringify({ schema, tables: tables.map((name) => ({ name })) }) }),
  });
  return ((result.list ?? []) as { createScript?: string }[]).map((row) => row.createScript ?? '');
}

export interface GenColumn {
  name: string;
  typeName: string;
  length: number | null;
  nullable: 'Y' | 'N';
  defaultVal: string;
  comment: string;
  primaryKey: boolean;
}

/** 테이블 생성 DDL 템플릿 값(기존 genTable 의 templateParam) */
export function tableTemplateParam(dbType: string, tableName: string, columns: GenColumn[], tableComment = '') {
  const named = columns.filter((column) => column.name.trim());
  return {
    dbType,
    objectName: tableName.trim(),
    keyList: named.filter((column) => column.primaryKey).map((column) => ({ columnName: column.name.trim(), constraintName: `pk_${tableName.trim()}`, type: 'PK' })),
    columnList: named.map(({ primaryKey: _primaryKey, ...column }) => ({ ...column, name: column.name.trim(), length: column.length || null })),
    commentsList: [
      ...(tableComment.trim() ? [{ type: 'TBL', name: tableName.trim(), comment: tableComment.trim() }] : []),
      ...named.filter((column) => column.comment.trim()).map((column) => ({ type: 'COL', name: column.name.trim(), comment: column.comment.trim() })),
    ],
    ddlOpt: { addDropClause: true, addLastSemicolon: true },
  };
}

/** DB 종류별 타입 이름. 한 번 받은 목록은 다시 받지 않는다 */
const dataTypeCache = new Map<string, Promise<string[]>>();

/**
 * DB 종류의 데이터 타입 이름(서버 DataTypeFactory 의 값. DB 고유 타입이 먼저 온다).
 * 테이블 생성 화면의 타입 자동 완성에 쓴다 — 목록을 통째로 받아 두고 화면에서 거른다.
 */
export function fetchDataTypes(conuid: string, dbType: string): Promise<string[]> {
  const key = dbType.toUpperCase();
  let cached = dataTypeCache.get(key);
  if (!cached) {
    cached = request({ url: `${base(conuid)}/utils/gen/data-types`, method: 'get', params: { dbType: key } })
      .then((result) => ((result.list ?? []) as unknown[]).map(String));
    // 실패한 요청은 남기지 않는다(다음에 다시 받는다)
    cached.catch(() => dataTypeCache.delete(key));
    dataTypeCache.set(key, cached);
  }
  return cached;
}

/**
 * 타입 자동 완성 목록 : 입력한 글자로 시작하는 타입이 먼저, 그 다음 글자가 들어 있는 타입(대소문자 무시).
 * 입력이 없으면 받은 순서 그대로.
 */
export function matchDataTypes(types: string[], keyword: string, max = 30): string[] {
  const word = keyword.trim().toUpperCase();
  if (!word) return types.slice(0, max);
  const starts = types.filter((type) => type.toUpperCase().startsWith(word));
  const contains = types.filter((type) => !type.toUpperCase().startsWith(word) && type.toUpperCase().includes(word));
  return [...starts, ...contains].slice(0, max);
}

export async function createTableDdl(conuid: string, schema: string, convertDb: string, templateParam: ReturnType<typeof tableTemplateParam>): Promise<string> {
  const result = await request({
    url: `${base(conuid)}/utils/gen/create-table-ddl`,
    method: 'post',
    loading: t('만드는 중…'),
    data: toForm({ schema, convertDb, templateParam: JSON.stringify(templateParam) }),
  });
  return ((result.list ?? []) as { createScript?: string }[]).map((row) => row.createScript ?? '').join('\n');
}

export interface MultiDbInfo {
  dblist: { conuid: string; type: string; name: string }[];
  settingInfo: string | Record<string, unknown> | null;
}

export async function fetchMultiDbInfo(conuid: string): Promise<MultiDbInfo> {
  return item<MultiDbInfo>(`${base(conuid)}/utils/multi-db-sql-execute`);
}

/* ---------- ERD 보기 ---------- */

/** FK 한 줄(컬럼 하나). 여러 컬럼 FK 는 fkName 이 같고 keySeq 순 */
export interface ForeignKeyRow {
  fkName: string | null;
  fkTable: string;
  fkColumn: string;
  pkSchema?: string | null;
  pkTable: string;
  pkColumn: string;
  keySeq: number;
}

/** ERD 보기 화면 정보(현재 스키마, 스키마 목록) */
export async function fetchErdInfo(conuid: string): Promise<SchemaInfo> {
  return item<SchemaInfo>(`${base(conuid)}/utils/erd`);
}

/** 스키마의 테이블 관계(FK) */
export async function fetchErdRelations(conuid: string, schema: string): Promise<ForeignKeyRow[]> {
  return ((await request({ url: `${base(conuid)}/utils/erd/relations`, method: 'get', params: { schema } })).list ?? []) as ForeignKeyRow[];
}

/** 저장 정보(버전, 저장한 사람 / 때). 이름은 "이름(아이디)" */
export interface ErdSaveInfo {
  version: number;
  regId?: string | null;
  regName?: string | null;
  regDt?: string | null;
  updId?: string | null;
  updName?: string | null;
  updDt?: string | null;
}

/** 저장한 ERD(VTERD). erdVal 은 화면이 만든 JSON 문자열 */
export interface SavedErd extends ErdSaveInfo {
  erdVal: string | null;
}

/** ERD 이력 한 줄(VTERD_HISTORY). 목록에는 erdVal 이 없다 */
export interface ErdHistory extends ErdSaveInfo {
  histSeq: number;
  erdVal?: string | null;
}

/** 저장한 ERD. 저장한 적이 없으면 null */
export async function fetchSavedErd(conuid: string): Promise<SavedErd | null> {
  return (await item<SavedErd | null>(`${base(conuid)}/erd`)) ?? null;
}

/**
 * ERD 저장. version 은 읽어 간 버전(처음이면 0)이고 새 버전을 돌려준다.
 * 그 사이 다른 사람이 저장했으면 ApiError(resultCode 409, body.item.version = 지금 버전)
 */
export async function saveErd(conuid: string, erdVal: string, version: number): Promise<number> {
  const result = await request({ url: `${base(conuid)}/erd`, method: 'post', data: toForm({ erdVal, version }), loading: t('저장 중…') });
  return Number((result.item as { version?: number } | null)?.version ?? version + 1);
}

/** ERD 이력 목록(최근 버전부터) */
export async function fetchErdHistories(conuid: string, query: PageQuery): Promise<PageResult<ErdHistory>> {
  return pageRequest<ErdHistory>(`${base(conuid)}/erd/histories`, pageParams(query));
}

/** ERD 이력 하나(erdVal 포함) */
export async function fetchErdHistory(conuid: string, histSeq: number): Promise<ErdHistory> {
  return item<ErdHistory>(`${base(conuid)}/erd/histories/${histSeq}`);
}

/** 테이블(컬럼 포함) 목록. 컬럼 검색에 쓴다 */
export async function fetchTablesWithColumns(conuid: string, schema: string): Promise<NamedItem[]> {
  return ((await request({ url: `${base(conuid)}/objects`, method: 'get', params: { objectType: 'table', schema } })).list ?? []) as NamedItem[];
}

/* ---------- 플러그인 ---------- */

export interface GlossaryRow {
  wordIdx: number;
  word: string | null;
  wordEn: string | null;
  wordAbbr: string | null;
  wordType?: string | null;
  wordDesc: string | null;
}

export async function searchGlossary(conuid: string, query: PageQuery): Promise<PageResult<GlossaryRow>> {
  return pageRequest<GlossaryRow>(`${base(conuid)}/plugins/glossary`, pageParams(query));
}

export interface HistoryRow {
  historyId?: string;
  logSql: string | null;
  startTime: string | null;
  delayTime?: number;
  errorLog?: string | null;
}

export async function searchSqlHistory(conuid: string, query: PageQuery): Promise<PageResult<HistoryRow>> {
  return pageRequest<HistoryRow>(`${base(conuid)}/plugins/history`, pageParams(query));
}

/* ---------- 객체 / 결과 / 파일 ---------- */

/** 객체 생성 스크립트(DDL) */
export async function fetchObjectDdl(conuid: string, objectType: string, objectName: string, schema?: string): Promise<string> {
  const value = await item<{ createScript?: string } | null>(`${base(conuid)}/objects/ddl`, { objectType, objectName, schema: schema || undefined });
  return value?.createScript ?? '';
}

/** DB 정보(버전 등) */
export async function fetchDbInfo(conuid: string): Promise<Record<string, unknown>[]> {
  return ((await request({ url: `${base(conuid)}/info`, method: 'get' })).list ?? []) as Record<string, unknown>[];
}

export type GridFileType = 'CSV' | 'JSON' | 'XML' | 'EXCEL';

/** 결과 그리드 내려받기(기존 gridDownload). headerInfo: GridColumnInfo 목록 */
export async function downloadGrid(conuid: string, exportType: GridFileType, column: unknown[], rows: unknown[], fileName = 'varsql-select-data'): Promise<string> {
  return postDownload(`${base(conuid)}/sql/grid-download`, { exportType, headerInfo: JSON.stringify(column), gridData: JSON.stringify(rows), fileName }, fileName);
}

export type ObjectExportType = 'SQL' | 'CSV' | 'JSON' | 'XML' | 'EXCEL';

export interface ObjectDataExport {
  objectName: string;
  exportObjectName: string;
  exportType: ObjectExportType;
  charset: string;
  limit: number;
  conditionQuery: string;
  schema: string;
  columnInfo: { name: string; alias?: string }[];
}

/** 테이블 하나 데이터 파일로(기존 dataExport). 서버가 파일을 만든 뒤 fileId 를 돌려준다 */
export async function exportObjectData(conuid: string, value: ObjectDataExport, progressUid: string): Promise<string | null> {
  const result = await request({
    url: `${base(conuid)}/sql/export`,
    method: 'post',
    data: toForm({ ...value, columnInfo: JSON.stringify(value.columnInfo), progressUid }),
    timeout: 0,
    loading: { content: t('내보내는 중…'), time: true },
  });
  return fileIdFromUrl(result.item) ?? (typeof result.item === 'string' && !result.item.includes('/') ? result.item : null);
}

export type ImportType = 'sql' | 'json' | 'xml';

export interface UploadedFile {
  fileId: string;
  fileName: string;
  fileExt?: string;
  fileSize?: number;
}

/** 가져올 파일 올리기 */
export async function uploadImportFiles(conuid: string, importType: ImportType, files: File[]): Promise<UploadedFile[]> {
  const form = new FormData();
  form.append('div', 'import');
  form.append('fileExtensions', importType);
  files.forEach((file) => form.append('file', file));
  return ((await request({ url: `${base(conuid)}/files/upload`, method: 'post', data: form, timeout: 0, loading: t('올리는 중…') })).list ?? []) as UploadedFile[];
}

export interface ImportResult {
  fileId: string;
  fileName: string;
  message: string | null;
  resultCount: number;
  resultCode: string | number;
}

export async function importFiles(conuid: string, importType: ImportType, fileIds: string[], progressUid: string): Promise<ImportResult[]> {
  const result = await request({ url: `${base(conuid)}/files/import`, method: 'post', data: toForm({ conuid, importType, fileIds: fileIds.join(','), progressUid }), timeout: 0, loading: { content: t('가져오는 중…'), time: true } });
  return (result.list ?? []) as ImportResult[];
}

/** 가져오기 결과가 성공인지(resultCode 는 SUCCESS 코드 이름 또는 200) */
export function importSucceeded(result: Pick<ImportResult, 'resultCode'>): boolean {
  return result.resultCode === 200 || result.resultCode === '200' || result.resultCode === 'SUCCESS';
}

/* ---------- 사용자 템플릿(JEXL) ---------- */

/**
 * 사용자 템플릿 실행(서버). 코드 생성 : data = { table, columns }, 텍스트 변환 : data = { datas, items }.
 * 템플릿 오류는 ApiError(메시지 : 오류 위치와 내용)
 */
export async function renderTemplate(conuid: string, template: string, data: Record<string, unknown>, trim = false): Promise<string> {
  const result = await request({ url: `${base(conuid)}/utils/template-render`, method: 'post', data: { template, data, trim } });
  return typeof result.item === 'string' ? result.item : '';
}

/** 테이블 데이터 수정 : 행을 가리키는 방법(ROWID : DB 의 행 식별자, PK : primary key, ALL : 비교할 수 있는 모든 컬럼) */
export type TableEditKeyType = 'ROWID' | 'PK' | 'ALL';

export interface TableEditColumn {
  name: string;
  typeCode: number;
  typeName: string;
  editable: boolean;
  primaryKey: boolean;
  /** 행을 추가할 때 값을 꼭 적어야 하는 컬럼(NOT NULL 이고 기본값이 없다) */
  required?: boolean;
  /** 긴 글 컬럼(CLOB, NCLOB, LONGVARCHAR 등). 폼의 여러 줄 입력칸에서 고친다 */
  longText?: boolean;
}

export interface TableEditInfo {
  schema?: string;
  tableName: string;
  keyType: TableEditKeyType;
  keyColumns: string[];
  columns: TableEditColumn[];
  /** 수정할 데이터를 읽는 SQL(ROWID 방식이면 첫 컬럼이 행 식별자) */
  selectSql: string;
  rowIdColumn?: string | null;
  editable: boolean;
  message?: string | null;
}

/** 행에 할 일(서버 TableRowEdit.Action) */
export type TableRowAction = 'UPDATE' | 'INSERT' | 'DELETE';

/** 반영한 행 수 */
export interface TableEditResult {
  updated: number;
  inserted: number;
  deleted: number;
}

/** 바꾼 행 하나(서버 TableRowEdit). INSERT 의 values 는 넣을 값(적지 않은 컬럼은 DB 의 기본값) */
export interface TableRowEdit {
  action: TableRowAction;
  rowId?: string | null;
  original: Record<string, unknown>;
  values: Record<string, unknown>;
}

/** 테이블 데이터 수정 정보(행을 가리키는 방법, 컬럼, 조회 SQL) */
export async function fetchTableEditInfo(conuid: string, objectName: string, schema?: string): Promise<TableEditInfo> {
  const result = await request({ url: `${base(conuid)}/data-edit/info`, method: 'get', params: { objectName, schema: schema || undefined } });
  return result.item as TableEditInfo;
}

/** 바꾼 행(수정 / 추가 / 삭제) 반영. 모든 행이 한 건씩 반영되어야 commit 된다. 아니면 ApiError(body.item : reason, rowIndex, affected) */
export async function applyTableEdits(conuid: string, objectName: string, schema: string | undefined, rows: TableRowEdit[]): Promise<TableEditResult> {
  const result = await request({
    url: `${base(conuid)}/data-edit/apply`,
    method: 'post',
    data: toForm({ objectName, schema: schema || undefined, rows: JSON.stringify(rows) }),
    timeout: 0,
    loading: { content: t('반영하는 중…'), time: true },
  });
  const item = (result.item ?? {}) as Partial<TableEditResult>;
  return { updated: Number(item.updated ?? 0), inserted: Number(item.inserted ?? 0), deleted: Number(item.deleted ?? 0) };
}
