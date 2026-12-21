import { t } from '@/common/i18n';
import { request, toForm } from '@/http/axios';

/* SQL 파일 / 파일 탭 API(/api/databases/{conuid}/sql-files, docs/09). 기존 화면과 같이 mode 로 동작을 나눈다 */

/** 편집기 커서(기존 화면과 같은 Monaco 위치 형식) */
export interface EditorCursor {
  lineNumber: number;
  column: number;
}

/** 열린 탭(GET .../sql-files/tabs). 순서는 서버가 prevSqlId 연결로 정렬해 준다 */
export interface SqlFileTabItem {
  sqlId: string;
  prevSqlId: string | null;
  viewYn: boolean;
  sqlTitle: string;
  sqlCont: string | null;
  sqlParam: string | null;
  editorCursor: string | null;
}

export interface SqlFileSummary {
  sqlId: string;
  sqlTitle: string;
}

export interface SqlFileDetail extends SqlFileSummary {
  sqlCont: string | null;
  sqlParam: string | null;
  editorCursor: string | null;
}

const base = (conuid: string) => `/databases/${encodeURIComponent(conuid)}/sql-files`;

async function saveSql(conuid: string, mode: string, params: Record<string, string | number | undefined>) {
  const result = await request({ url: base(conuid), method: 'post', data: toForm({ ...params, mode }) });
  return (result.item ?? {}) as { sqlId?: string };
}

export async function fetchSqlFileTabs(conuid: string): Promise<SqlFileTabItem[]> {
  return ((await request({ url: `${base(conuid)}/tabs`, method: 'get' })).list ?? []) as SqlFileTabItem[];
}

export async function fetchSqlFileList(conuid: string, keyword: string): Promise<SqlFileSummary[]> {
  return ((await request({ url: base(conuid), method: 'get', params: { searchValue: keyword } })).list ?? []) as SqlFileSummary[];
}

export async function fetchSqlFileDetail(conuid: string, sqlId: string): Promise<SqlFileDetail | null> {
  return ((await request({ url: `${base(conuid)}/${encodeURIComponent(sqlId)}`, method: 'get' })).item ?? null) as SqlFileDetail | null;
}

/** 새 파일. 돌려준 sqlId 로 탭을 추가한다 */
export async function createSqlFile(conuid: string, sqlTitle: string, prevSqlId: string | undefined): Promise<string> {
  const item = await saveSql(conuid, 'newfile', { sqlTitle, sqlCont: '', prevSqlId });
  if (!item.sqlId) throw new Error(t('SQL 파일을 만들지 못했습니다.'));
  return item.sqlId;
}

/** 내용 저장(sqlParam 은 보내지 않으면 서버 값 유지) */
export async function saveSqlContent(conuid: string, sqlId: string, sqlCont: string, cursor: EditorCursor | undefined, sqlParam?: string) {
  await saveSql(conuid, 'query', { sqlId, sqlCont, sqlParam, editorCursor: cursor ? JSON.stringify(cursor) : undefined });
}

export interface SaveAllItem {
  sqlId: string;
  sqlCont: string;
  sqlParam: string | null;
  cursor: EditorCursor | undefined;
}

/** 여러 파일 저장. 서버는 {sqlId}_param / {sqlId}_cursor 가 없으면 'null' 로 저장하므로 기존 값을 함께 보낸다 */
export async function saveAllSqlContent(conuid: string, items: SaveAllItem[]) {
  const params: Record<string, string> = { sqlIdArr: items.map((item) => item.sqlId).join(';') };
  items.forEach((item) => {
    params[item.sqlId] = item.sqlCont;
    params[`${item.sqlId}_param`] = item.sqlParam || '{}';
    params[`${item.sqlId}_cursor`] = JSON.stringify(item.cursor ?? { lineNumber: 1, column: 1 });
  });
  await request({ url: `${base(conuid)}/save-all`, method: 'post', data: toForm(params) });
}

export async function renameSqlFile(conuid: string, sqlId: string, sqlTitle: string) {
  await saveSql(conuid, 'title', { sqlId, sqlTitle });
}

export async function addSqlTab(conuid: string, sqlId: string, prevSqlId: string | undefined) {
  await saveSql(conuid, 'addTab', { sqlId, prevSqlId });
}

export async function viewSqlTab(conuid: string, sqlId: string) {
  await saveSql(conuid, 'viewTab', { sqlId });
}

/** 탭 순서 바꾸기. firstSqlId: 맨 앞으로 옮길 때 원래 첫 탭, prevSqlId: 옮긴 뒤 바로 앞 탭 */
export async function moveSqlTab(conuid: string, sqlId: string, prevSqlId: string | undefined, firstSqlId: string | undefined) {
  await saveSql(conuid, 'moveTab', { sqlId, prevSqlId, firstSqlId });
}

export type CloseMode = 'delTab' | 'delTab-other' | 'delTab-all';

/** 탭 닫기. len: 닫은 뒤 남는 탭 수(0 이면 서버가 모두 지운다) */
export async function closeSqlTab(conuid: string, sqlId: string, mode: CloseMode, len: number) {
  await saveSql(conuid, mode, { sqlId, len });
}

/** 파일 삭제(열린 탭 정보도 지운다). len: 지운 뒤 남는 탭 수 */
export async function deleteSqlFile(conuid: string, sqlId: string, len: number) {
  await request({ url: `${base(conuid)}/${encodeURIComponent(sqlId)}`, method: 'delete', params: { len } });
}
