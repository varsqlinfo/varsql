import type { Account } from './support';
import { beforeAll, describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import * as managerApis from '@/pages/manager/apis';
import { parseDataBackup, parseDdlBackup, parseMigSource, parseMigTarget, parseTaskJob } from '@/pages/manager/logic';
import { failure, isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track } from './support';

const manager = track('pages/manager/apis', managerApis);
const tag = runTag();
const state = () => readState();
const ids = () => state().viewids as Record<string, string>;

beforeAll(async () => {
  const me = await loginAs('manager');
  expect(me.topAuthority).toBe('MANAGER');
});

describe('매니저: 공통 / 사용자', () => {
  it('맡은 DB, 객체 목록 / 메타', async () => {
    const databases = await manager.fetchManagedDatabases();
    expect(isPagination(databases.pagination)).toBe(true);
    const mine = databases.list.map((item) => item.vconnid);
    expect(mine).toEqual(expect.arrayContaining([state().testdb, state().itdb]));
    const options = await manager.fetchDatabaseOptions();
    expect(options.map((item) => item.vconnid)).toEqual(expect.arrayContaining([state().testdb]));
    const tables = await manager.fetchObjects(state().testdb as string, 'table', '');
    expect(tables.length).toBeGreaterThan(0);
    expect(typeof tables[0].name).toBe('string');
    saveState({ testTable: tables[0].name, testTables: tables.map((item) => item.name) });
    const meta = await manager.fetchObjectMetadata(state().testdb as string, 'table', '');
    expect(meta.length).toBeGreaterThan(0);
    const bad = await outcome(() => manager.fetchObjects('no-such-db', 'table', ''));
    note('pages/manager/apis#fetchObjects', 'error', '없는 DB id', !bad.ok, bad.ok ? `목록 ${bad.value.length}건` : `resultCode ${bad.error.resultCode}`);
    const badType = await outcome(() => manager.fetchObjects(state().testdb as string, 'nosuchtype', ''));
    note('pages/manager/apis#fetchObjects', 'validation', '없는 객체 종류', !badType.ok, badType.ok ? `목록 ${badType.value.length}건` : `resultCode ${badType.error.resultCode}`);
  });

  it('사용자 목록 / 상세 / 차단 / 비밀번호 초기화 / DB 차단', async () => {
    const users = await manager.fetchUsers(Q);
    expect(isPagination(users.pagination)).toBe(true);
    expect(users.list[0]).toEqual(expect.objectContaining({ viewid: expect.any(String), uid: expect.any(String), acceptYn: expect.any(Boolean), blockYn: expect.any(Boolean) }));
    const common = await manager.fetchCommonUsers(search((state().user as Account).id));
    expect(common.list.some((item) => item.viewid === ids().user)).toBe(true);
    const page2 = await manager.fetchUsers({ page: 2, pageSize: 2, searchValue: '' });
    expect(page2.pagination?.page).toBe(2);
    expect(page2.list.length).toBeLessThanOrEqual(2);
    note('pages/manager/apis#fetchUsers', 'normal', 'page=2, pageSize=2 → pagination.page 2, 2건 이하', true, `total ${page2.pagination?.totalCount}`);

    const detail = await manager.fetchUserDetail(ids().user);
    expect(detail.user.viewid).toBe(ids().user);
    expect(Array.isArray(detail.databases)).toBe(true);
    expect(Array.isArray(detail.groups)).toBe(true);

    await manager.blockUser(ids().blocked, 'Y');
    expect((await manager.fetchUserDetail(ids().blocked)).user.blockYn).toBe(true);
    await manager.blockUser(ids().blocked, 'N');
    expect((await manager.fetchUserDetail(ids().blocked)).user.blockYn).toBe(false);
    await manager.blockUser(ids().blocked, 'Y');
    note('pages/manager/apis#blockUser', 'crud', '차단 Y → 상세 blockYn true → N → false → 다시 Y(남김)', true);

    const temp = await manager.resetUserPassword(ids().blocked);
    expect(typeof temp).toBe('string');
    expect(temp.length).toBeGreaterThan(3);
    note('pages/manager/apis#resetUserPassword', 'normal', '임시 비밀번호를 문자열로 돌려준다', true, `길이 ${temp.length}`);

    const none = await outcome(() => manager.fetchUserDetail('no-such-viewid'));
    note('pages/manager/apis#fetchUserDetail', 'error', '없는 사용자 id', !none.ok, none.ok ? `user ${JSON.stringify(none.value.user)}` : `resultCode ${none.error.resultCode}`);
    const noneBlock = await outcome(() => manager.blockUser('no-such-viewid', 'Y'));
    note('pages/manager/apis#blockUser', 'error', '없는 사용자 차단', !noneBlock.ok, noneBlock.ok ? '성공으로 응답' : `resultCode ${noneBlock.error.resultCode}`);
  });
});

describe('매니저: DB 그룹', () => {
  it('그룹 저장 / 수정 / DB · 사용자 매핑 / 삭제', async () => {
    const name = `${tag}-group`;
    let group = (await manager.fetchDbGroups(search(name))).list.find((item) => item.groupName === name);
    if (!group) {
      await manager.saveDbGroup({ groupName: name, groupDesc: '연동 테스트 그룹' });
      group = (await manager.fetchDbGroups(search(name))).list.find((item) => item.groupName === name);
    }
    expect(group, '저장한 그룹이 목록에 있어야 한다').toBeTruthy();
    saveState({ groupId: group!.groupId });
    await manager.saveDbGroup({ groupId: group!.groupId, groupName: name, groupDesc: '연동 테스트 그룹(수정)' });
    expect((await manager.fetchDbGroups(search(name))).list.find((item) => item.groupId === group!.groupId)?.groupDesc).toBe('연동 테스트 그룹(수정)');

    const dbs = await manager.updateGroupDatabases(group!.groupId, [state().testdb as string, state().itdb as string], 'add');
    expect(dbs.map((item) => item.vconnid)).toEqual(expect.arrayContaining([state().testdb, state().itdb]));
    const users = await manager.updateGroupUsers(group!.groupId, [ids().user, ids().manager], 'add');
    expect(users.map((item) => item.viewid)).toEqual(expect.arrayContaining([ids().user, ids().manager]));
    expect((await manager.fetchGroupDatabases(group!.groupId)).length).toBeGreaterThanOrEqual(2);
    expect((await manager.fetchGroupUsers(group!.groupId)).length).toBeGreaterThanOrEqual(2);
    const detail = await manager.fetchUserDetail(ids().user);
    expect(detail.groups.some((item) => item.groupId === group!.groupId)).toBe(true);
    expect(detail.databases.map((item) => item.vconnid)).toEqual(expect.arrayContaining([state().testdb]));
    note('pages/manager/apis#updateGroupUsers', 'crud', '그룹에 DB / 사용자 추가 → 사용자 상세의 그룹 · DB 목록에 나타남', true);

    // 사용자의 DB 사용 막기 → 풀기
    await manager.blockUserDatabase(ids().user, state().itdb as string, 'block');
    expect((await manager.fetchUserDetail(ids().user)).databases.find((item) => item.vconnid === state().itdb)?.blockYn).toBe('Y');
    await manager.blockUserDatabase(ids().user, state().itdb as string, 'cancel');
    expect((await manager.fetchUserDetail(ids().user)).databases.find((item) => item.vconnid === state().itdb)?.blockYn).not.toBe('Y');
    note('pages/manager/apis#blockUserDatabase', 'crud', 'block → 상세 blockYn Y → cancel → 풀림', true);

    // 빼기 / 삭제는 따로 만든 그룹으로
    const delName = `${tag}-group-del-${Date.now()}`;
    await manager.saveDbGroup({ groupName: delName, groupDesc: '삭제 확인용' });
    const del = (await manager.fetchDbGroups(search(delName))).list.find((item) => item.groupName === delName)!;
    await manager.updateGroupDatabases(del.groupId, [state().itdb as string], 'add');
    expect((await manager.updateGroupDatabases(del.groupId, [state().itdb as string], 'del')).length).toBe(0);
    await manager.updateGroupUsers(del.groupId, [ids().blocked], 'add');
    await manager.removeUserGroup(ids().blocked, del.groupId);
    expect((await manager.fetchGroupUsers(del.groupId)).length).toBe(0);
    await manager.updateGroupUsers(del.groupId, [ids().blocked], 'add');
    expect((await manager.updateGroupUsers(del.groupId, [ids().blocked], 'del')).length).toBe(0);
    await manager.deleteDbGroup(del.groupId);
    expect((await manager.fetchDbGroups(search(delName))).list.length).toBe(0);
    note('pages/manager/apis#deleteDbGroup', 'crud', '매핑 add / del, 사용자 그룹 빼기, 그룹 삭제 → 목록에 없음', true);

    const invalid = await failure(() => manager.saveDbGroup({ groupName: '', groupDesc: '' }));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/manager/apis#saveDbGroup', 'validation', '이름 없음 → 422', true, `item ${JSON.stringify(invalid.body?.item)}`);
    const long = await outcome(() => manager.saveDbGroup({ groupName: 'g'.repeat(600), groupDesc: '' }));
    note('pages/manager/apis#saveDbGroup', 'validation', '이름 600자', !long.ok, long.ok ? '저장됨' : `resultCode ${long.error.resultCode}`);
    const none = await outcome(() => manager.deleteDbGroup('no-such-group'));
    note('pages/manager/apis#deleteDbGroup', 'error', '없는 그룹 삭제', !none.ok, none.ok ? '성공으로 응답' : `resultCode ${none.error.resultCode}`);
  });
});

describe('매니저: 용어집', () => {
  it('저장 / 수정 / 삭제 / 검증', async () => {
    const word = `${tag}용어`;
    let saved = (await manager.fetchGlossary(search(word))).list.find((item) => item.word === word);
    if (!saved) {
      await manager.saveGlossary({ word, wordEn: 'integration term', wordAbbr: 'IT_TERM', wordDesc: '연동 테스트 용어', wordType: 'VARCHAR', wordLength: '100' });
      saved = (await manager.fetchGlossary(search(word))).list.find((item) => item.word === word);
    }
    expect(saved).toMatchObject({ word, wordAbbr: 'IT_TERM' });
    expect(typeof saved!.wordIdx).toBe('number');
    await manager.saveGlossary({ ...saved!, wordDesc: '연동 테스트 용어(수정)' });
    expect((await manager.fetchGlossary(search(word))).list.find((item) => item.wordIdx === saved!.wordIdx)?.wordDesc).toBe('연동 테스트 용어(수정)');

    const delWord = `${tag}삭제${Date.now()}`;
    await manager.saveGlossary({ word: delWord, wordEn: 'delete me', wordAbbr: 'DEL', wordDesc: '' });
    const del = (await manager.fetchGlossary(search(delWord))).list.find((item) => item.word === delWord)!;
    await manager.deleteGlossary(del.wordIdx!);
    expect((await manager.fetchGlossary(search(delWord))).list.length).toBe(0);
    note('pages/manager/apis#saveGlossary', 'crud', '저장 → 수정 → (다른 건) 삭제 → 목록에 없음', true);

    const invalid = await outcome(() => manager.saveGlossary({ word: '', wordEn: '', wordAbbr: '', wordDesc: '' }));
    note('pages/manager/apis#saveGlossary', 'validation', '빈 값', !invalid.ok, invalid.ok ? '저장됨' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    const none = await outcome(() => manager.deleteGlossary(999999999));
    note('pages/manager/apis#deleteGlossary', 'error', '없는 번호 삭제', !none.ok, none.ok ? '성공으로 응답' : `resultCode ${none.error.resultCode}`);
  });
});

describe('매니저: SQL 통계 / 로그', () => {
  it('기간, 날짜별 / 일별 / 사용자 순위, 로그, 실행 중', async () => {
    const period = await manager.fetchStatsPeriod();
    expect(period.startDate).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(period.currentDate).toMatch(/^\d{4}-\d{2}-\d{2}/);
    const db = state().testdb as string;
    const from = period.startDate.slice(0, 10);
    const to = period.currentDate.slice(0, 10);
    expect(Array.isArray(await manager.fetchDateStats(db, from, to))).toBe(true);
    expect(Array.isArray(await manager.fetchDayStats(db, to))).toBe(true);
    expect(Array.isArray(await manager.fetchUserRank(db, to))).toBe(true);
    expect(Array.isArray(await manager.fetchUserRank(db, to, 'SELECT'))).toBe(true);
    const logs = await manager.fetchSqlLogs(db, Q);
    expect(isPagination(logs.pagination)).toBe(true);
    expect(Array.isArray(await manager.fetchExecuting())).toBe(true);
    const cancel = await outcome(() => manager.cancelExecuting('no-such-request'));
    note('pages/manager/apis#cancelExecuting', 'error', '없는 요청 취소', true, cancel.ok ? '성공으로 응답' : `resultCode ${cancel.error.resultCode}`);
    const badDate = await outcome(() => manager.fetchDateStats(db, 'not-a-date', to));
    note('pages/manager/apis#fetchDateStats', 'validation', '날짜 형식 오류', !badDate.ok, badDate.ok ? `목록 ${badDate.value.length}건` : `resultCode ${badDate.error.resultCode}`);
  });
});

describe('매니저: Task', () => {
  it('SQL Task 저장 / 복사 / 실행 / 이력 / 삭제', async () => {
    const name = `${tag}-sql-task`;
    const find = async (taskName: string) => (await manager.fetchTasks<managerApis.SqlTask>('sql', search(taskName))).list.find((item) => item.taskName === taskName);
    let task = await find(name);
    if (!task) {
      await manager.saveTask('sql', { taskName: name, useYn: 'Y', description: '연동 테스트 SQL Task', vconnid: state().testdb as string, sql: `select count(*) as cnt from ${String(state().testTable)}`, parameter: '[]' });
      task = await find(name);
    }
    expect(task, '저장한 SQL Task').toBeTruthy();
    expect(task!.vconnid).toBe(state().testdb);
    saveState({ sqlTaskId: task!.taskId });
    await manager.saveTask('sql', { ...task!, description: '연동 테스트 SQL Task(수정)' });
    expect((await find(name))?.description).toBe('연동 테스트 SQL Task(수정)');

    const run = await outcome(() => manager.executeTask('sql', task!.taskId!));
    note('pages/manager/apis#executeTask', 'normal', 'SQL Task 실행', run.ok, run.ok ? `item ${JSON.stringify(run.value)?.slice(0, 120)}` : `resultCode ${run.error.resultCode} ${run.error.message.slice(0, 80)}`);
    const history = await manager.fetchTaskHistory('sql', task!.taskId!, Q);
    expect(isPagination(history.pagination)).toBe(true);
    if (run.ok) expect(history.list.length).toBeGreaterThan(0);

    const before = (await manager.fetchTasks('sql', search(name))).pagination!.totalCount;
    await manager.copyTask('sql', task!.taskId!);
    const after = await manager.fetchTasks<managerApis.SqlTask>('sql', search(name, 100));
    expect(after.pagination!.totalCount).toBe(before + 1);
    const copy = after.list.find((item) => item.taskId !== task!.taskId)!;
    await manager.deleteTask('sql', copy.taskId!);
    expect((await manager.fetchTasks('sql', search(name))).pagination!.totalCount).toBe(before);
    note('pages/manager/apis#copyTask', 'crud', '복사하면 1건 늘고, 삭제하면 다시 줄어든다', true);

    const invalid = await outcome(() => manager.saveTask('sql', { taskName: '', useYn: 'Y', description: '', vconnid: '', sql: '', parameter: '[]' }));
    note('pages/manager/apis#saveTask', 'validation', '필수 값 누락', !invalid.ok, invalid.ok ? '저장됨' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    const none = await outcome(() => manager.executeTask('sql', 'no-such-task'));
    note('pages/manager/apis#executeTask', 'error', '없는 Task 실행', !none.ok, none.ok ? '성공으로 응답' : `resultCode ${none.error.resultCode}`);
  });

  it('데이터 Mig Task 옵션 / 저장 / 실행 / 삭제', async () => {
    const options = await manager.fetchMigOptions();
    for (const key of ['transferTypes', 'sourceTypes', 'sourceReadTypes', 'targetTypes'] as const) {
      expect(options[key].length).toBeGreaterThan(0);
      expect(options[key][0]).toEqual(expect.objectContaining({ code: expect.any(String), name: expect.any(String) }));
    }
    const name = `${tag}-mig-task`;
    const find = async (taskName: string) => (await manager.fetchTasks<managerApis.MigTask>('data-migration', search(taskName))).list.find((item) => item.taskName === taskName);
    let task = await find(name);
    const table = String(state().testTable);
    const source = { ...parseMigSource(null), source: table };
    const target = { ...parseMigTarget(null), target: table };
    if (!task) {
      await manager.saveTask('data-migration', {
        taskName: name,
        useYn: 'Y',
        description: '연동 테스트 Mig Task',
        sourceVconnid: state().testdb as string,
        targetVconnid: state().itdb as string,
        transferType: target.transferType,
        commitCount: target.commitCount,
        sourceConfig: JSON.stringify({ ...source, readParameter: [] }),
        targetConfig: JSON.stringify(target),
      });
      task = await find(name);
    }
    expect(task, '저장한 Mig Task').toBeTruthy();
    expect(task!.sourceVconnid).toBe(state().testdb);
    expect(parseMigSource(task!.sourceConfig).source).toBe(table);
    saveState({ migTaskId: task!.taskId });
    // 화면(TasksPages toTask)과 같이 대상 설정의 transferType / commitCount 를 함께 보낸다
    // INSERT_UPDATE(2)는 행 키 컬럼이 있어야 실행된다(없으면 실행 때 'table row key empty')
    const keyColumn = ((await manager.fetchObjectMetadata(state().testdb as string, 'table', '')).find((item) => item.name === table) as { colList?: { name: string }[] } | undefined)?.colList?.[0]?.name ?? 'MENU_ID';
    await manager.saveTask('data-migration', { ...task!, transferType: target.transferType, commitCount: target.commitCount, targetConfig: JSON.stringify({ ...target, tableRowKey: [{ name: keyColumn }] }), description: '연동 테스트 Mig Task(수정)' });
    expect((await find(name))?.description).toBe('연동 테스트 Mig Task(수정)');
    // 대상 DB(연동 테스트 DB)에 같은 구조의 표가 없으면 예제 DB 의 DDL 로 만든다(매니저도 작업 화면 API 를 쓸 수 있다)
    const { fetchConnections } = await import('@/pages/user/main/apis');
    const { executeSql, fetchObjects: fetchWsObjects } = await import('@/pages/database/workspace/apis');
    const { fetchObjectDdl } = await import('@/pages/database/workspace/apis/tools');
    const connections = await fetchConnections();
    const srcConuid = connections.find((item) => item.name.toLowerCase().includes('test'))?.conuid;
    const dstConuid = connections.find((item) => item.name.startsWith(tag))?.conuid;
    if (srcConuid && dstConuid && !(await fetchWsObjects(dstConuid, 'table', true)).some((item) => item.name === table)) {
      const ddl = (await fetchObjectDdl(srcConuid, 'table', table)).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const made = await outcome(() => executeSql(dstConuid, { sql: ddl, limit: 10, requid: `it${Date.now()}` }));
      note('pages/database/workspace/apis#executeSql', 'normal', `Mig 대상 표 ${table} 만들기(예제 DB 의 DDL)`, made.ok, made.ok ? '' : `resultCode ${made.error.resultCode} ${made.error.message.slice(0, 80)}`);
    }
    const migRun = await outcome(() => manager.executeTask('data-migration', task!.taskId!));
    note('pages/manager/apis#executeTask', 'normal', 'Mig Task 실행(예제 DB → 연동 테스트 DB 의 같은 이름 표)', migRun.ok, migRun.ok ? `item ${JSON.stringify(migRun.value)?.slice(0, 120)}` : `resultCode ${migRun.error.resultCode} ${migRun.error.message.slice(0, 100)}`);
    const history = await manager.fetchTaskHistory('data-migration', task!.taskId!, Q);
    expect(isPagination(history.pagination)).toBe(true);

    await manager.copyTask('data-migration', task!.taskId!);
    const all = await manager.fetchTasks<managerApis.MigTask>('data-migration', search(name, 100));
    const copy = all.list.find((item) => item.taskId !== task!.taskId)!;
    await manager.deleteTask('data-migration', copy.taskId!);
    expect((await manager.fetchTasks('data-migration', search(name, 100))).list.some((item) => item.taskId === copy.taskId)).toBe(false);
    note('pages/manager/apis#saveTask', 'crud', 'Mig Task 저장 → 조회 → 복사 → 삭제', true);
  });
});

describe('매니저: 스케줄(백업 / Task Job)', () => {
  it('Cron 미리 보기, 스키마 / 테이블 / 객체 유형', async () => {
    const preview = await manager.fetchCronPreview('0 0 3 * * ?', 3);
    expect(preview.valid).toBe(true);
    expect(preview.nextExecutions.length).toBe(3);
    const bad = await outcome(() => manager.fetchCronPreview('not a cron', 3));
    note('pages/manager/apis#fetchCronPreview', 'validation', '틀린 Cron 식', bad.ok ? bad.value.valid === false : true, bad.ok ? `valid ${bad.value.valid}, errors ${bad.value.errors.length}` : `resultCode ${bad.error.resultCode}`);
    const db = state().testdb as string;
    const schemas = await manager.fetchBackupSchemas(db);
    expect(schemas.length).toBeGreaterThan(0);
    saveState({ schema: schemas.find((item) => item.toUpperCase() === 'PUBLIC') ?? schemas[0] });
    const tables = await manager.fetchBackupTables(db, String(state().schema));
    expect(tables.length).toBeGreaterThan(0);
    for (const kind of ['ddl-backups', 'diff'] as const) {
      const types = await manager.fetchObjectTypes(kind, db);
      expect(types.list.length).toBeGreaterThan(0);
      expect(types.list[0]).toEqual(expect.objectContaining({ name: expect.any(String), contentid: expect.any(String) }));
      expect(Array.isArray(types.schemas)).toBe(true);
    }
    expect(Array.isArray(await manager.fetchJobTasks())).toBe(true);
  });

  it('데이터 백업 / DDL 백업 / Task Job 저장, 상세, 제어, 이력, 삭제', async () => {
    const db = state().testdb as string;
    const schema = String(state().schema);
    const table = String(state().testTable);
    const payload: Record<Exclude<managerApis.JobKind, 'system-jobs'>, { vconnid: string; jobData: string }> = {
      'data-backups': { vconnid: db, jobData: JSON.stringify({ ...parseDataBackup(null), schema, isAllData: false, exportItems: [{ name: table }] }) },
      'ddl-backups': { vconnid: db, jobData: JSON.stringify({ ...parseDdlBackup(null), exportItems: [{ name: 'Table', contentid: 'table' }] }) },
      'task-jobs': { vconnid: 'task', jobData: JSON.stringify({ ...parseTaskJob(null), mappedTaskList: [{ taskId: state().sqlTaskId, taskName: `${tag}-sql-task` }] }) },
    };
    const saved: Record<string, string> = {};
    for (const kind of ['data-backups', 'ddl-backups', 'task-jobs'] as const) {
      const list = await manager.fetchJobs(kind, Q);
      expect(isPagination(list.pagination)).toBe(true);
      const name = `${tag}-${kind}`;
      const find = async (jobName: string) => (await manager.fetchJobs(kind, search(jobName))).list.find((item) => item.jobName === jobName);
      let job = await find(name);
      if (!job) {
        const created = await outcome(() => manager.saveJob(kind, { jobName: name, vconnid: payload[kind].vconnid, jobData: payload[kind].jobData, jobDescription: '연동 테스트 스케줄', cronExpression: '0 0 3 1 1 ? 2099' }));
        note(`pages/manager/apis#saveJob`, 'crud', `${kind} 저장`, created.ok, created.ok ? '' : `resultCode ${created.error.resultCode} ${created.error.message.slice(0, 100)}`);
        expect(created.ok).toBe(true);
        job = await find(name);
      }
      expect(job, `${kind} 가 목록에 있어야 한다`).toBeTruthy();
      saved[kind] = job!.jobUid!;
      const detail = await manager.fetchJobDetail(job!.jobUid!);
      expect(Array.isArray(detail.triggerList)).toBe(true);
      const history = await manager.fetchJobHistory(job!.jobUid!, Q);
      expect(isPagination(history.pagination)).toBe(true);
      for (const mode of ['PAUSE', 'RESUME'] as const) {
        const control = await outcome(() => manager.controlJob(job!.jobUid!, mode));
        note('pages/manager/apis#controlJob', 'normal', `${kind} ${mode}`, control.ok, control.ok ? '' : `resultCode ${control.error.resultCode} ${control.error.message.slice(0, 80)}`);
      }
      // 삭제는 따로 만든 것으로
      const delName = `${tag}-${kind}-del-${Date.now()}`;
      await manager.saveJob(kind, { jobName: delName, vconnid: payload[kind].vconnid, jobData: payload[kind].jobData, jobDescription: '삭제 확인용', cronExpression: '0 0 3 1 1 ? 2099' });
      const del = (await find(delName))!;
      await manager.deleteJob(del.jobUid!);
      expect(await find(delName)).toBeUndefined();
    }
    saveState({ jobs: saved });
    note('pages/manager/apis#deleteJob', 'crud', '스케줄 3종: 저장 → 상세 → 이력 → (다른 건) 삭제 → 목록에 없음', true);

    const run = await outcome(() => manager.controlJob(saved['ddl-backups'], 'RUN'));
    // 이전 기동에서 저장한 스케줄은 스케줄러(메모리 저장소)에 없을 수 있다 → 404 로 알려 준다. 새로 저장한 스케줄의 RUN 은 09-hardening 에서 확인
    note('pages/manager/apis#controlJob', 'normal', 'DDL 백업 바로 실행(RUN): 성공 또는 스케줄러에 없으면 404', run.ok || run.error.resultCode === 404, run.ok ? '' : `resultCode ${run.error.resultCode} ${run.error.message.slice(0, 80)}`);
    const invalid = await outcome(() => manager.saveJob('data-backups', { jobName: '', vconnid: '', jobData: '', jobDescription: '', cronExpression: '' }));
    note('pages/manager/apis#saveJob', 'validation', '필수 값 누락', !invalid.ok, invalid.ok ? '저장됨' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    const badCron = await outcome(() => manager.saveJob('data-backups', { jobName: `${tag}-badcron`, vconnid: db, jobData: payload['data-backups'].jobData, jobDescription: '', cronExpression: 'not a cron' }));
    note('pages/manager/apis#saveJob', 'validation', '틀린 Cron 식으로 저장', !badCron.ok, badCron.ok ? '저장됨' : `resultCode ${badCron.error.resultCode}`);
    const none = await outcome(() => manager.fetchJobDetail('no-such-job'));
    note('pages/manager/apis#fetchJobDetail', 'error', '없는 스케줄 id', !none.ok, none.ok ? `item ${JSON.stringify(none.value)?.slice(0, 60)}` : `resultCode ${none.error.resultCode}`);
  });
});

describe('매니저: 권한', () => {
  it('매니저는 관리자 API 를 쓸 수 없다', async () => {
    const adminApis = await import('@/pages/admin/apis');
    const denied = await failure(() => adminApis.fetchDatabases(Q));
    expect(denied.resultCode).toBe(ResultCode.FORBIDDEN);
    note('pages/admin/apis#fetchDatabases', 'auth', '매니저 계정으로 /api/admin/** → 403', true, `http ${denied.httpStatus}`);
  });
});
