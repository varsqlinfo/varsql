import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request, toForm } from '@/http/axios';
import { pageParams, pageRequest } from '@/http/paged';

/* 사용자 환경설정 API(/api/user/**, docs/09). 요청 값은 form 파라미터 */

export interface Profile {
  uid: string;
  uname: string;
  uemail: string;
  orgNm: string | null;
  deptNm: string | null;
  mobileNo: string | null;
  telNo: string | null;
  empNo: string | null;
  lang: string | null;
  description: string | null;
}

/** 저장할 수 있는 항목(아이디는 바꾸지 않는다) */
export type ProfileForm = Omit<Profile, 'uid'>;

export async function fetchProfile(): Promise<Profile> {
  return (await request({ url: '/user/profile', method: 'get' })).item as Profile;
}

export async function saveProfile(form: ProfileForm): Promise<void> {
  await request({ url: '/user/profile', method: 'put', data: toForm({ ...form }) });
}

/** 같은 이메일을 쓰는 다른 사용자 수(0 이면 사용 가능, 내 이메일은 세지 않는다) */
export async function countOtherEmail(uemail: string): Promise<number> {
  const result = await request({ url: '/user/profile/email-check', method: 'get', params: { uemail } });
  return Number(result.item ?? 0);
}

export interface PasswordForm {
  currPw: string;
  upw: string;
  confirmUpw: string;
}

export async function changePassword(form: PasswordForm): Promise<void> {
  await request({ url: '/user/password', method: 'put', data: toForm({ ...form }) });
}

/** 사용할 수 있는 DB(파일 / SQL 파일 조건) */
export interface PreferenceDatabase {
  vconnid: string;
  type: string;
  name: string;
}

export async function fetchDatabases(): Promise<PreferenceDatabase[]> {
  return ((await request({ url: '/user/preferences/databases', method: 'get' })).list ?? []) as PreferenceDatabase[];
}

/* ---------------- 쪽지 ---------------- */

export type NoteViewMode = 'recv' | 'send';

export interface Note {
  noteId: string;
  noteTitle: string;
  /** NOTE: 사용자 쪽지, 그 밖(배치 등)은 noteCont 가 실행 결과 JSON */
  noteType: string;
  noteCont: string | null;
  parentNoteId: string | null;
  regUserInfo: string | null;
  regDt: string | null;
  viewDt: string | null;
  recvUsers: string[] | null;
}

export async function fetchNotes(viewMode: NoteViewMode, query: PageQuery): Promise<PageResult<Note>> {
  return pageRequest<Note>('/user/notes', { viewMode, ...pageParams(query) });
}

export async function deleteNotes(viewMode: NoteViewMode, noteIds: string[]): Promise<void> {
  await request({ url: '/user/notes', method: 'delete', params: { viewMode, selectItem: noteIds.join(',') } });
}

/** 받은 쪽지 읽음 표시 */
export async function markNoteViewed(noteId: string): Promise<void> {
  await request({ url: `/user/notes/${encodeURIComponent(noteId)}/view`, method: 'put' });
}

export interface NoteReply {
  noteId: string;
  noteCont: string | null;
  regDt: string | null;
}

export async function fetchNoteReplies(noteId: string): Promise<NoteReply[]> {
  return ((await request({ url: `/user/notes/${encodeURIComponent(noteId)}/replies`, method: 'get' })).list ?? []) as NoteReply[];
}

/** 받은 쪽지에 답장(보낸 사람에게 간다) */
export async function replyNote(note: Pick<Note, 'noteId' | 'noteTitle'>, content: string): Promise<void> {
  await request({
    url: '/user/notes/resend',
    method: 'post',
    // recvId 는 서버가 원래 보낸 사람으로 정한다(필수 값이라 표시용 값을 보낸다)
    data: toForm({ noteId: note.noteId, noteTitle: note.noteTitle, reNoteCont: content, recvId: 'resend' }),
  });
}

/** 배치 실행 이력 상세(배치 알림 쪽지의 결과 보기) */
export async function fetchBatchHistory(histSeq: number | string): Promise<Record<string, unknown>> {
  return ((await request({ url: `/user/batch-histories/${encodeURIComponent(String(histSeq))}`, method: 'get' })).item ?? {}) as Record<string, unknown>;
}

/* ---------------- SQL 파일 ---------------- */

export interface SqlFileItem {
  sqlId: string;
  vconnid: string;
  vname: string;
  sqlTitle: string;
  regDt: string | null;
}

export interface SqlFileDetail {
  sqlId: string;
  sqlTitle: string;
  sqlCont: string | null;
  [key: string]: unknown;
}

/** vconnid 'ALL' 이면 모든 DB */
export async function fetchSqlFiles(vconnid: string, query: PageQuery): Promise<PageResult<SqlFileItem>> {
  return pageRequest<SqlFileItem>('/user/sql-files', { vconnid, ...pageParams(query) });
}

export async function fetchSqlFile(sqlId: string): Promise<SqlFileDetail> {
  return (await request({ url: `/user/sql-files/${encodeURIComponent(sqlId)}`, method: 'get' })).item as SqlFileDetail;
}

export async function deleteSqlFiles(sqlIds: string[]): Promise<void> {
  await request({ url: '/user/sql-files', method: 'delete', params: { selectItem: sqlIds.join(',') } });
}

/* ---------------- 가져오기 / 내보내기 파일 ---------------- */

export type UserFileType = 'import' | 'export';

export interface UserFile {
  fileId: string;
  fileName: string;
  ext: string | null;
  regDt: string | null;
  fileSize: number | null;
}

export interface ZipEntry {
  fileName: string;
  fileSize: number;
  compressFileSize: number;
  updDt: string;
}

/** 파일 상세: zip 이면 항목 목록, 아니면 내용(최대 5000줄) */
export type UserFileDetail = { kind: 'zip'; entries: ZipEntry[] } | { kind: 'text'; content: string; lineCount?: number; binary?: boolean };

export async function fetchUserFiles(fileType: UserFileType, vconnid: string, query: PageQuery): Promise<PageResult<UserFile>> {
  return pageRequest<UserFile>('/user/files', { fileType, vconnid, ...pageParams(query) });
}

export async function fetchUserFileDetail(fileId: string): Promise<UserFileDetail> {
  const result = await request({ url: `/user/files/${encodeURIComponent(fileId)}`, method: 'get' });
  if (result.list) return { kind: 'zip', entries: result.list as ZipEntry[] };
  const item = result.item;
  if (item && typeof item === 'object') {
    const { content, lineCount, binary } = item as { content?: string; lineCount?: number; binary?: boolean };
    return { kind: 'text', content: content ?? '', lineCount, binary: binary === true };
  }
  return { kind: 'text', content: typeof item === 'string' ? item : '' };
}

export async function fetchZipEntry(fileId: string, fileName: string): Promise<string> {
  const result = await request({ url: `/user/files/${encodeURIComponent(fileId)}/zip-entry`, method: 'get', params: { fileName } });
  return typeof result.item === 'string' ? result.item : '';
}

export async function deleteUserFiles(fileIds: string[]): Promise<void> {
  await request({ url: '/user/files', method: 'delete', params: { selectItem: fileIds.join(',') } });
}

/** 파일 내려받기 주소(GET, 본인 파일만) */
export function fileDownloadUrl(fileId: string): string {
  return `${import.meta.env.VITE_BASE_URL}/files/${encodeURIComponent(fileId)}/download`;
}
