import { describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import * as managerApis from '@/pages/manager/apis';
import { parseDataBackup, parseDdlBackup, parseTaskJob } from '@/pages/manager/logic';
import { failure, loginAs, note, readState, runTag, search, track } from './support';

/*
 * 스케줄(데이터 백업 / DDL 백업 / Task Job) 등록 · 수정.
 * 저장한 값이 목록 · 상세 · 트리거에 그대로 반영되는지, 잘못된 값이 500 이 아니라 422 / 404 로 거절되는지 본다.
 */
const manager = track('pages/manager/apis', managerApis);
const tag = runTag();
const state = () => readState();
const NEVER = '0 0 3 1 1 ? 2099';
const stamp = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

function ok(title: string, detail = '') {
  note('pages/manager/apis#saveJob', 'schedule', title, true, detail);
}

describe('스케줄 등록 · 수정', () => {
  it('등록 → 수정(이름 / 주기 / 설정 / 설명) → 목록 · 상세 · 트리거에 반영', async () => {
    await loginAs('manager');
    const db = String(state().testdb);
    const name = `${tag}-sch-${stamp()}`;
    const data = JSON.stringify({ ...parseDdlBackup(null), exportItems: [{ name: 'Table', contentid: 'table' }] });
    await manager.saveJob('ddl-backups', { jobName: name, vconnid: db, jobData: data, jobDescription: '처음', cronExpression: NEVER });
    const find = async (jobName: string) => (await manager.fetchJobs('ddl-backups', search(jobName))).list.find((item) => item.jobName === jobName);
    const created = (await find(name))!;
    expect(created.cronExpression).toBe(NEVER);
    const first = await manager.fetchJobDetail(created.jobUid!);
    expect(first.triggerList.length).toBe(1);
    const firstNext = first.triggerList[0].nextFireTime;

    // 수정: 이름 / 주기 / 설정 / 설명
    const renamed = `${name}-edit`;
    const nextCron = '0 30 4 1 1 ? 2098';
    const nextData = JSON.stringify({ ...parseDdlBackup(null), charset: 'euc-kr', exportItems: [{ name: 'View', contentid: 'view' }] });
    await manager.saveJob('ddl-backups', { ...created, jobName: renamed, cronExpression: nextCron, jobData: nextData, jobDescription: '고침' });
    expect(await find(name)).toBeUndefined();
    const updated = (await find(renamed))!;
    expect(updated.jobUid).toBe(created.jobUid);
    expect(updated).toMatchObject({ cronExpression: nextCron, jobData: nextData, jobDescription: '고침', vconnid: db });
    const second = await manager.fetchJobDetail(created.jobUid!);
    expect(second.triggerList.length).toBe(1);
    expect(second.triggerList[0].nextFireTime).not.toBe(firstNext);
    expect(new Date(second.triggerList[0].nextFireTime).getFullYear()).toBe(2098);
    ok('수정한 이름 / 주기 / 설정 / 설명이 목록 · 상세에 반영되고 트리거의 다음 실행 시각이 바뀐다', `next ${new Date(second.triggerList[0].nextFireTime).toISOString()}`);

    // 멈춘 스케줄은 수정해도 멈춘 채로
    await manager.controlJob(created.jobUid!, 'PAUSE');
    await manager.saveJob('ddl-backups', { ...updated, cronExpression: NEVER });
    const paused = await manager.fetchJobDetail(created.jobUid!);
    expect(paused.triggerList[0].triggerState).toBe('PAUSED');
    await manager.controlJob(created.jobUid!, 'RESUME');
    expect((await manager.fetchJobDetail(created.jobUid!)).triggerList[0].triggerState).not.toBe('PAUSED');
    ok('멈춘 스케줄을 수정해도 멈춤 상태가 유지되고, 다시 시작하면 풀린다');

    // 수정한 설정으로 바로 실행된다
    await manager.controlJob(created.jobUid!, 'RUN');
    const afterRun = await manager.fetchJobDetail(created.jobUid!);
    expect(afterRun.jobName).toBe(renamed);
    ok('수정 뒤 바로 실행(RUN) 요청 성공');
  });

  it('잘못된 값은 저장하지 않고 422 / 404 / 409 로 알린다', async () => {
    await loginAs('manager');
    const db = String(state().testdb);
    const data = JSON.stringify({ ...parseDdlBackup(null), exportItems: [{ name: 'Table', contentid: 'table' }] });
    const base = { vconnid: db, jobData: data, jobDescription: '' };
    const count = async (keyword: string) => (await manager.fetchJobs('ddl-backups', search(keyword))).list.length;

    const badName = `${tag}-sch-bad-${stamp()}`;
    for (const [title, cron] of [['틀린 cron 식', 'not a cron'], ['빈 cron 식', ''], ['다시는 실행되지 않는 cron 식(지난 연도)', '0 0 3 1 1 ? 2001']] as const) {
      const error = await failure(() => manager.saveJob('ddl-backups', { ...base, jobName: badName, cronExpression: cron }));
      expect(error.resultCode, title).toBe(ResultCode.DATA_NOT_VALID);
      expect(error.body?.item, title).toBe('cronExpression');
      ok(`${title} → 422 item cronExpression`, error.message.slice(0, 80));
    }
    expect(await count(badName)).toBe(0);

    const badJson = await failure(() => manager.saveJob('ddl-backups', { ...base, jobName: badName, cronExpression: NEVER, jobData: '{not json' }));
    expect(badJson.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect(badJson.body?.item).toBe('jobData');
    const longName = await failure(() => manager.saveJob('ddl-backups', { ...base, jobName: 'x'.repeat(201), cronExpression: NEVER }));
    expect(longName.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect(longName.body?.item).toBe('jobName');
    const noJob = await failure(() => manager.saveJob('ddl-backups', { ...base, jobUid: 'no-such-job', jobName: badName, cronExpression: NEVER }));
    expect(noJob.resultCode).toBe(ResultCode.NOT_FOUND);
    expect(await count(badName)).toBe(0);
    ok('깨진 jobData 422, 긴 이름 422, 없는 jobUid 수정 404 — 모두 저장 안 됨');

    // 수정에서 틀린 cron 을 보내도 기존 스케줄은 그대로
    const keepName = `${tag}-sch-keep-${stamp()}`;
    await manager.saveJob('ddl-backups', { ...base, jobName: keepName, cronExpression: NEVER });
    const keep = (await manager.fetchJobs('ddl-backups', search(keepName))).list[0];
    const badEdit = await failure(() => manager.saveJob('ddl-backups', { ...keep, jobName: `${keepName}-x`, cronExpression: '61 0 0 * * ?' }));
    expect(badEdit.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    const still = (await manager.fetchJobs('ddl-backups', search(keepName))).list[0];
    expect(still).toMatchObject({ jobName: keepName, cronExpression: NEVER });
    expect((await manager.fetchJobDetail(keep.jobUid!)).triggerList.length).toBe(1);
    ok('수정에서 틀린 cron → 422, 기존 이름 / 주기 / 트리거 유지');

    // 다른 종류의 화면(API)으로 수정하면 스케줄 그룹이 바뀌어 스케줄러에 중복 등록되던 문제
    const taskData = JSON.stringify({ ...parseTaskJob(null), mappedTaskList: [{ taskId: state().sqlTaskId, taskName: `${tag}-sql-task` }] });
    const cross = await failure(() => manager.saveJob('task-jobs', { jobUid: keep.jobUid, jobName: keepName, vconnid: 'task', jobData: taskData, jobDescription: '', cronExpression: NEVER }));
    expect(cross.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    const crossData = await failure(() => manager.saveJob('data-backups', { ...keep, jobData: JSON.stringify({ ...parseDataBackup(null), schema: 'PUBLIC', isAllData: true }) }));
    expect(crossData.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    expect((await manager.fetchJobs('ddl-backups', search(keepName))).list.length).toBe(1);
    expect((await manager.fetchJobs('task-jobs', search(keepName))).list.length).toBe(0);
    expect((await manager.fetchJobs('data-backups', search(keepName))).list.length).toBe(0);
    ok('DDL 백업 스케줄을 Task Job / 데이터 백업 API 로 수정 → 422, 종류가 바뀌지 않는다');
  });

  it('없는 DB, DB 변경, 스케줄러에 없는 스케줄 수정', async () => {
    await loginAs('admin');
    const db = String(state().testdb);
    const data = JSON.stringify({ ...parseDdlBackup(null), exportItems: [{ name: 'Table', contentid: 'table' }] });
    const name = `${tag}-sch-db-${stamp()}`;
    const noDb = await failure(() => manager.saveJob('ddl-backups', { jobName: name, vconnid: 'no-such-db', jobData: data, jobDescription: '', cronExpression: NEVER }));
    expect([ResultCode.NOT_FOUND, ResultCode.FORBIDDEN]).toContain(noDb.resultCode);
    expect((await manager.fetchJobs('ddl-backups', search(name))).list.length).toBe(0);
    ok('없는 DB 로 등록 → 404(또는 권한 403), 저장 안 됨', `resultCode ${noDb.resultCode}`);

    // DB 를 바꿔 수정하면 목록 · 상세 · 실행 정보가 새 DB 를 가리킨다
    await manager.saveJob('ddl-backups', { jobName: name, vconnid: db, jobData: data, jobDescription: '', cronExpression: NEVER });
    const job = (await manager.fetchJobs('ddl-backups', search(name))).list[0];
    const other = String(state().itdb);
    await manager.saveJob('ddl-backups', { ...job, vconnid: other });
    expect((await manager.fetchJobs('ddl-backups', search(name))).list[0].vconnid).toBe(other);
    expect((await manager.fetchJobDetail(job.jobUid!)).vconnid).toBe(other);
    ok('DB 를 바꿔 수정 → 목록 · 상세가 새 DB');

    // 이전 기동에서 저장해 스케줄러에 없는 스케줄도 수정 저장하면 다시 등록된다
    const old = ((state().jobs ?? {}) as Record<string, string>)['ddl-backups'];
    if (old) {
      const oldJob = (await manager.fetchJobs('ddl-backups', search(`${tag}-ddl-backups`))).list.find((item) => item.jobUid === old)!;
      await manager.saveJob('ddl-backups', oldJob);
      // 앞선 테스트의 지금 실행(RUN) 트리거가 남아 있을 수 있어 주기 트리거만 센다
      expect((await manager.fetchJobDetail(old)).triggerList.filter((trigger) => !String(trigger.triggerGroup).startsWith('simpleRun')).length).toBe(1);
      ok('스케줄러에 없는 스케줄을 수정 저장 → 트리거가 다시 등록된다');
    }
  });
});
