import type { Note } from '@/pages/user/preferences/apis';
import { request, toForm } from '@/http/axios';

/* 쪽지 보내기 / 새 쪽지 알림 API(/api/user/notes, /api/user/users, docs/09) */

/** 받는 사람 검색 결과 */
export interface Recipient {
  viewid: string;
  uid: string;
  uname: string;
  orgNm?: string | null;
  deptNm?: string | null;
}

/** 읽지 않은 쪽지(상단 알림) */
export async function fetchNewNotes(): Promise<Note[]> {
  return ((await request({ url: '/user/notes/messages', method: 'get', params: { viewMode: 'new' } })).list ?? []) as Note[];
}

/** 받는 사람 검색(이름 또는 아이디). 관리자는 나오지 않는다 */
export async function searchRecipients(keyword: string): Promise<Recipient[]> {
  return ((await request({ url: '/user/users', method: 'get', params: { searchValue: keyword } })).list ?? []) as Recipient[];
}

export interface SendNoteForm {
  noteTitle: string;
  noteCont: string;
  recipients: Recipient[];
}

/** 쪽지 보내기. 받는 사람은 viewid 를 ';;' 로 이어 보낸다(기존 규칙) */
export async function sendNote(form: SendNoteForm): Promise<void> {
  await request({
    url: '/user/notes',
    method: 'post',
    data: toForm({ noteTitle: form.noteTitle, noteCont: form.noteCont, recvId: form.recipients.map((item) => item.viewid).join(';;') }),
  });
}
