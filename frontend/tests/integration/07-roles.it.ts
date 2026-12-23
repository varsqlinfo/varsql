import type { Account } from './support';
import { describe, expect, it } from 'vitest';
import { BoardApi } from '@/common/board/apis';
import { ResultCode } from '@/http/api-result';
import { rawRequest } from '@/http/axios';
import * as adminApis from '@/pages/admin/apis';
import * as loginApis from '@/pages/login/apis';
import * as managerApis from '@/pages/manager/apis';
import * as mainApis from '@/pages/user/main/apis';
import * as qnaApis from '@/pages/user/qna/apis';
import { failure, isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track, trackInstance } from './support';

const manager = track('pages/manager/apis', managerApis);
const admin = track('pages/admin/apis', adminApis);
const qna = track('pages/user/qna/apis', qnaApis);
const main = track('pages/user/main/apis', mainApis);
const login = track('pages/login/apis', loginApis);
const tag = runTag();
const state = () => readState();

/** 화면이 주소로 바로 여는 내려받기(GET) */
async function download(url: string) {
  const response = await rawRequest<Blob>({ url, method: 'get', baseURL: '', responseType: 'blob', validateStatus: () => true });
  return { status: response.status, size: (response.data as Blob)?.size ?? 0, type: String(response.headers['content-type'] ?? '') };
}

describe('매니저: Q&A 답변 / 게시판 / 백업 파일', () => {
  it('사용자 질문에 답변한다', async () => {
    await loginAs('manager');
    const title = String(state().qnaTitle);
    const all = await manager.fetchQnaList(search(title), 'ALL');
    expect(isPagination(all.pagination)).toBe(true);
    const item = all.list.find((row) => row.qnaid === state().qnaId);
    expect(item, '사용자가 올린 질문이 매니저 목록에 있다').toBeTruthy();
    await manager.answerQna(item!, `연동 테스트 답변 (${tag})`);
    const answered = (await manager.fetchQnaList(search(title), 'Y')).list.find((row) => row.qnaid === item!.qnaid);
    expect(answered?.answer).toContain('연동 테스트 답변');
    expect((await manager.fetchQnaList(search(title), 'N')).list.some((row) => row.qnaid === item!.qnaid)).toBe(false);
    note('pages/manager/apis#answerQna', 'crud', '답변 → 답변 있음(Y) 목록에 있고 없음(N) 목록에는 없다', true, `answerYn ${String(answered?.answerYn)}, regInfo ${JSON.stringify(answered?.regInfo ?? null).slice(0, 60)}`);
    const none = await outcome(() => manager.answerQna({ qnaid: 'no-such-qna', title: 'x', question: 'y' }, 'z'));
    note('pages/manager/apis#answerQna', 'error', '없는 질문에 답변', !none.ok, none.ok ? '성공으로 응답' : `resultCode ${none.error.resultCode}`);
    const empty = await outcome(() => manager.answerQna(item!, ''));
    note('pages/manager/apis#answerQna', 'validation', '빈 답변', !empty.ok, empty.ok ? '저장됨' : `resultCode ${empty.error.resultCode}`);
    if (empty.ok) await manager.answerQna(item!, `연동 테스트 답변 (${tag})`);
  });

  it('매니저 게시판: 글 / 댓글 / 삭제', async () => {
    const vconnid = String(state().testdb);
    const board = trackInstance('common/board/apis#BoardApi(manager)', new BoardApi(`/manager/boards/${vconnid}/articles`, vconnid));
    const list = await board.list(Q);
    expect(isPagination(list.pagination)).toBe(true);
    const userArticle = list.list.find((item) => item.articleId === state().articleId);
    note('common/board/apis#BoardApi(manager).list', 'normal', '사용자가 작업 화면에서 쓴 글이 매니저 게시판에 보인다', Boolean(userArticle), `${list.pagination?.totalCount}건`);
    const title = `${tag} 매니저 공지`;
    let article = (await board.list(search(title))).list.find((item) => item.title === title);
    if (!article) {
      await board.save({ title, contents: '<p>매니저가 쓴 공지</p>', noticeYn: 'Y' }, [new File(['매니저 첨부'], `${tag}-manager.txt`, { type: 'text/plain' })], []);
      article = (await board.list(search(title))).list.find((item) => item.title === title);
    }
    expect(article, '매니저가 쓴 글').toBeTruthy();
    const detail = await board.detail(article!.articleId);
    expect(detail.contents).toContain('매니저가 쓴 공지');
    note('common/board/apis#BoardApi(manager).save', 'crud', '공지 저장 → 상세', true, `noticeYn ${String(detail.noticeYn)}, 파일 ${detail.fileList.length}개`);
    if (detail.fileList.length > 0) {
      const file = await download(`/varsql/api${board.fileUrl(article!.articleId, detail.fileList[0].fileId)}`.replace('/varsql/api/varsql/api', '/varsql/api'));
      note('common/board/apis#BoardApi(manager).fileUrl', 'normal', '첨부 내려받기 GET', file.status === 200 && file.size > 0, `http ${file.status}, ${file.size} bytes`);
    }
    await board.save({ articleId: article!.articleId, title, contents: `<p>매니저가 쓴 공지 (${tag} 수정)</p>`, noticeYn: 'Y' }, [], []);
    expect((await board.detail(article!.articleId)).contents).toContain('수정');
    await board.saveComment(article!.articleId, '매니저 댓글');
    const comments = await board.comments(article!.articleId);
    expect(comments.some((item) => item.contents === '매니저 댓글')).toBe(true);
    const extra = comments.filter((item) => item.contents === '매니저 댓글');
    if (extra.length > 1) await board.removeComment(article!.articleId, extra[extra.length - 1].commentId);
    // 매니저는 사용자가 쓴 글의 댓글도 달 수 있다
    if (userArticle) {
      const reply = await outcome(() => board.saveComment(userArticle.articleId, `매니저 확인 ${Date.now()}`));
      note('common/board/apis#BoardApi(manager).saveComment', 'normal', '사용자 글에 매니저가 댓글', reply.ok, reply.ok ? '' : `resultCode ${reply.error.resultCode}`);
    }
    await board.save({ title: `${tag} 매니저 삭제용 ${Date.now()}`, contents: '<p>삭제 확인용</p>', noticeYn: 'N' }, [], []);
    const del = (await board.list(search(`${tag} 매니저 삭제용`))).list[0];
    await board.remove(del.articleId);
    expect((await board.list(search(`${tag} 매니저 삭제용`))).list.some((item) => item.articleId === del.articleId)).toBe(false);
    note('common/board/apis#BoardApi(manager).remove', 'crud', '글 삭제 → 목록에 없음', true);
    const other = await outcome(() => new BoardApi('/manager/boards/no-such-db/articles', 'no-such-db').list(Q));
    note('common/board/apis#BoardApi(manager).list', 'auth', '맡지 않은(없는) DB 의 게시판', !other.ok, other.ok ? `${other.value.list.length}건` : `resultCode ${other.error.resultCode}`);
  });

  it('백업 실행 이력과 백업 파일 내려받기', async () => {
    const jobs = (state().jobs ?? {}) as Record<string, string>;
    for (const kind of ['data-backups', 'ddl-backups', 'task-jobs']) {
      if (!jobs[kind]) continue;
      const history = await manager.fetchJobHistory(jobs[kind], Q);
      const first = history.list[0] as unknown as Record<string, unknown> | undefined;
      note('pages/manager/apis#fetchJobHistory', 'normal', `${kind} 실행 이력`, isPagination(history.pagination), `${history.pagination?.totalCount}건 ${JSON.stringify(first ?? {}).slice(0, 120)}`);
      if (first?.histSeq !== undefined && kind !== 'task-jobs') {
        const file = await download(`/varsql/api/manager/backup-files/${String(first.histSeq)}/download`);
        note('GET /api/manager/backup-files/{histSeq}/download', 'normal', `${kind} 백업 파일 내려받기`, file.status === 200 && file.size > 0, `http ${file.status}, ${file.size} bytes, ${file.type}`);
      }
    }
    const none = await download('/varsql/api/manager/backup-files/999999999/download');
    note('GET /api/manager/backup-files/{histSeq}/download', 'error', '없는 이력 번호', none.status !== 200 || none.type.includes('json'), `http ${none.status}, ${none.type}, ${none.size} bytes`);
  });
});

describe('관리자: 드라이버 파일 내려받기', () => {
  it('등록한 드라이버 파일을 받는다', async () => {
    await loginAs('admin');
    const drivers = await admin.fetchDrivers(search('', 100));
    let checked = false;
    for (const driver of drivers.list) {
      const detail = await outcome(() => admin.fetchDriver(driver.driverProviderId));
      const fileList = detail.ok ? (((detail.value as unknown as Record<string, unknown>).fileList ?? []) as { fileId: string }[]) : [];
      if (fileList.length === 0) continue;
      const file = await download(`/varsql/api/admin/driver-files/${encodeURIComponent(fileList[0].fileId)}/download`);
      note('GET /api/admin/driver-files/{fileId}/download', 'normal', '드라이버 jar 내려받기', file.status === 200 && file.size > 0, `http ${file.status}, ${file.size} bytes`);
      checked = true;
      break;
    }
    if (!checked) note('GET /api/admin/driver-files/{fileId}/download', 'normal', '드라이버 jar 내려받기', false, '파일이 딸린 드라이버가 없어 실행하지 못함');
    const none = await download('/varsql/api/admin/driver-files/no-such-file/download');
    note('GET /api/admin/driver-files/{fileId}/download', 'error', '없는 파일 id', none.status !== 200 || none.type.includes('json'), `http ${none.status}, ${none.type}`);
  });
});

describe('권한: GUEST / 차단 / 로그인 안 함', () => {
  it('GUEST: Q&A 만 쓸 수 있다', async () => {
    const me = await loginAs('guest');
    expect(me.topAuthority).toBe('GUEST');
    const title = `${tag} 손님 질문`;
    if (!(await qna.fetchQnaList('guest', search(title))).list.some((item) => item.title === title)) {
      await qna.createQna('guest', { title, question: '승인 전 사용자의 질문입니다.' });
    }
    const list = await qna.fetchQnaList('guest', search(title));
    expect(isPagination(list.pagination)).toBe(true);
    const item = list.list.find((row) => row.title === title)!;
    expect(item).toBeTruthy();
    await qna.updateQna('guest', item.qnaid, { title, question: '승인 전 사용자의 질문입니다.(수정)' });
    const delTitle = `${tag} 손님 삭제 ${Date.now()}`;
    await qna.createQna('guest', { title: delTitle, question: '삭제 확인용' });
    const del = (await qna.fetchQnaList('guest', search(delTitle))).list.find((row) => row.title === delTitle)!;
    await qna.deleteQna('guest', del.qnaid);
    expect((await qna.fetchQnaList('guest', search(delTitle))).list.length).toBe(0);
    note('pages/user/qna/apis#createQna', 'crud', 'GUEST 범위(/api/guest/qna): 등록 → 수정 → (다른 건) 삭제', true);
    // 다른 사람(USER)의 질문은 고칠 수 없다
    const others = await outcome(() => qna.updateQna('guest', String(state().qnaId), { title: 'x', question: 'y' }));
    note('pages/user/qna/apis#updateQna', 'auth', '다른 사용자의 질문을 GUEST 가 수정', !others.ok, others.ok ? '성공으로 응답' : `resultCode ${others.error.resultCode}`);

    const checks: [string, () => Promise<unknown>][] = [
      ['/api/user/** (접속 DB 목록)', () => main.fetchConnections()],
      ['/api/user/qna', () => qna.fetchQnaList('user', Q)],
      ['/api/manager/**', () => manager.fetchUsers(Q)],
      ['/api/admin/**', () => admin.fetchDatabases(Q)],
      ['/api/databases/** (작업 화면)', async () => (await import('@/pages/database/workspace/apis')).fetchWorkspace(String(state().userConuid))],
    ];
    for (const [label, run] of checks) {
      const denied = await failure(run);
      expect(denied.resultCode, label).toBe(ResultCode.FORBIDDEN);
      note('권한', 'auth', `GUEST → ${label} : 403`, true, `http ${denied.httpStatus}`);
    }
  });

  it('차단된 사용자는 로그인할 수 없다', async () => {
    await login.logout();
    await login.fetchMe().catch(() => undefined);
    const blocked = state().blocked as Account;
    const result = await outcome(() => login.login({ uid: blocked.id, password: blocked.pw }));
    note('pages/login/apis#login', 'auth', '차단된 계정으로 로그인(매니저가 비밀번호도 초기화함)', !result.ok, result.ok ? '로그인됨' : `http ${result.error.httpStatus}, resultCode ${result.error.resultCode}, ${result.error.message.slice(0, 60)}`);
    expect(result.ok).toBe(false);
  });

  it('로그인하지 않으면 모든 영역이 401', async () => {
    await login.logout().catch(() => undefined);
    const checks: [string, () => Promise<unknown>][] = [
      ['/api/user/**', () => main.fetchConnections()],
      ['/api/manager/**', () => manager.fetchUsers(Q)],
      ['/api/admin/**', () => admin.fetchDatabases(Q)],
      ['/api/guest/**', () => qna.fetchQnaList('guest', Q)],
      ['/api/databases/**', async () => (await import('@/pages/database/workspace/apis')).fetchWorkspace('x')],
    ];
    for (const [label, run] of checks) {
      const denied = await failure(run);
      expect(denied.resultCode, label).toBe(ResultCode.LOGIN_INVALID);
      expect(denied.isAuthError).toBe(true);
      note('권한', 'auth', `로그인 안 함 → ${label} : 401`, true, `http ${denied.httpStatus}`);
    }
    const file = await download('/varsql/api/files/no-such-file/download');
    note('GET /api/files/{fileId}/download', 'auth', '로그인 안 하고 파일 내려받기', file.status === 401 || file.type.includes('json') || file.type.includes('html'), `http ${file.status}, ${file.type}`);
    saveState({ rolesChecked: true });
  });
});
