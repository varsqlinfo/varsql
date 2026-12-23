import { beforeAll, describe, expect, it } from 'vitest';
import { BoardApi } from '@/common/board/apis';
import { ResultCode } from '@/http/api-result';
import { rawRequest } from '@/http/axios';
import * as wsApis from '@/pages/database/workspace/apis';
import * as toolApis from '@/pages/database/workspace/apis/tools';
import * as aiApis from '@/pages/database/workspace/plugins/ai/aiSql';
import * as fileApis from '@/pages/database/workspace/sqlFileApis';
import * as prefApis from '@/pages/user/preferences/apis';
import { failure, isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track, trackInstance } from './support';

const ws = track('pages/database/workspace/apis', wsApis);
const tools = track('pages/database/workspace/apis/tools', toolApis);
const files = track('pages/database/workspace/sqlFileApis', fileApis);
const ai = track('pages/database/workspace/plugins/ai/aiSql', aiApis);
const pref = track('pages/user/preferences/apis', prefApis);
const tag = runTag();
const state = () => readState();
const db = () => String(state().userConuid);
const itdb = () => String(state().userItConuid);
const uid = () => `it${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** 내려받은 파일(postDownload 가 저장하려던 Blob)을 잡는다 */
const downloads: Blob[] = [];
beforeAll(async () => {
  URL.createObjectURL = (blob: Blob) => {
    downloads.push(blob);
    return 'blob:integration-test';
  };
  URL.revokeObjectURL = () => undefined;
  HTMLAnchorElement.prototype.click = () => undefined;
  const me = await loginAs('user');
  expect(me.topAuthority).toBe('USER');
  // conuid 는 로그인할 때마다 새로 만들어진다
  const { fetchConnections } = await import('@/pages/user/main/apis');
  const connections = await fetchConnections();
  saveState({
    userConuid: connections.find((item) => item.name.toLowerCase().includes('test'))?.conuid,
    userItConuid: connections.find((item) => item.name.startsWith(tag))?.conuid,
  });
});

describe('작업 화면: 기본 정보 / 객체', () => {
  it('작업 화면 정보, 객체 종류, 객체 목록 / 컬럼 / DDL / DB 정보', async () => {
    const info = await ws.fetchWorkspace(db());
    expect(info).toMatchObject({ conuid: db() });
    expect(typeof info.limitSelectRow).toBe('number');
    expect(typeof info.maxExportCount).toBe('number');
    expect(typeof info.type).toBe('string');
    const menu = await ws.fetchServiceMenu(db());
    expect(menu.length).toBeGreaterThan(0);
    expect(menu[0]).toEqual(expect.objectContaining({ name: expect.any(String), contentid: expect.any(String) }));
    const tables = await ws.fetchObjects(db(), 'table');
    expect(tables.length).toBeGreaterThan(0);
    const table = tables[0].name;
    saveState({ wsTable: table, wsSchema: tables[0].schema ?? '' });
    expect((await ws.fetchObjects(db(), 'table', true)).length).toBe(tables.length);
    for (const item of menu) {
      const list = await outcome(() => ws.fetchObjects(db(), item.contentid));
      note('pages/database/workspace/apis#fetchObjects', 'normal', `객체 종류 ${item.contentid}`, list.ok, list.ok ? `${list.value.length}건` : `resultCode ${list.error.resultCode}`);
    }
    const columns = await ws.fetchObjectColumns(db(), 'table', table);
    expect(columns.length).toBeGreaterThan(0);
    expect(columns[0]).toEqual(expect.objectContaining({ name: expect.any(String) }));
    const ddl = await tools.fetchObjectDdl(db(), 'table', table);
    expect(ddl.toUpperCase()).toContain('CREATE');
    const dbInfo = await tools.fetchDbInfo(db());
    expect(dbInfo.length).toBeGreaterThan(0);
    expect((await tools.fetchTablesWithColumns(db(), String(state().wsSchema))).length).toBeGreaterThan(0);

    const noDb = await failure(() => ws.fetchWorkspace('no-such-conuid'));
    note('pages/database/workspace/apis#fetchWorkspace', 'error', '없는 conuid', true, `resultCode ${noDb.resultCode}, messageCode ${noDb.header.messageCode ?? ''}`);
    const noTable = await outcome(() => ws.fetchObjectColumns(db(), 'table', 'NO_SUCH_TABLE_ZZ'));
    note('pages/database/workspace/apis#fetchObjectColumns', 'error', '없는 테이블의 컬럼', true, noTable.ok ? `컬럼 ${noTable.value.length}건` : `resultCode ${noTable.error.resultCode}`);
    const noType = await outcome(() => ws.fetchObjects(db(), 'nosuchtype'));
    note('pages/database/workspace/apis#fetchObjects', 'validation', '없는 객체 종류', !noType.ok, noType.ok ? `${noType.value.length}건` : `resultCode ${noType.error.resultCode}`);
  });
});

describe('작업 화면: SQL 실행', () => {
  it('조회 / 여러 문장 / 파라미터 / 오류 / 포맷 / 실행계획 / 취소', async () => {
    const table = String(state().wsTable);
    const result = await ws.executeSql(db(), { sql: `select * from ${table}`, limit: 5, requid: uid() });
    expect(result.length).toBe(1);
    expect(result[0].column!.length).toBeGreaterThan(0);
    expect(result[0].column![0]).toEqual(expect.objectContaining({ key: expect.any(String), label: expect.any(String) }));
    expect(result[0].data!.length).toBeLessThanOrEqual(5);
    expect(typeof result[0].resultCnt).toBe('number');
    note('pages/database/workspace/apis#executeSql', 'normal', 'select → column / data / resultCnt, limit 5 이하', true, `viewType ${result[0].viewType}, resultType ${result[0].resultType}, ${result[0].data!.length}건`);

    const multi = await ws.executeSql(db(), { sql: `select 1 as a;\nselect 2 as b;`, limit: 10, requid: uid() });
    note('pages/database/workspace/apis#executeSql', 'normal', '두 문장(select 1; select 2): 첫 조회 결과에서 멈춘다(기존 동작)', multi.length === 1, `결과 ${multi.length}개: ${JSON.stringify(multi.map((item) => item.column?.map((column) => column.label)))}`);
    const withParam = await ws.executeSql(db(), { sql: 'select #{val} as v', limit: 10, requid: uid(), sqlParam: JSON.stringify({ val: 'param-test' }) });
    expect(Object.values(withParam[0].data![0])).toContain('param-test');
    note('pages/database/workspace/apis#executeSql', 'normal', '#{val} 파라미터가 값으로 들어간다', true);

    const bad = await failure(() => ws.executeSql(db(), { sql: 'select * from NO_SUCH_TABLE_ZZ', limit: 10, requid: uid() }));
    note('pages/database/workspace/apis#executeSql', 'error', '없는 테이블 조회', true, `resultCode ${bad.resultCode}, messageCode ${bad.header.messageCode ?? ''}, item ${JSON.stringify(bad.body?.item)?.slice(0, 120)}`);
    const empty = await outcome(() => ws.executeSql(db(), { sql: '', limit: 10, requid: uid() }));
    note('pages/database/workspace/apis#executeSql', 'validation', '빈 SQL', !empty.ok, empty.ok ? `결과 ${empty.value.length}개` : `resultCode ${empty.error.resultCode}`);
    const badLimit = await outcome(() => ws.executeSql(db(), { sql: 'select 1', limit: Number.NaN, requid: uid() }));
    note('pages/database/workspace/apis#executeSql', 'validation', 'limit 이 숫자가 아님', true, badLimit.ok ? `결과 ${badLimit.value.length}개` : `resultCode ${badLimit.error.resultCode}`);

    const formatted = await ws.formatSql(db(), `select a,b from ${table} where a=1`);
    expect(formatted.toLowerCase()).toContain('select');
    expect(formatted).toContain('\n');
    const plan = await outcome(() => ws.explainSql(db(), { sql: `select * from ${table}` }));
    note('pages/database/workspace/apis#explainSql', 'normal', '실행계획', plan.ok, plan.ok ? `응답 ${JSON.stringify(plan.value)?.slice(0, 100)}` : `resultCode ${plan.error.resultCode}`);
    const badPlan = await outcome(() => ws.explainSql(db(), { sql: 'select * from NO_SUCH_TABLE_ZZ' }));
    note('pages/database/workspace/apis#explainSql', 'error', '없는 테이블의 실행계획', !badPlan.ok, badPlan.ok ? '성공으로 응답' : `resultCode ${badPlan.error.resultCode}`);
    await ws.cancelSql(db(), 'no-such-request');
    note('pages/database/workspace/apis#cancelSql', 'normal', '실행 중이 아닌 요청 취소는 성공으로 답한다', true);
  });

  it('DML: 테이블 만들기 → 넣기 → 조회 → 고치기 → 조회 → 지우기 → 조회 (연동 테스트 DB)', async () => {
    const table = `IT_SAMPLE_${tag.toUpperCase()}`;
    const run = (sql: string) => ws.executeSql(itdb(), { sql, limit: 100, requid: uid() });
    const exists = (await ws.fetchObjects(itdb(), 'table', true)).some((item) => item.name.toUpperCase() === table);
    if (!exists) await run(`create table ${table} (id int primary key, name varchar(100), memo varchar(200), reg_dt timestamp default current_timestamp)`);
    await run(`delete from ${table} where id >= 900 and id < 1000`);
    await run(`merge into ${table} (id, name, memo) key(id) values (1, '연동 테스트 1', '남기는 데이터')`);
    await run(`merge into ${table} (id, name, memo) key(id) values (2, '연동 테스트 2', '남기는 데이터')`);
    const inserted = await run(`insert into ${table} (id, name, memo) values (900, '삭제 확인용', 'x')`);
    expect(inserted[0].resultCnt).toBe(1);
    const read = async (id: number) => (await run(`select * from ${table} where id = ${id}`))[0].data ?? [];
    expect((await read(900)).length).toBe(1);
    const updated = await run(`update ${table} set name = '고친 이름' where id = 900`);
    expect(updated[0].resultCnt).toBe(1);
    expect(Object.values((await read(900))[0])).toContain('고친 이름');
    const deleted = await run(`delete from ${table} where id = 900`);
    expect(deleted[0].resultCnt).toBe(1);
    expect((await read(900)).length).toBe(0);
    expect((await read(1)).length).toBe(1);
    saveState({ itTable: table });
    note('pages/database/workspace/apis#executeSql', 'crud', 'insert → select → update → select → delete → select 로 값 확인(1, 2번 행은 남김)', true, table);
    const dup = await failure(() => run(`insert into ${table} (id, name) values (1, '중복')`));
    note('pages/database/workspace/apis#executeSql', 'error', '기본 키 중복 insert', true, `resultCode ${dup.resultCode}`);
  });
});

describe('작업 화면: SQL 파일 / 탭', () => {
  it('파일 만들기 / 내용 저장 / 이름 바꾸기 / 탭 / 모두 저장 / 삭제', async () => {
    const title = `${tag}-sql-file`;
    let list = await files.fetchSqlFileList(db(), title);
    let sqlId = list.find((item) => item.sqlTitle === title)?.sqlId;
    if (!sqlId) sqlId = await files.createSqlFile(db(), title, undefined);
    await files.closeSqlTab(db(), sqlId, 'delTab-all', 0);
    await files.addSqlTab(db(), sqlId, undefined);
    expect(typeof sqlId).toBe('string');
    saveState({ sqlFileId: sqlId });
    await files.saveSqlContent(db(), sqlId, `select * from ${String(state().wsTable)}`, { lineNumber: 1, column: 5 }, '{"a":"1"}');
    const detail = await files.fetchSqlFileDetail(db(), sqlId);
    expect(detail).toMatchObject({ sqlId, sqlTitle: title, sqlCont: `select * from ${String(state().wsTable)}`, sqlParam: '{"a":"1"}' });
    note('pages/database/workspace/sqlFileApis#saveSqlContent', 'crud', '저장한 SQL / 파라미터가 상세와 같다', true, `editorCursor ${String(detail?.editorCursor)}`);

    const second = await files.createSqlFile(db(), `${tag}-sql-file-2-${Date.now()}`, sqlId);
    await files.addSqlTab(db(), second, sqlId);
    let tabs = await files.fetchSqlFileTabs(db());
    expect(tabs.map((item) => item.sqlId)).toEqual(expect.arrayContaining([sqlId, second]));
    await files.viewSqlTab(db(), second);
    tabs = await files.fetchSqlFileTabs(db());
    expect(tabs.find((item) => item.sqlId === second)?.viewYn).toBe(true);
    await files.moveSqlTab(db(), second, undefined, sqlId);
    await files.renameSqlFile(db(), second, `${tag}-renamed-${Date.now()}`);
    expect((await files.fetchSqlFileDetail(db(), second))?.sqlTitle).toContain('-renamed-');
    await files.saveAllSqlContent(db(), [
      { sqlId, sqlCont: `select * from ${String(state().wsTable)} -- all`, sqlParam: null, cursor: undefined },
      { sqlId: second, sqlCont: 'select 2', sqlParam: '{"b":"2"}', cursor: { lineNumber: 2, column: 1 } },
    ]);
    expect((await files.fetchSqlFileDetail(db(), sqlId))?.sqlCont).toContain('-- all');
    expect((await files.fetchSqlFileDetail(db(), second))?.sqlCont).toBe('select 2');
    note('pages/database/workspace/sqlFileApis#saveAllSqlContent', 'crud', '모두 저장한 두 파일의 내용이 각각 반영된다', true);

    await files.closeSqlTab(db(), second, 'delTab', tabs.length);
    tabs = await files.fetchSqlFileTabs(db());
    expect(tabs.some((item) => item.sqlId === second)).toBe(false);
    await files.addSqlTab(db(), second, sqlId);
    expect((await files.fetchSqlFileTabs(db())).some((item) => item.sqlId === second)).toBe(true);
    const third = await files.createSqlFile(db(), `${tag}-sql-file-3-${Date.now()}`, second);
    await files.addSqlTab(db(), third, second);
    await files.closeSqlTab(db(), sqlId, 'delTab-other', 3);
    tabs = await files.fetchSqlFileTabs(db());
    note('pages/database/workspace/sqlFileApis#closeSqlTab', 'normal', 'delTab-other: 고른 탭만 남는다', tabs.length === 1 && tabs[0].sqlId === sqlId, `남은 탭 ${tabs.length}개`);
    await files.addSqlTab(db(), second, sqlId);
    await files.closeSqlTab(db(), sqlId, 'delTab-all', 2);
    const afterAll = await files.fetchSqlFileTabs(db());
    note('pages/database/workspace/sqlFileApis#closeSqlTab', 'normal', 'delTab-all: 탭이 모두 닫힌다', afterAll.length === 0, `남은 탭 ${afterAll.length}개`);
    await files.addSqlTab(db(), sqlId, undefined);

    // 파일 삭제(세 번째 파일). 첫 / 두 번째 파일은 남긴다
    await files.deleteSqlFile(db(), third, 1);
    list = await files.fetchSqlFileList(db(), tag);
    expect(list.some((item) => item.sqlId === third)).toBe(false);
    expect(list.some((item) => item.sqlId === sqlId)).toBe(true);
    note('pages/database/workspace/sqlFileApis#deleteSqlFile', 'crud', '삭제한 파일은 목록에 없다', true);

    const none = await outcome(() => files.fetchSqlFileDetail(db(), 'no-such-sql-file'));
    note('pages/database/workspace/sqlFileApis#fetchSqlFileDetail', 'error', '없는 파일 id', true, none.ok ? `item ${JSON.stringify(none.value)}` : `resultCode ${none.error.resultCode}`);
    const noTitle = await outcome(() => files.createSqlFile(db(), '', undefined));
    note('pages/database/workspace/sqlFileApis#createSqlFile', 'validation', '이름 없이 만들기', !noTitle.ok, noTitle.ok ? `만들어짐 ${String(noTitle.value)}` : `resultCode ${noTitle.error.resultCode}`);
    if (noTitle.ok && noTitle.value) await files.deleteSqlFile(db(), noTitle.value, 1);
  });

  it('환경설정의 SQL 파일 목록 / 상세 / 삭제', async () => {
    const vconnid = String(state().userPrefDb);
    const list = await pref.fetchSqlFiles(vconnid, search(tag));
    expect(isPagination(list.pagination)).toBe(true);
    const mine = list.list.find((item) => item.sqlId === state().sqlFileId);
    expect(mine, '작업 화면에서 만든 파일이 환경설정 목록에 있다').toBeTruthy();
    const detail = await pref.fetchSqlFile(String(state().sqlFileId));
    expect(detail.sqlCont).toContain('select');
    expect((await pref.fetchSqlFiles('', Q)).list.length).toBeGreaterThan(0);
    const delId = await files.createSqlFile(db(), `${tag}-pref-del-${Date.now()}`, undefined);
    await pref.deleteSqlFiles([delId]);
    expect((await pref.fetchSqlFiles(vconnid, search(tag, 100))).list.some((item) => item.sqlId === delId)).toBe(false);
    note('pages/user/preferences/apis#deleteSqlFiles', 'crud', '환경설정에서 삭제 → 목록에 없음', true);
    const none = await outcome(() => pref.fetchSqlFile('no-such-sql-file'));
    note('pages/user/preferences/apis#fetchSqlFile', 'error', '없는 파일 id', true, none.ok ? `item ${JSON.stringify(none.value)}` : `resultCode ${none.error.resultCode}`);
  });
});

describe('작업 화면: 설정', () => {
  it('설정 키 7종 읽기 / 저장, 허용하지 않는 키', async () => {
    const keys: toolApis.PrefKey[] = ['main.database.setting', 'tool.table.export', 'main.converttext.sqleditor', 'main.contextmenu.serviceobject', 'tool.table_data.export', 'multiple.database.sqlexecute', 'main.sqleditor.setting'];
    for (const key of keys) {
      const value = await outcome(() => tools.fetchPreference(db(), key));
      note('pages/database/workspace/apis/tools#fetchPreference', 'normal', `설정 키 ${key}`, value.ok, value.ok ? `${typeof value.value}, ${String(value.value ?? '').length}자` : `resultCode ${value.error.resultCode}`);
    }
    const editor = JSON.stringify({ fontSize: 15, fontFamily: 'Consolas', tabSize: 2, insertSpaces: true, wordWrap: false, minimap: false, lineNumbers: true, renderWhitespace: 'none', savedBy: tag });
    await tools.savePreference(db(), 'main.sqleditor.setting', editor);
    expect(JSON.parse(String(await tools.fetchPreference(db(), 'main.sqleditor.setting')))).toEqual(JSON.parse(editor));
    await tools.savePreference(db(), 'multiple.database.sqlexecute', JSON.stringify({ sql: 'select 1', savedBy: tag }));
    expect(JSON.parse(String(await tools.fetchPreference(db(), 'multiple.database.sqlexecute')))).toMatchObject({ savedBy: tag });
    // DB 마다 따로 저장된다
    expect(String(await tools.fetchPreference(itdb(), 'main.sqleditor.setting') ?? '')).not.toContain(tag);
    note('pages/database/workspace/apis/tools#savePreference', 'crud', '저장한 값이 그대로 읽히고(VTPREFERENCES), 다른 DB 에는 없다', true);
    const badKey = await outcome(() => tools.savePreference(db(), 'no.such.key' as toolApis.PrefKey, '{}'));
    note('pages/database/workspace/apis/tools#savePreference', 'validation', '허용하지 않는 설정 키 저장', !badKey.ok, badKey.ok ? '저장됨' : `resultCode ${badKey.error.resultCode}`);
    const badRead = await outcome(() => tools.fetchPreference(db(), 'no.such.key' as toolApis.PrefKey));
    note('pages/database/workspace/apis/tools#fetchPreference', 'validation', '허용하지 않는 설정 키 읽기', !badRead.ok, badRead.ok ? `값 "${String(badRead.value)}"` : `resultCode ${badRead.error.resultCode}`);
  });
});

describe('작업 화면: 게시판', () => {
  it('글 쓰기(첨부) / 목록 / 상세 / 수정 / 댓글 / 답글 / 삭제', async () => {
    const board = trackInstance('common/board/apis#BoardApi(databases)', new BoardApi(`/databases/${encodeURIComponent(db())}/board/articles`, db()));
    const title = `${tag} 게시글`;
    let article = (await board.list(search(title))).list.find((item) => item.title === title);
    if (!article) {
      await board.save({ title, contents: '<p>연동 테스트 글</p>', noticeYn: 'N' }, [new File(['첨부 파일 내용'], `${tag}-attach.txt`, { type: 'text/plain' })], []);
      article = (await board.list(search(title))).list.find((item) => item.title === title);
    }
    expect(article, '쓴 글이 목록에 있어야 한다').toBeTruthy();
    saveState({ articleId: article!.articleId });
    const list = await board.list(Q);
    expect(isPagination(list.pagination)).toBe(true);
    const detail = await board.detail(article!.articleId);
    expect(detail).toMatchObject({ articleId: article!.articleId, title });
    expect(detail.contents).toContain('연동 테스트 글');
    expect(detail.fileList.length).toBeGreaterThan(0);
    note('common/board/apis#BoardApi(databases).save', 'crud', '글 + 첨부 저장 → 상세에 내용 / 파일', true, `파일 ${detail.fileList.length}개, modifyAuth ${String(detail.modifyAuth)}`);

    const fileResponse = await rawRequest<Blob>({ url: `/varsql/api${board.fileUrl(article!.articleId, detail.fileList[0].fileId)}`.replace('/varsql/api/varsql/api', '/varsql/api'), method: 'get', baseURL: '', responseType: 'blob', validateStatus: () => true });
    note('common/board/apis#BoardApi(databases).fileUrl', 'normal', '첨부 내려받기 GET', fileResponse.status === 200, `http ${fileResponse.status}, ${(fileResponse.data as Blob).size} bytes`);

    await board.save({ articleId: article!.articleId, title, contents: '<p>연동 테스트 글(수정)</p>', noticeYn: 'Y' }, [], []);
    const updated = await board.detail(article!.articleId);
    expect(updated.contents).toContain('(수정)');
    expect(updated.fileList.length).toBe(detail.fileList.length);
    note('common/board/apis#BoardApi(databases).save', 'crud', '수정 후 내용이 바뀌고 첨부는 그대로', true, `noticeYn ${String(updated.noticeYn)}`);

    await board.saveComment(article!.articleId, '연동 테스트 댓글');
    let comments = await board.comments(article!.articleId);
    const comment = comments.find((item) => item.contents === '연동 테스트 댓글' || item.contents === '연동 테스트 댓글(수정)')!;
    expect(comment).toBeTruthy();
    await board.saveComment(article!.articleId, '연동 테스트 답글', { parentCommentId: comment.commentId });
    await board.saveComment(article!.articleId, '연동 테스트 댓글(수정)', { commentId: comment.commentId });
    comments = await board.comments(article!.articleId);
    expect(comments.find((item) => item.commentId === comment.commentId)?.contents).toBe('연동 테스트 댓글(수정)');
    const reply = comments.find((item) => item.contents === '연동 테스트 답글')!;
    expect(reply, '답글').toBeTruthy();
    await board.saveComment(article!.articleId, '삭제 확인용 댓글');
    const delComment = (await board.comments(article!.articleId)).find((item) => item.contents === '삭제 확인용 댓글')!;
    await board.removeComment(article!.articleId, delComment.commentId);
    const afterDelete = (await board.comments(article!.articleId)).find((item) => item.commentId === delComment.commentId);
    note('common/board/apis#BoardApi(databases).saveComment', 'crud', '댓글 → 답글 → 댓글 수정 → (다른 댓글) 삭제', !afterDelete || afterDelete.contents !== '삭제 확인용 댓글' || Boolean(afterDelete.delYn), `답글 parent ${String(reply.parentCommentId)}, indent ${String(reply.indent)}, 삭제 후 ${afterDelete ? `남음(delYn ${String(afterDelete.delYn)})` : '목록에서 빠짐'}`);

    await board.save({ title: `${tag} 삭제용 글 ${Date.now()}`, contents: '<p>삭제 확인용</p>', noticeYn: 'N' }, [], []);
    const del = (await board.list(search(`${tag} 삭제용 글`))).list[0];
    await board.remove(del.articleId);
    expect((await board.list(search(`${tag} 삭제용 글`))).list.some((item) => item.articleId === del.articleId)).toBe(false);
    const gone = await outcome(() => board.detail(del.articleId));
    note('common/board/apis#BoardApi(databases).remove', 'crud', '글 삭제 → 목록에 없음, 상세 조회', true, gone.ok ? `item ${JSON.stringify(gone.value)?.slice(0, 60)}` : `resultCode ${gone.error.resultCode}`);

    const invalid = await failure(() => board.save({ title: '', contents: '', noticeYn: 'N' }, [], []));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('common/board/apis#BoardApi(databases).save', 'validation', '제목 / 내용 없음 → 422', true, `item ${JSON.stringify(invalid.body?.item)}`);
    const script = `${tag} XSS 확인`;
    if (!(await board.list(search(script))).list.some((item) => item.title === script)) {
      await board.save({ title: script, contents: '<p>안전한 글</p><script>window.__it_xss = 1</script><img src=x onerror="window.__it_xss = 2">', noticeYn: 'N' }, [], []);
    }
    const xss = await board.detail((await board.list(search(script))).list.find((item) => item.title === script)!.articleId);
    const raw = /<script|onerror/i.test(xss.contents ?? '');
    note('common/board/apis#BoardApi(databases).save', 'validation', '스크립트가 든 내용을 서버가 걸러 주는지', !raw, raw ? '그대로 저장됨(화면에서 걸러야 한다)' : '걸러서 저장됨');
  });
});

describe('작업 화면: AI SQL', () => {
  it('모델 목록, 요청(연결할 수 없는 Provider), 대화 이력, 초기화', async () => {
    const models = await ai.fetchAiModels(db());
    expect(typeof models.enabled).toBe('boolean');
    expect(Array.isArray(models.items)).toBe(true);
    note('pages/database/workspace/plugins/ai/aiSql#fetchAiModels', 'normal', '쓸 수 있는 모델 목록', true, `enabled ${models.enabled}, ${models.items.length}개`);
    const modelId = models.items.find((item) => item.providerCode.startsWith(tag))?.value ?? models.items[0]?.value ?? 'no-such-model';
    const generate = await outcome(() => ai.requestAiSql(itdb(), 'generate', { requestId: uid(), schema: '', modelId, message: '게시판 목록을 보여 줘' }));
    note('pages/database/workspace/plugins/ai/aiSql#requestAiSql', 'error', '연결할 수 없는 Provider 로 generate', !generate.ok, generate.ok ? `성공 ${JSON.stringify(generate.value).slice(0, 80)}` : `resultCode ${generate.error.resultCode}, messageCode ${generate.error.header.messageCode ?? ''}, ${generate.error.message.slice(0, 80)}`);
    const refine = await outcome(() => ai.requestAiSql(itdb(), 'refine', { requestId: uid(), schema: '', modelId, message: '정렬을 넣어 줘', currentSql: 'select 1' }));
    note('pages/database/workspace/plugins/ai/aiSql#requestAiSql', 'error', 'refine(currentSql 포함)', !refine.ok, refine.ok ? '성공' : `resultCode ${refine.error.resultCode}`);
    const fix = await outcome(() => ai.requestAiSql(itdb(), 'fix', { requestId: uid(), schema: '', modelId, currentSql: 'selec 1', errorMessage: 'Syntax error', message: '오류를 고쳐 줘' }));
    note('pages/database/workspace/plugins/ai/aiSql#requestAiSql', 'error', 'fix(오류 난 SQL 고치기)', true, fix.ok ? `resultStatus ${String(fix.value.resultStatus)}, failCode ${String(fix.value.failCode)}` : `resultCode ${fix.error.resultCode}`);
    const noMessage = await outcome(() => ai.requestAiSql(itdb(), 'generate', { requestId: uid(), modelId }));
    note('pages/database/workspace/plugins/ai/aiSql#requestAiSql', 'validation', '질문 없이 요청', !noMessage.ok, noMessage.ok ? '성공' : `resultCode ${noMessage.error.resultCode}`);
    const noModel = await outcome(() => ai.requestAiSql(itdb(), 'generate', { requestId: uid(), modelId: 'no-such-model', message: 'x' }));
    note('pages/database/workspace/plugins/ai/aiSql#requestAiSql', 'error', '없는 모델 id', !noModel.ok, noModel.ok ? '성공' : `resultCode ${noModel.error.resultCode}`);

    const messages = await ai.fetchAiMessages(itdb());
    expect(Array.isArray(messages.items)).toBe(true);
    expect(typeof messages.hasMore).toBe('boolean');
    const paged = await ai.fetchAiMessages(itdb(), null, 1);
    expect(paged.items.length).toBeLessThanOrEqual(1);
    if (paged.hasMore) expect((await ai.fetchAiMessages(itdb(), paged.nextCursor, 1)).items.length).toBeLessThanOrEqual(1);
    note('pages/database/workspace/plugins/ai/aiSql#fetchAiMessages', 'normal', '대화 이력, limit / cursor', true, `${messages.items.length}건, hasMore ${paged.hasMore}`);
    // 초기화는 예제 DB 쪽 대화로(연동 테스트 DB 의 대화는 남긴다)
    await outcome(() => ai.requestAiSql(db(), 'generate', { requestId: uid(), schema: '', modelId, message: '초기화 확인용 질문' }));
    const before = (await ai.fetchAiMessages(db())).items.length;
    const removed = await ai.resetAiMessages(db());
    expect((await ai.fetchAiMessages(db())).items.length).toBe(0);
    note('pages/database/workspace/plugins/ai/aiSql#resetAiMessages', 'crud', '초기화 후 이력이 0건', true, `초기화 전 ${before}건, 응답 ${removed}`);
  });
});
