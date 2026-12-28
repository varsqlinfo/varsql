import type { Account } from './support';
import { beforeAll, describe, expect, it } from 'vitest';
import * as noteApis from '@/common/notes/apis';
import { ResultCode } from '@/http/api-result';
import * as mainApis from '@/pages/user/main/apis';
import * as prefApis from '@/pages/user/preferences/apis';
import * as qnaApis from '@/pages/user/qna/apis';
import { failure, isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track } from './support';

const main = track('pages/user/main/apis', mainApis);
const pref = track('pages/user/preferences/apis', prefApis);
const notes = track('common/notes/apis', noteApis);
const qna = track('pages/user/qna/apis', qnaApis);
const tag = runTag();
const state = () => readState();

beforeAll(async () => {
  const me = await loginAs('user');
  expect(me.topAuthority).toBe('USER');
});

describe('사용자: 메인(접속 DB / 탭)', () => {
  it('쓸 수 있는 DB 목록, 탭 추가 / 보기 / 옮기기 / 닫기', async () => {
    const connections = await main.fetchConnections();
    const conuids = connections.map((item) => item.conuid);
    expect(connections.length).toBeGreaterThanOrEqual(2);
    expect(connections[0]).toEqual(expect.objectContaining({ conuid: expect.any(String), type: expect.any(String), name: expect.any(String) }));
    const testdb = connections.find((item) => item.name.toLowerCase().includes('test'))!;
    const itdb = connections.find((item) => item.name.startsWith(tag))!;
    expect(testdb && itdb, '그룹으로 받은 DB 두 개').toBeTruthy();
    saveState({ userConuid: testdb.conuid, userItConuid: itdb.conuid });
    note('pages/user/main/apis#fetchConnections', 'normal', '그룹으로 받은 DB 가 목록에 있다(conuid 는 사용자별 값)', true, `${conuids.length}건`);

    await main.saveConnectionTab(testdb.conuid, 'add');
    await main.saveConnectionTab(itdb.conuid, 'add', { prevConuid: testdb.conuid });
    let tabs = await main.fetchConnectionTabs();
    expect(tabs.map((item) => item.conuid)).toEqual(expect.arrayContaining([testdb.conuid, itdb.conuid]));
    await main.saveConnectionTab(itdb.conuid, 'view');
    tabs = await main.fetchConnectionTabs();
    expect(tabs.find((item) => item.conuid === itdb.conuid)?.viewYn).toBe(true);
    await main.saveConnectionTab(itdb.conuid, 'moveTab', main.moveTabParams([itdb.conuid, testdb.conuid], itdb.conuid));
    await main.saveConnectionTab(itdb.conuid, 'del');
    tabs = await main.fetchConnectionTabs();
    expect(tabs.some((item) => item.conuid === itdb.conuid)).toBe(false);
    expect(tabs.some((item) => item.conuid === testdb.conuid)).toBe(true);
    note('pages/user/main/apis#saveConnectionTab', 'crud', '탭 add → view(viewYn true) → moveTab → del → 목록에 없음', true);

    const bad = await outcome(() => main.saveConnectionTab('no-such-conuid', 'add'));
    note('pages/user/main/apis#saveConnectionTab', 'error', '없는 conuid 로 탭 추가', !bad.ok, bad.ok ? '성공으로 응답' : `resultCode ${bad.error.resultCode}`);
  });
});

describe('사용자: 환경설정', () => {
  it('내 정보 읽기 / 저장, DB 목록', async () => {
    const account = state().user as Account;
    const profile = await pref.fetchProfile();
    expect(profile).toMatchObject({ uid: account.id, uemail: account.email });
    await pref.saveProfile({ uemail: account.email, uname: account.name, orgNm: '연동테스트', deptNm: `${tag} 부서`, mobileNo: '010-0000-0000', telNo: '', empNo: 'IT001', lang: 'ko', description: '연동 테스트로 고친 정보' });
    const saved = await pref.fetchProfile();
    expect(saved).toMatchObject({ deptNm: `${tag} 부서`, empNo: 'IT001', description: '연동 테스트로 고친 정보', lang: 'ko' });
    note('pages/user/preferences/apis#saveProfile', 'crud', '저장한 값이 다시 읽은 값과 같다', true);
    const invalid = await outcome(() => pref.saveProfile({ uemail: account.email, uname: '', orgNm: null, deptNm: null, mobileNo: null, telNo: null, empNo: null, lang: null, description: null }));
    note('pages/user/preferences/apis#saveProfile', 'validation', '이름 없음', !invalid.ok, invalid.ok ? '저장됨' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    if (invalid.ok) await pref.saveProfile({ uemail: account.email, uname: account.name, orgNm: '연동테스트', deptNm: `${tag} 부서`, mobileNo: '010-0000-0000', telNo: '', empNo: 'IT001', lang: 'ko', description: '연동 테스트로 고친 정보' });
    const long = await outcome(() => pref.saveProfile({ uemail: account.email, uname: 'n'.repeat(400), orgNm: null, deptNm: null, mobileNo: null, telNo: null, empNo: null, lang: null, description: null }));
    note('pages/user/preferences/apis#saveProfile', 'validation', '이름 400자', !long.ok, long.ok ? '저장됨' : `resultCode ${long.error.resultCode}`);
    if (long.ok) await pref.saveProfile({ uemail: account.email, uname: account.name, orgNm: '연동테스트', deptNm: `${tag} 부서`, mobileNo: '010-0000-0000', telNo: '', empNo: 'IT001', lang: 'ko', description: '연동 테스트로 고친 정보' });

    const databases = await pref.fetchDatabases();
    expect(databases.length).toBeGreaterThanOrEqual(2);
    expect(databases[0]).toEqual(expect.objectContaining({ vconnid: expect.any(String), name: expect.any(String) }));
    saveState({ userPrefDb: databases.find((item) => item.name.toLowerCase().includes('test'))?.vconnid });
  });

  it('비밀번호 바꾸기: 틀린 현재 비밀번호 / 확인 불일치 / 정상', async () => {
    const account = state().user as Account;
    const wrong = await failure(() => pref.changePassword({ currPw: 'wrong-password-1', upw: 'Newpass123x', confirmUpw: 'Newpass123x' }));
    note('pages/user/preferences/apis#changePassword', 'auth', '틀린 현재 비밀번호', true, `resultCode ${wrong.resultCode}, item ${JSON.stringify(wrong.body?.item)}`);
    const mismatch = await failure(() => pref.changePassword({ currPw: account.pw, upw: 'Newpass123x', confirmUpw: 'Other123y' }));
    note('pages/user/preferences/apis#changePassword', 'validation', '확인 비밀번호 불일치', true, `resultCode ${mismatch.resultCode}, item ${JSON.stringify(mismatch.body?.item)}`);
    const empty = await failure(() => pref.changePassword({ currPw: '', upw: '', confirmUpw: '' }));
    expect(empty.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    const next = `${account.pw}n`;
    await pref.changePassword({ currPw: account.pw, upw: next, confirmUpw: next });
    saveState({ user: { ...account, pw: next } });
    // 새 비밀번호로 다시 로그인된다
    const { logout } = await import('@/pages/login/apis');
    await logout();
    expect((await loginAs('user')).uid).toBe(account.id);
    note('pages/user/preferences/apis#changePassword', 'crud', '바꾼 비밀번호로 다시 로그인', true);
  });
});

describe('사용자: 쪽지', () => {
  it('받는 사람 찾기, 보내기, 보낸 / 받은 쪽지, 읽음, 답장, 삭제', async () => {
    const account = state().user as Account;
    const managerAccount = state().manager as Account;
    const me = (await notes.searchRecipients(account.id)).find((item) => item.uid === account.id);
    const managerUser = (await notes.searchRecipients(managerAccount.id)).find((item) => item.uid === managerAccount.id);
    expect(managerUser, '받는 사람 검색에 매니저').toBeTruthy();
    const recipients = [managerUser!, ...(me ? [me] : [])];
    const title = `${tag} 쪽지 ${Date.now()}`;
    await notes.sendNote({ noteTitle: title, noteCont: '연동 테스트 쪽지 내용', recipients });
    const sent = await pref.fetchNotes('send', search(title));
    expect(isPagination(sent.pagination)).toBe(true);
    const mine = sent.list.find((item) => item.noteTitle === title);
    expect(mine, '보낸 쪽지 목록').toBeTruthy();
    expect(mine!.noteCont).toBe('연동 테스트 쪽지 내용');
    note('common/notes/apis#sendNote', 'crud', '보낸 쪽지가 보낸 쪽지함에 있다', true, `받는 사람 ${recipients.length}명, recvUsers ${JSON.stringify(mine!.recvUsers)}`);

    if (me) {
      const fresh = await notes.fetchNewNotes();
      expect(fresh.some((item) => item.noteTitle === title)).toBe(true);
      const received = (await pref.fetchNotes('recv', search(title))).list.find((item) => item.noteTitle === title)!;
      expect(received.viewDt).toBeFalsy();
      await pref.markNoteViewed(received.noteId);
      expect((await pref.fetchNotes('recv', search(title))).list.find((item) => item.noteId === received.noteId)?.viewDt).toBeTruthy();
      expect((await notes.fetchNewNotes()).some((item) => item.noteId === received.noteId)).toBe(false);
      await pref.replyNote(received, '연동 테스트 답장');
      const replies = await pref.fetchNoteReplies(received.noteId);
      expect(replies.some((item) => item.noteCont === '연동 테스트 답장')).toBe(true);
      note('pages/user/preferences/apis#replyNote', 'crud', '받은 쪽지 읽음(viewDt) → 새 쪽지에서 빠짐 → 답장이 답장 목록에 있다', true);
    } else {
      note('common/notes/apis#searchRecipients', 'normal', '받는 사람 검색에 자신은 나오지 않는다', true);
    }

    // 삭제는 따로 보낸 것으로
    const delTitle = `${tag} 삭제용 ${Date.now()}`;
    await notes.sendNote({ noteTitle: delTitle, noteCont: '삭제 확인용', recipients: [managerUser!] });
    const del = (await pref.fetchNotes('send', search(delTitle))).list.find((item) => item.noteTitle === delTitle)!;
    await pref.deleteNotes('send', [del.noteId]);
    expect((await pref.fetchNotes('send', search(delTitle))).list.length).toBe(0);
    note('pages/user/preferences/apis#deleteNotes', 'crud', '보낸 쪽지 삭제 → 보낸 쪽지함에 없음', true);

    const invalid = await outcome(() => notes.sendNote({ noteTitle: '', noteCont: '', recipients: [] }));
    note('common/notes/apis#sendNote', 'validation', '제목 / 내용 / 받는 사람 없음', !invalid.ok, invalid.ok ? '보내짐' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    const noneReplies = await outcome(() => pref.fetchNoteReplies('no-such-note'));
    note('pages/user/preferences/apis#fetchNoteReplies', 'error', '없는 쪽지 id', true, noneReplies.ok ? `목록 ${noneReplies.value.length}건` : `resultCode ${noneReplies.error.resultCode}`);
    const history = await outcome(() => pref.fetchBatchHistory(999999));
    note('pages/user/preferences/apis#fetchBatchHistory', 'error', '없는 실행 이력 번호', true, history.ok ? `item ${JSON.stringify(history.value)}` : `resultCode ${history.error.resultCode}`);
  });
});

describe('사용자: Q&A', () => {
  it('질문 등록 / 목록 / 수정 / 삭제 / 검증', async () => {
    const title = `${tag} 질문`;
    let item = (await qna.fetchQnaList('user', search(title))).list.find((row) => row.title === title);
    if (!item) {
      await qna.createQna('user', { title, question: '연동 테스트 질문입니다.' });
      item = (await qna.fetchQnaList('user', search(title))).list.find((row) => row.title === title);
    }
    expect(item, '등록한 질문').toBeTruthy();
    saveState({ qnaTitle: title, qnaId: item!.qnaid });
    const list = await qna.fetchQnaList('user', Q);
    expect(isPagination(list.pagination)).toBe(true);
    if (!item!.answer) {
      await qna.updateQna('user', item!.qnaid, { title, question: '연동 테스트 질문입니다.(수정)' });
      expect((await qna.fetchQnaList('user', search(title))).list.find((row) => row.qnaid === item!.qnaid)?.question).toBe('연동 테스트 질문입니다.(수정)');
    }
    const editTitle = `${tag} 수정질문`;
    if (!(await qna.fetchQnaList('user', search(editTitle))).list.some((row) => row.title === editTitle)) await qna.createQna('user', { title: editTitle, question: '처음 질문' });
    const edit = (await qna.fetchQnaList('user', search(editTitle))).list.find((row) => row.title === editTitle)!;
    await qna.updateQna('user', edit.qnaid, { title: editTitle, question: `고친 질문 ${tag}` });
    expect((await qna.fetchQnaList('user', search(editTitle))).list.find((row) => row.qnaid === edit.qnaid)?.question).toBe(`고친 질문 ${tag}`);
    const delTitle = `${tag} 삭제질문 ${Date.now()}`;
    await qna.createQna('user', { title: delTitle, question: '삭제 확인용' });
    const del = (await qna.fetchQnaList('user', search(delTitle))).list.find((row) => row.title === delTitle)!;
    await qna.deleteQna('user', del.qnaid);
    expect((await qna.fetchQnaList('user', search(delTitle))).list.length).toBe(0);
    note('pages/user/qna/apis#createQna', 'crud', '등록 → 목록 → 수정 → (다른 건) 삭제 → 목록에 없음', true);

    const invalid = await failure(() => qna.createQna('user', { title: '', question: '' }));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/user/qna/apis#createQna', 'validation', '제목 / 질문 없음 → 422', true, `item ${JSON.stringify(invalid.body?.item)}`);
    const none = await outcome(() => qna.updateQna('user', 'no-such-qna', { title: 'x', question: 'y' }));
    note('pages/user/qna/apis#updateQna', 'error', '없는 질문 수정', !none.ok, none.ok ? '성공으로 응답' : `resultCode ${none.error.resultCode}`);
    const guestScope = await failure(() => qna.fetchQnaList('guest', Q));
    expect(guestScope.resultCode).toBe(ResultCode.FORBIDDEN);
    note('pages/user/qna/apis#fetchQnaList', 'auth', 'USER 계정으로 /api/guest/qna → 403', true);
  });
});

describe('사용자: 권한', () => {
  it('USER 는 매니저 / 관리자 API 를 쓸 수 없다', async () => {
    const managerApis = await import('@/pages/manager/apis');
    const adminApis = await import('@/pages/admin/apis');
    expect((await failure(() => managerApis.fetchUsers(Q))).resultCode).toBe(ResultCode.FORBIDDEN);
    expect((await failure(() => adminApis.fetchDatabases(Q))).resultCode).toBe(ResultCode.FORBIDDEN);
    note('pages/manager/apis#fetchUsers', 'auth', 'USER 계정으로 /api/manager/**, /api/admin/** → 403', true);
  });
});
