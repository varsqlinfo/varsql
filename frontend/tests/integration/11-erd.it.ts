import { beforeAll, describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import * as toolApis from '@/pages/database/workspace/apis/tools';
import { parseErdDoc, withSchema } from '@/pages/database/workspace/tools/erd/erdModel';
import { failure, loginAs, note, Q, readState, runTag, saveState, track } from './support';

/*
 * ERD 저장(VTERD) · 이력(VTERD_HISTORY).
 * 저장하면 버전이 오르고 바뀌기 전 값이 이력으로 남는지, 오래된 버전 / 잘못된 값이 409 / 422 로 거절되는지 본다.
 */
const tools = track('pages/database/workspace/apis/tools', toolApis);
const tag = runTag();

function ok(title: string, detail = '') {
  note('pages/database/workspace/apis/tools#saveErd', 'erd', title, true, detail);
}

beforeAll(async () => {
  await loginAs('user');
  // conuid 는 로그인할 때마다 새로 만들어진다
  const { fetchConnections } = await import('@/pages/user/main/apis');
  const connections = await fetchConnections();
  saveState({ userConuid: connections.find((item) => item.name.toLowerCase().includes('test'))?.conuid });
});

describe('ERD 저장 · 이력', () => {
  it('저장 → 버전 증가 → 이전 값이 이력에 남고, 이력에서 그 값을 다시 읽는다', async () => {
    const conuid = String(readState().userConuid);
    const schema = String(readState().wsSchema ?? readState().schema ?? 'PUBLIC');

    // 지금 저장된 값(이전 실행의 것일 수 있다) 위에 이번 실행의 표를 넣는다
    const before = await tools.fetchSavedErd(conuid);
    const baseVersion = before?.version ?? 0;
    const table = `${tag}_ERD_${Date.now()}`.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const json = (name: string) => ({ version: 1, viewMode: 'physical' as const, tables: [{ name, colList: [{ name: 'ID', typeAndLength: 'INTEGER', constraints: 'PK' }] }], relations: [], positions: { [name]: { x: 10, y: 20 } }, collapsed: [] });
    const firstVal = JSON.stringify(withSchema(parseErdDoc(before?.erdVal), schema, json(table)));
    const v1 = await tools.saveErd(conuid, firstVal, baseVersion);
    expect(v1).toBe(baseVersion + 1);

    const secondVal = JSON.stringify(withSchema(parseErdDoc(firstVal), schema, json(`${table}_2`)));
    const v2 = await tools.saveErd(conuid, secondVal, v1);
    expect(v2).toBe(v1 + 1);

    const saved = (await tools.fetchSavedErd(conuid))!;
    expect(saved.version).toBe(v2);
    expect(saved.erdVal).toBe(secondVal);
    expect(saved.updId).toBeTruthy();
    expect(parseErdDoc(saved.erdVal).schemas[schema].tables[0].name).toBe(`${table}_2`);
    ok('ERD 저장: 버전 증가, 저장 값 그대로 조회', `v${baseVersion} → v${v2}`);

    // 이력: 최근 버전부터. v1 의 값이 남아 있다
    const histories = await tools.fetchErdHistories(conuid, Q);
    expect(histories.list[0].version).toBe(v1);
    expect(histories.list[0].erdVal ?? null).toBeNull();
    const detail = await tools.fetchErdHistory(conuid, histories.list[0].histSeq);
    expect(detail.erdVal).toBe(firstVal);
    if (baseVersion > 0) expect(histories.list[1].version).toBe(baseVersion);
    ok('ERD 이력: 저장할 때마다 이전 값 보관', `이력 ${histories.pagination?.totalCount ?? histories.list.length} 건`);
  });

  it('오래된 버전은 409(지금 버전 안내), JSON 이 아닌 값은 422, 없는 이력은 404', async () => {
    const conuid = String(readState().userConuid);
    const saved = (await tools.fetchSavedErd(conuid))!;

    const stale = await failure(() => tools.saveErd(conuid, saved.erdVal!, saved.version - 1));
    expect(stale.resultCode).toBe(ResultCode.DUPLICATES);
    expect((stale.body as { item?: { version?: number } } | null)?.item?.version).toBe(saved.version);

    const invalid = await failure(() => tools.saveErd(conuid, 'not json', saved.version));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);

    const missing = await failure(() => tools.fetchErdHistory(conuid, 999999999));
    expect(missing.resultCode).toBe(ResultCode.NOT_FOUND);

    // 거절된 뒤에도 저장 값은 그대로다
    expect((await tools.fetchSavedErd(conuid))!.version).toBe(saved.version);
    ok('ERD 저장 거절: 409 / 422 / 404', '');
  });
});
