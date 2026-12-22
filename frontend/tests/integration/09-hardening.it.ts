import type { Account } from './support';
import { describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import * as adminApis from '@/pages/admin/apis';
import * as wsApis from '@/pages/database/workspace/apis';
import * as toolApis from '@/pages/database/workspace/apis/tools';
import * as fileApis from '@/pages/database/workspace/sqlFileApis';
import * as joinApis from '@/pages/join/apis';
import * as loginApis from '@/pages/login/apis';
import * as managerApis from '@/pages/manager/apis';
import { parseMigSource, parseMigTarget } from '@/pages/manager/logic';
import * as mainApis from '@/pages/user/main/apis';
import * as prefApis from '@/pages/user/preferences/apis';
import { failure, isPagination, loginAs, note, Q, readState, runTag, search, track } from './support';

/*
 * 1차 전수 테스트에서 "문제(Validation / 오류 처리)"로 남겼던 항목이 고쳐졌는지 확인한다.
 * 검증 오류는 422(DATA_NOT_VALID) + body.item(항목 이름), 없는 대상은 404(NOT_FOUND), 중복은 409.
 */
const admin = track('pages/admin/apis', adminApis);
const manager = track('pages/manager/apis', managerApis);
const join = track('pages/join/apis', joinApis);
const login = track('pages/login/apis', loginApis);
const ws = track('pages/database/workspace/apis', wsApis);
const tools = track('pages/database/workspace/apis/tools', toolApis);
const files = track('pages/database/workspace/sqlFileApis', fileApis);
const pref = track('pages/user/preferences/apis', prefApis);
const tag = runTag();
const state = () => readState();
const uid = () => `it${Date.now()}${Math.floor(Math.random() * 1000)}`;

function fixed(api: string, title: string, code: number, item?: unknown) {
  note(api, 'fixed', title, true, `resultCode ${code}${item === undefined ? '' : `, item ${JSON.stringify(item)}`}`);
}

describe('고친 항목: 가입', () => {
  it('같은 이메일로 가입하면 409 + item uemail', async () => {
    await login.logout().catch(() => undefined);
    await login.fetchMe().catch(() => undefined);
    const user = state().user as Account;
    const error = await failure(() => join.join({ uid: `itdm${Date.now()}`, uname: '중복 이메일', uemail: user.email, upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    expect(error.resultCode).toBe(ResultCode.DUPLICATES);
    expect(error.body?.item).toBe('uemail');
    fixed('pages/join/apis#join', '같은 이메일로 가입 → 409', error.resultCode, error.body?.item);
    const dupId = await failure(() => join.join({ uid: user.id, uname: '중복 아이디', uemail: `nodup${Date.now()}@example.com`, upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    expect(dupId.resultCode).toBe(ResultCode.DUPLICATES);
    expect(dupId.body?.item).toBe('uid');
  });
});

describe('고친 항목: 관리자', () => {
  it('DB 연결: 비밀번호 확인 불일치 422, 없는 id 404, 틀린 비밀번호 422', async () => {
    await loginAs('admin');
    const base = await admin.fetchDatabase(String(state().itdb));
    const mismatch = await failure(() => admin.saveDatabase({ ...admin.newDatabaseForm(), vname: `${tag}-mismatch-${Date.now()}`, vdriver: base.vdriver, vdbversion: base.vdbversion, urlDirectYn: 'Y', vurl: base.vurl, vid: 'sa', vpw: 'itdb-Pw1', confirmPw: 'other' }));
    expect(mismatch.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect(mismatch.body?.item).toBe('confirmPw');
    expect((await admin.fetchDatabases(search(`${tag}-mismatch`))).list.length).toBe(0);
    fixed('pages/admin/apis#saveDatabase', '비밀번호 확인 불일치 → 422, 저장 안 됨', mismatch.resultCode, mismatch.body?.item);
    // 비밀번호를 바꾸지 않는 수정(둘 다 빈 값)은 그대로 된다
    await admin.saveDatabase({ ...base, vpw: '', confirmPw: '' });

    const noDetail = await failure(() => admin.fetchDatabase('no-such-db'));
    expect(noDetail.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/admin/apis#fetchDatabase', '없는 id 상세 → 404', noDetail.resultCode);
    const noDelete = await failure(() => admin.deleteDatabase('no-such-db'));
    expect(noDelete.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/admin/apis#deleteDatabase', '없는 id 삭제 → 404', noDelete.resultCode);
    const wrongPw = await failure(() => admin.viewDatabasePassword(String(state().itdb), 'wrong-password-1'));
    expect(wrongPw.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    fixed('pages/admin/apis#viewDatabasePassword', '틀린 내 비밀번호 → 422', wrongPw.resultCode, wrongPw.body?.item);
    const noRole = await failure(() => admin.updateManagerRole('no-such-viewid', 'add'));
    expect(noRole.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/admin/apis#updateManagerRole', '없는 사용자 → 404', noRole.resultCode);
  });
});

describe('고친 항목: 매니저', () => {
  it('사용자 / 용어집 / Q&A / 통계 / 객체 종류 / Mig Task / 스케줄', async () => {
    await loginAs('manager');
    const noBlock = await failure(() => manager.blockUser('no-such-viewid', 'Y'));
    expect(noBlock.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/manager/apis#blockUser', '없는 사용자 차단 → 404', noBlock.resultCode);
    const noUser = await failure(() => manager.fetchUserDetail('no-such-viewid'));
    expect(noUser.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/manager/apis#fetchUserDetail', '없는 사용자 상세 → 404', noUser.resultCode);
    const noWord = await failure(() => manager.deleteGlossary(999999999));
    expect(noWord.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/manager/apis#deleteGlossary', '없는 용어 삭제 → 404', noWord.resultCode);

    const qna = (await manager.fetchQnaList(search(String(state().qnaTitle)), 'ALL')).list.find((row) => row.qnaid === state().qnaId)!;
    const emptyAnswer = await failure(() => manager.answerQna(qna, '  '));
    expect(emptyAnswer.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect(emptyAnswer.body?.item).toBe('answer');
    expect((await manager.fetchQnaList(search(String(state().qnaTitle)), 'Y')).list.find((row) => row.qnaid === qna.qnaid)?.answer).toContain('연동 테스트 답변');
    fixed('pages/manager/apis#answerQna', '빈 답변 → 422, 기존 답변 유지', emptyAnswer.resultCode, emptyAnswer.body?.item);
    const noQna = await failure(() => manager.answerQna({ qnaid: 'no-such-qna', title: 'x', question: 'y' }, 'z'));
    expect(noQna.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/manager/apis#answerQna', '없는 질문에 답변 → 404', noQna.resultCode);

    const db = String(state().testdb);
    const badDate = await failure(() => manager.fetchDateStats(db, 'not-a-date', 'not-a-date'));
    expect(badDate.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    fixed('pages/manager/apis#fetchDateStats', '날짜 형식 오류 → 422', badDate.resultCode, badDate.body?.item);
    const period = await manager.fetchStatsPeriod();
    expect(Array.isArray(await manager.fetchDateStats(db, period.startDate.slice(0, 10), period.currentDate.slice(0, 10)))).toBe(true);
    const badType = await failure(() => manager.fetchObjects(db, 'nosuchtype', ''));
    expect(badType.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    fixed('pages/manager/apis#fetchObjects', '없는 객체 종류 → 422', badType.resultCode, badType.body?.item);
    const badMeta = await failure(() => manager.fetchObjectMetadata(db, 'nosuchtype', ''));
    expect(badMeta.resultCode).toBe(ResultCode.DATA_NOT_VALID);

    // INSERT_UPDATE(2) 인데 행 키가 없으면 저장하지 않는다
    const table = String(state().testTable);
    const target = { ...parseMigTarget(null), target: table, transferType: '2', tableRowKey: [] };
    const noKey = await failure(() => manager.saveTask('data-migration', {
      taskName: `${tag}-mig-nokey-${Date.now()}`,
      useYn: 'Y',
      description: '',
      sourceVconnid: db,
      targetVconnid: String(state().itdb),
      transferType: '2',
      commitCount: 1000,
      sourceConfig: JSON.stringify({ ...parseMigSource(null), source: table }),
      targetConfig: JSON.stringify(target),
    }));
    expect(noKey.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect(noKey.body?.item).toBe('tableRowKey');
    expect((await manager.fetchTasks('data-migration', search(`${tag}-mig-nokey`))).list.length).toBe(0);
    fixed('pages/manager/apis#saveTask', 'INSERT_UPDATE 에 행 키 없음 → 422, 저장 안 됨', noKey.resultCode, noKey.body?.item);

    // 스케줄 바로 실행: 새로 저장해 스케줄러에 등록된 Job 은 실행되고, 등록되지 않은 Job 은 NPE 대신 404
    const jobName = `${tag}-run-${Date.now()}`;
    const jobData = JSON.stringify({ charset: 'utf-8', exportItems: [{ name: 'Table', contentid: 'table' }] });
    await manager.saveJob('ddl-backups', { jobName, vconnid: db, jobData, jobDescription: '바로 실행 확인용', cronExpression: '0 0 3 1 1 ? 2099' });
    const job = (await manager.fetchJobs('ddl-backups', search(jobName))).list.find((item) => item.jobName === jobName)!;
    await manager.controlJob(job.jobUid!, 'RUN');
    fixed('pages/manager/apis#controlJob', '이번 기동에서 저장한 스케줄의 RUN → 성공', 200);
    let history = await manager.fetchJobHistory(job.jobUid!, Q);
    for (let i = 0; i < 20 && history.list.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      history = await manager.fetchJobHistory(job.jobUid!, Q);
    }
    note('pages/manager/apis#fetchJobHistory', 'normal', 'RUN 뒤 실행 이력이 생긴다', history.list.length > 0, `${history.list.length}건 ${JSON.stringify(history.list[0] ?? {}).slice(0, 160)}`);
    const old = ((state().jobs ?? {}) as Record<string, string>)['ddl-backups'];
    if (old) {
      const run = await manager.controlJob(old, 'RUN').then(() => 200, (e: { resultCode: number }) => e.resultCode);
      note('pages/manager/apis#controlJob', 'fixed', '이전 기동에서 저장한(스케줄러에 없을 수 있는) 스케줄의 RUN → 200 또는 404(500 아님)', run === 200 || run === ResultCode.NOT_FOUND, `resultCode ${run}`);
      expect([200, ResultCode.NOT_FOUND]).toContain(run);
    }
  });
});

describe('고친 항목: 작업 화면 / 내 파일', () => {
  it('SQL 파일 이름, 객체 종류, 가져오기 확장자, 내보내기 실패, 용어집 페이지, 실행 이력, 엑셀 파일', async () => {
    await loginAs('user');
    const connections = await mainApis.fetchConnections();
    const db = connections.find((item) => item.name.toLowerCase().includes('test'))!.conuid;
    const itdb = connections.find((item) => item.name.startsWith(tag))!.conuid;

    const before = (await files.fetchSqlFileList(db, '')).length;
    const noTitle = await failure(() => files.createSqlFile(db, '  ', undefined));
    expect(noTitle.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect((await files.fetchSqlFileList(db, '')).length).toBe(before);
    fixed('pages/database/workspace/sqlFileApis#createSqlFile', '이름 없는 새 파일 → 422, 만들어지지 않음', noTitle.resultCode, noTitle.body?.item);

    const badType = await failure(() => ws.fetchObjects(db, 'nosuchtype'));
    expect(badType.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    fixed('pages/database/workspace/apis#fetchObjects', '없는 객체 종류 → 422', badType.resultCode, badType.body?.item);
    expect((await ws.fetchObjects(db, 'table')).length).toBeGreaterThan(0);

    const exe = await failure(() => tools.uploadImportFiles(itdb, 'sql', [new File(['x'], 'bad.exe', { type: 'application/octet-stream' })]));
    expect(exe.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    fixed('pages/database/workspace/apis/tools#uploadImportFiles', '.exe 올리기 → 422', exe.resultCode, exe.body?.item);
    const okUpload = await tools.uploadImportFiles(itdb, 'sql', [new File(['select 1;\n'], `${tag}-ok.SQL`, { type: 'text/plain' })]);
    expect(okUpload.length).toBe(1);

    const spec = await tools.fetchSpecInfo(db);
    const tables = await tools.fetchExportTables(db, spec.currentSchemaName);
    const exportBase = { schema: spec.currentSchemaName, exportType: 'json' as const, limit: 10, charset: 'UTF-8' };
    const allFail = await failure(() => tools.exportTableDataResult(db, { ...exportBase, fileName: `${tag}-allfail`, exportItems: [{ name: 'NO_SUCH_TABLE_ZZ' }] }, uid()));
    expect(allFail.resultCode).not.toBe(ResultCode.SUCCESS);
    fixed('pages/database/workspace/apis/tools#exportTableData', '모든 테이블이 실패하면 오류', allFail.resultCode);
    const partial = await tools.exportTableDataResult(db, { ...exportBase, fileName: `${tag}-partial`, exportItems: [{ name: tables[0].name }, { name: 'NO_SUCH_TABLE_ZZ' }] }, uid());
    expect(partial.fileId).toBeTruthy();
    expect(partial.failedTables).toEqual(['NO_SUCH_TABLE_ZZ']);
    fixed('pages/database/workspace/apis/tools#exportTableData', '일부만 실패하면 파일 + failedTables', 200, partial.failedTables);
    const ok = await tools.exportTableDataResult(db, { ...exportBase, fileName: `${tag}-ok`, exportItems: [{ name: tables[0].name }] }, uid());
    expect(ok.failedTables).toEqual([]);

    const glossary = await tools.searchGlossary(db, { page: 1, pageSize: 1, searchValue: '' });
    expect(isPagination(glossary.pagination)).toBe(true);
    expect(glossary.list.length).toBeLessThanOrEqual(1);
    fixed('pages/database/workspace/apis/tools#searchGlossary', 'pagination 포함, pageSize 대로', 200, glossary.pagination);

    const noHistory = await failure(() => pref.fetchBatchHistory(999999999));
    expect(noHistory.resultCode).toBe(ResultCode.NOT_FOUND);
    fixed('pages/user/preferences/apis#fetchBatchHistory', '없는 실행 이력 → 404', noHistory.resultCode);

    const exported = await pref.fetchUserFiles('export', String(state().userPrefDb), search('', 100));
    const excel = exported.list.find((item) => /\.xlsx$/i.test(item.fileName) || item.ext === 'xlsx');
    if (excel) {
      const detail = await pref.fetchUserFileDetail(excel.fileId);
      expect(detail).toMatchObject({ kind: 'text', binary: true, content: '' });
      fixed('pages/user/preferences/apis#fetchUserFileDetail', '엑셀 파일은 내용 대신 binary 표시', 200, { binary: true });
    } else {
      note('pages/user/preferences/apis#fetchUserFileDetail', 'fixed', '엑셀 파일은 내용 대신 binary 표시', false, '내보낸 엑셀 파일이 없어 확인하지 못함');
    }
  });
});
