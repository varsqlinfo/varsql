import type { Account } from './support';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import * as aiApis from '@/pages/admin/aiApis';
import * as adminApis from '@/pages/admin/apis';
import * as managerApis from '@/pages/manager/apis';
import { failure, isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track } from './support';

const admin = track('pages/admin/apis', adminApis);
const ai = track('pages/admin/aiApis', aiApis);
const manager = track('pages/manager/apis', managerApis);
const tag = runTag();

beforeAll(async () => {
  const me = await loginAs('admin');
  expect(me.topAuthority).toBe('ADMIN');
});

describe('관리자: 공통 / 환경', () => {
  it('DB 종류, 드라이버 클래스, JDBC URL 형식, 환경 정보, 오류 로그', async () => {
    const types = await admin.fetchDbTypes();
    expect(types.length).toBeGreaterThan(0);
    expect(types[0]).toEqual(expect.objectContaining({ typeid: expect.any(String), name: expect.any(String) }));
    // 화면(DriversPage)은 DB 종류의 name 을 값으로 쓴다
    const h2 = types.find((item) => item.name === 'h2') ?? types[0];
    const classes = await admin.fetchDriverClasses(h2.name);
    expect(classes.length).toBeGreaterThan(0);
    expect(classes[0]).toEqual(expect.objectContaining({ driverId: expect.any(String), dbdriver: expect.any(String) }));
    const formats = await admin.fetchJdbcUrlFormats();
    expect(typeof formats).toBe('object');
    const config = await admin.fetchAppConfig();
    expect(config && typeof config).toBe('object');
    const system = await admin.fetchSystemInfo();
    expect(system && typeof system).toBe('object');
    for (const category of ['title', 'cont', 'type', 'server'] as const) {
      const logs = await admin.fetchErrorLogs(Q, category);
      expect(Array.isArray(logs.list)).toBe(true);
      expect(isPagination(logs.pagination)).toBe(true);
    }
    const none = await outcome(() => admin.fetchDriverClasses('NO_SUCH_DB_TYPE'));
    note('pages/admin/apis#fetchDriverClasses', 'validation', '없는 DB 종류', true, none.ok ? `빈 목록 ${none.value.length}건` : `resultCode ${none.error.resultCode}`);
  });
});

describe('관리자: 사용자 승인 / 매니저', () => {
  it('가입한 계정을 승인하고 매니저 권한을 준다', async () => {
    const state = readState();
    const ids: Record<string, string> = {};
    for (const role of ['manager', 'user', 'guest', 'blocked']) {
      const account = state[role] as Account;
      const found = (await manager.fetchUsers(search(account.id))).list.find((item) => item.uid === account.id);
      expect(found, `${account.id} 가 사용자 목록에 있어야 한다`).toBeTruthy();
      ids[role] = found!.viewid;
    }
    saveState({ viewids: ids });
    await manager.acceptUsers([ids.manager, ids.user, ids.blocked], 'Y');
    const accepted = (await manager.fetchUsers(search((state.user as Account).id))).list.find((item) => item.viewid === ids.user)!;
    expect(accepted.acceptYn).toBe(true);
    expect(accepted.userRole).toBe('USER');
    note('pages/manager/apis#acceptUsers', 'crud', '승인하면 acceptYn true, 권한 USER', true);

    const candidates = await admin.fetchManagerCandidates(search((state.manager as Account).id));
    expect(isPagination(candidates.pagination)).toBe(true);
    const already = (await admin.fetchManagers(search((state.manager as Account).id))).list.some((item) => item.viewid === ids.manager);
    if (!already) {
      expect(candidates.list.some((item) => item.viewid === ids.manager)).toBe(true);
      await admin.updateManagerRole(ids.manager, 'add');
    }
    expect((await admin.fetchManagers(search((state.manager as Account).id))).list.some((item) => item.viewid === ids.manager)).toBe(true);

    // 권한 주기 → 빼기(차단용 계정으로 확인)
    await admin.updateManagerRole(ids.blocked, 'add');
    expect((await admin.fetchManagers(search((state.blocked as Account).id))).list.some((item) => item.viewid === ids.blocked)).toBe(true);
    await admin.updateManagerRole(ids.blocked, 'del');
    expect((await admin.fetchManagers(search((state.blocked as Account).id))).list.some((item) => item.viewid === ids.blocked)).toBe(false);
    note('pages/admin/apis#updateManagerRole', 'crud', '매니저 권한 add → 목록에 있음 → del → 없음', true);

    const bad = await outcome(() => admin.updateManagerRole('no-such-viewid', 'add'));
    note('pages/admin/apis#updateManagerRole', 'validation', '없는 사용자 id', !bad.ok, bad.ok ? '성공으로 응답' : `resultCode ${bad.error.resultCode}`);
  });
});

describe('관리자: JDBC 제공자(드라이버)', () => {
  it('목록 / 상세 / 저장(파일 올리기) / 확인 / 삭제', async () => {
    const list = await admin.fetchDrivers(Q);
    expect(isPagination(list.pagination)).toBe(true);
    expect(list.list.length).toBeGreaterThan(0);
    const first = await admin.fetchDriver(list.list[0].driverProviderId);
    expect(first.driverProviderId).toBe(list.list[0].driverProviderId);
    expect(Array.isArray(first.fileList)).toBe(true);

    const classes = await admin.fetchDriverClasses('h2');
    const h2Class = classes[0];
    const jar = process.env.VARSQL_IT_H2_JAR;
    const files = jar ? [new File([readFileSync(jar)], 'h2-it.jar', { type: 'application/java-archive' })] : [];
    const name = `${tag}-h2-driver`;
    let saved = (await admin.fetchDrivers(search(name))).list.find((item) => item.providerName === name);
    if (!saved) {
      await admin.saveDriver({ ...admin.newDriverForm(), providerName: name, dbType: 'h2', driverId: h2Class.driverId, driverClass: h2Class.dbdriver, pathType: 'file', validationQuery: 'select 1', driverDesc: '연동 테스트 드라이버' }, files, []);
      saved = (await admin.fetchDrivers(search(name))).list.find((item) => item.providerName === name);
    }
    expect(saved, '저장한 드라이버가 목록에 있어야 한다').toBeTruthy();
    const detail = await admin.fetchDriver(saved!.driverProviderId);
    expect(detail.providerName).toBe(name);
    if (files.length > 0) expect(detail.fileList.length).toBeGreaterThan(0);
    saveState({ driverProviderId: saved!.driverProviderId, driverFileId: detail.fileList[0]?.fileId ?? null });
    note('pages/admin/apis#saveDriver', 'crud', '드라이버 저장(multipart, jar 파일) → 목록 / 상세에서 확인', true, `파일 ${detail.fileList.length}개`);

    // 수정
    await admin.saveDriver({ ...admin.newDriverForm(), driverProviderId: detail.driverProviderId, providerName: name, dbType: 'h2', driverId: h2Class.driverId, driverClass: h2Class.dbdriver, pathType: 'file', validationQuery: 'select 1', driverDesc: '연동 테스트 드라이버(수정)' }, [], []);
    expect((await admin.fetchDriver(detail.driverProviderId)).driverDesc).toBe('연동 테스트 드라이버(수정)');

    const check = await outcome(() => admin.checkDriver({ ...admin.newDriverForm(), driverProviderId: detail.driverProviderId, providerName: name, dbType: 'h2', driverId: h2Class.driverId, driverClass: h2Class.dbdriver, pathType: 'file' }));
    note('pages/admin/apis#checkDriver', 'normal', '올린 jar 로 드라이버 클래스 확인', check.ok, check.ok ? '' : `resultCode ${check.error.resultCode} ${check.error.message}`);
    const badCheck = await outcome(() => admin.checkDriver({ ...admin.newDriverForm(), driverProviderId: detail.driverProviderId, providerName: name, dbType: 'h2', driverId: h2Class.driverId, driverClass: 'no.such.Driver', pathType: 'file' }));
    note('pages/admin/apis#checkDriver', 'error', '없는 드라이버 클래스', !badCheck.ok, badCheck.ok ? '성공으로 응답' : `resultCode ${badCheck.error.resultCode}`);

    // 삭제는 따로 만든 것으로 확인한다(위 데이터는 남긴다)
    const delName = `${tag}-driver-del-${Date.now()}`;
    await admin.saveDriver({ ...admin.newDriverForm(), providerName: delName, dbType: 'h2', driverId: h2Class.driverId, driverClass: h2Class.dbdriver, pathType: 'path', driverPath: 'C:/none/h2.jar' }, [], []);
    const toDelete = (await admin.fetchDrivers(search(delName))).list.find((item) => item.providerName === delName)!;
    await admin.deleteDriver(toDelete.driverProviderId);
    expect((await admin.fetchDrivers(search(delName))).list.some((item) => item.providerName === delName)).toBe(false);
    const gone = await outcome(() => admin.fetchDriver(toDelete.driverProviderId));
    note('pages/admin/apis#deleteDriver', 'crud', '삭제 후 목록에 없고 상세 조회', true, gone.ok ? `item ${JSON.stringify(gone.value)?.slice(0, 60)}` : `resultCode ${gone.error.resultCode}`);

    const invalid = await failure(() => admin.saveDriver({ ...admin.newDriverForm() }, [], []));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/admin/apis#saveDriver', 'validation', '필수 값 누락 → 422', true, `item ${JSON.stringify(invalid.body?.item)}`);
  });
});

describe('관리자: DB 연결', () => {
  it('목록 / 상세 / 연결 확인 / 저장 / 수정 / 복사 / 풀 / 비밀번호 보기 / 삭제', async () => {
    const state = readState();
    const all = await admin.fetchDatabases(search('', 100));
    expect(isPagination(all.pagination)).toBe(true);
    const testdb = all.list.find((item) => item.vname.toLowerCase().includes('test'));
    expect(testdb, '설치 때 만든 예제 DB').toBeTruthy();
    saveState({ testdb: testdb!.vconnid });
    expect((await admin.fetchDatabaseNames(search('test'))).list.some((item) => item.vconnid === testdb!.vconnid)).toBe(true);
    const providers = await admin.fetchJdbcProviders();
    expect(providers.length).toBeGreaterThan(0);
    const detail = await admin.fetchDatabase(testdb!.vconnid);
    expect(detail.vconnid).toBe(testdb!.vconnid);
    expect(detail.vurl || detail.vserverip).toBeTruthy();

    const name = `${tag}-h2`;
    const home = String(process.env.VARSQL_IT_HOME ?? '').replace(/\\/g, '/');
    const form: adminApis.DatabaseForm = {
      ...admin.newDatabaseForm(),
      vname: name,
      vdriver: detail.vdriver,
      vdbversion: detail.vdbversion,
      urlDirectYn: 'Y',
      vurl: `jdbc:h2:file:${home}/itdb/${tag};AUTO_SERVER=TRUE`,
      vid: 'sa',
      vpw: 'itdb-Pw1',
      confirmPw: 'itdb-Pw1',
      vdbschema: 'PUBLIC',
    };
    const check = await outcome(() => admin.checkDatabaseConnection(form));
    note('pages/admin/apis#checkDatabaseConnection', 'normal', '새 H2 파일 DB 연결 확인', check.ok, check.ok ? '' : `resultCode ${check.error.resultCode} ${check.error.message}`);
    const badCheck = await outcome(() => admin.checkDatabaseConnection({ ...form, vurl: 'jdbc:h2:tcp://127.0.0.1:1/none' }));
    note('pages/admin/apis#checkDatabaseConnection', 'error', '접속할 수 없는 주소', !badCheck.ok, badCheck.ok ? '성공으로 응답' : `resultCode ${badCheck.error.resultCode}`);

    let saved = (await admin.fetchDatabases(search(name))).list.find((item) => item.vname === name);
    if (!saved) {
      await admin.saveDatabase(form);
      saved = (await admin.fetchDatabases(search(name))).list.find((item) => item.vname === name);
    }
    expect(saved, '저장한 DB 연결이 목록에 있어야 한다').toBeTruthy();
    saveState({ itdb: saved!.vconnid });
    const created = await admin.fetchDatabase(saved!.vconnid);
    // 기본 스키마는 새로 저장할 때 비우고 접속 후 서버가 정한다(AdminDbMgmtServiceImpl)
    expect(created).toMatchObject({ vname: name, vid: 'sa' });
    expect(typeof created.maxSelectCount).toBe('number');
    expect(created.vpw).toBe('');
    note('pages/admin/apis#saveDatabase', 'crud', 'DB 연결 저장 → 목록 / 상세 값 일치', true);

    await admin.saveDatabase({ ...created, maxSelectCount: 5000, exportcount: 2000 });
    const updated = await admin.fetchDatabase(saved!.vconnid);
    expect(updated).toMatchObject({ maxSelectCount: 5000, exportcount: 2000, vname: name });
    note('pages/admin/apis#saveDatabase', 'crud', '수정(비밀번호 안 바꿈) → 상세 값 반영', true);

    const view = await outcome(() => admin.viewDatabasePassword(saved!.vconnid, (state.admin as Account).pw));
    note('pages/admin/apis#viewDatabasePassword', 'normal', '내 비밀번호 확인 후 DB 비밀번호 보기', view.ok && view.value === 'itdb-Pw1', view.ok ? (view.value === 'itdb-Pw1' ? '저장한 값과 같음' : '다른 값') : `resultCode ${view.error.resultCode}`);
    const viewBad = await outcome(() => admin.viewDatabasePassword(saved!.vconnid, 'wrong-password-1'));
    note('pages/admin/apis#viewDatabasePassword', 'auth', '틀린 비밀번호로 보기', !viewBad.ok, viewBad.ok ? `item ${JSON.stringify(viewBad.value)}` : `resultCode ${viewBad.error.resultCode}`);

    await admin.resetDatabasePool(saved!.vconnid);
    await admin.closeDatabasePool(saved!.vconnid);
    await admin.resetDatabasePool(saved!.vconnid);

    const copyId = await admin.copyDatabase(saved!.vconnid);
    expect(typeof copyId).toBe('string');
    const copy = await admin.fetchDatabase(copyId);
    expect(copy.vurl).toBe(created.vurl);
    await admin.deleteDatabase(copyId);
    expect((await admin.fetchDatabases(search(name, 100))).list.some((item) => item.vconnid === copyId)).toBe(false);
    const gone = await outcome(() => admin.fetchDatabase(copyId));
    note('pages/admin/apis#deleteDatabase', 'crud', '복사 → 삭제 → 목록에 없음. 삭제한 id 상세', true, gone.ok ? `빈 값(vname "${gone.value.vname}")` : `resultCode ${gone.error.resultCode}`);

    const invalid = await failure(() => admin.saveDatabase({ ...admin.newDatabaseForm() }));
    expect(invalid.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/admin/apis#saveDatabase', 'validation', '필수 값 누락 → 422', true, `item ${JSON.stringify(invalid.body?.item)}`);
    const pwMismatch = await outcome(() => admin.saveDatabase({ ...form, vname: `${name}-x`, confirmPw: 'other' }));
    note('pages/admin/apis#saveDatabase', 'validation', '비밀번호 확인 불일치', !pwMismatch.ok, pwMismatch.ok ? '저장됨' : `resultCode ${pwMismatch.error.resultCode}`);
    const noDb = await outcome(() => admin.deleteDatabase('no-such-vconnid'));
    note('pages/admin/apis#deleteDatabase', 'error', '없는 id 삭제', !noDb.ok, noDb.ok ? '성공으로 응답' : `resultCode ${noDb.error.resultCode}`);
  });

  it('DB 매니저 지정', async () => {
    const state = readState();
    const ids = state.viewids as Record<string, string>;
    for (const vconnid of [state.testdb as string, state.itdb as string]) {
      const before = await admin.fetchDbManagers(vconnid);
      if (!before.some((item) => item.viewid === ids.manager)) {
        const after = await admin.updateDbManagers(vconnid, [ids.manager], 'add');
        expect(after.some((item) => item.viewid === ids.manager)).toBe(true);
      }
      expect((await admin.fetchDbManagers(vconnid)).some((item) => item.viewid === ids.manager)).toBe(true);
    }
    // 추가 → 빼기(차단용 계정은 매니저가 아니다)
    await admin.updateManagerRole(ids.blocked, 'add');
    const added = await admin.updateDbManagers(state.itdb as string, [ids.blocked], 'add');
    expect(added.some((item) => item.viewid === ids.blocked)).toBe(true);
    const removed = await admin.updateDbManagers(state.itdb as string, [ids.blocked], 'del');
    expect(removed.some((item) => item.viewid === ids.blocked)).toBe(false);
    await admin.updateManagerRole(ids.blocked, 'del');
    note('pages/admin/apis#updateDbManagers', 'crud', 'DB 매니저 add → 목록 → del → 없음', true);
  });
});

describe('관리자: AI 설정', () => {
  it('Provider / Model 목록, 상세, 저장, 수정, 삭제, 검증', async () => {
    const providers = await ai.fetchAiProviders(Q);
    expect(isPagination(providers.pagination)).toBe(true);
    expect(providers.list.length).toBeGreaterThan(0);
    expect(typeof providers.list[0].enabledYn).toBe('boolean');
    expect(typeof providers.list[0].apiKeySaved).toBe('boolean');
    expect((await ai.fetchAiProviders(Q, 'Y')).list.every((item) => item.enabledYn)).toBe(true);
    expect((await ai.fetchAiProviders(Q, 'N')).list.every((item) => !item.enabledYn)).toBe(true);
    const names = await ai.fetchAiProviderNames();
    expect(names.length).toBeGreaterThan(0);
    expect((await ai.fetchAiProvider(providers.list[0].providerId)).providerId).toBe(providers.list[0].providerId);

    const code = `${tag}-provider`;
    let provider = (await ai.fetchAiProviders(search(code))).list.find((item) => item.providerCode === code);
    if (!provider) {
      provider = await ai.saveAiProvider({ ...ai.newAiProviderForm(), providerCode: code, providerName: '연동 테스트 Provider', apiBaseUrl: 'http://127.0.0.1:1/v1', apiVersion: '2023-06-01', apiKey: 'it-test-key', sortOrder: '90', enabledYn: 'Y', description: '연동 테스트' });
    }
    expect(provider).toMatchObject({ providerCode: code, enabledYn: true, apiKeySaved: true });
    saveState({ aiProviderId: provider.providerId });
    const updatedProvider = await ai.saveAiProvider({ ...ai.newAiProviderForm(), providerId: provider.providerId, providerCode: code, providerName: '연동 테스트 Provider(수정)', apiBaseUrl: 'http://127.0.0.1:1/v1', apiVersion: '2023-06-01', sortOrder: '91', enabledYn: 'Y', description: '연동 테스트 수정' });
    expect(updatedProvider).toMatchObject({ providerName: '연동 테스트 Provider(수정)', sortOrder: 91, apiKeySaved: true });
    expect(JSON.stringify(updatedProvider)).not.toContain('it-test-key');
    note('pages/admin/aiApis#saveAiProvider', 'crud', '저장 → 수정(키 안 바꿈) → apiKeySaved 유지, 키 값은 응답에 없음', true);

    const models = await ai.fetchAiModels(Q);
    expect(isPagination(models.pagination)).toBe(true);
    const modelCode = `${tag}-model`;
    let model = (await ai.fetchAiModels(search(modelCode), provider.providerId)).list.find((item) => item.modelCode === modelCode);
    if (!model) {
      model = await ai.saveAiModel({ ...ai.newAiModelForm(provider.providerId), modelCode, modelName: '연동 테스트 모델', description: '연동 테스트', sqlEnabledYn: 'Y', sortOrder: '1', maxOutputTokens: '1024', modelOptions: '{"temperature":0.2}', requestTimeoutMs: '5000' });
    }
    expect(model).toMatchObject({ modelCode, providerId: provider.providerId, sqlEnabledYn: true });
    expect(typeof model.maxOutputTokens).toBe('number');
    saveState({ aiModelId: model.modelId });
    const detail = await ai.fetchAiModel(model.modelId);
    expect(() => JSON.parse(detail.modelOptions || '{}') as unknown).not.toThrow();
    const updatedModel = await ai.saveAiModel({ ...ai.newAiModelForm(provider.providerId), modelId: model.modelId, modelCode, modelName: '연동 테스트 모델(수정)', description: '수정', sqlEnabledYn: 'Y', defaultYn: 'Y', sortOrder: '2', maxOutputTokens: '2048', modelOptions: '', requestTimeoutMs: '6000' });
    expect(updatedModel).toMatchObject({ modelName: '연동 테스트 모델(수정)', defaultYn: true, maxOutputTokens: 2048 });
    expect((await ai.fetchAiModels(Q, provider.providerId, 'Y')).list.some((item) => item.modelId === model!.modelId)).toBe(true);
    note('pages/admin/aiApis#saveAiModel', 'crud', '모델 저장 → 상세 → 수정 값 반영', true);

    // 삭제는 따로 만든 것으로
    const delProvider = await ai.saveAiProvider({ ...ai.newAiProviderForm(), providerCode: `${tag}-del-${Date.now()}`, providerName: '삭제 확인용', apiBaseUrl: 'http://127.0.0.1:1', apiKey: 'k', enabledYn: 'N' });
    const delModel = await ai.saveAiModel({ ...ai.newAiModelForm(delProvider.providerId), modelCode: 'del-model', modelName: '삭제 확인용' });
    const blockedDelete = await outcome(() => ai.deleteAiProvider(delProvider.providerId));
    note('pages/admin/aiApis#deleteAiProvider', 'error', '모델이 있는 Provider 삭제', true, blockedDelete.ok ? '삭제됨(모델도 함께)' : `resultCode ${blockedDelete.error.resultCode} ${blockedDelete.error.header.messageCode ?? ''}`);
    if (!blockedDelete.ok) {
      await ai.deleteAiModel(delModel.modelId);
      await ai.deleteAiProvider(delProvider.providerId);
    }
    const goneModel = await outcome(() => ai.fetchAiModel(delModel.modelId));
    expect(goneModel.ok).toBe(false);
    const goneProvider = await outcome(() => ai.fetchAiProvider(delProvider.providerId));
    expect(goneProvider.ok).toBe(false);
    note('pages/admin/aiApis#deleteAiModel', 'crud', '삭제한 모델 / Provider 상세 → 오류', true, `model ${goneModel.ok ? '' : goneModel.error.resultCode}, provider ${goneProvider.ok ? '' : goneProvider.error.resultCode}`);

    const dup = await outcome(() => ai.saveAiProvider({ ...ai.newAiProviderForm(), providerCode: code, providerName: '중복', apiKey: 'k' }));
    note('pages/admin/aiApis#saveAiProvider', 'error', '같은 providerCode 로 새로 저장', !dup.ok, dup.ok ? '저장됨' : `resultCode ${dup.error.resultCode} ${dup.error.header.messageCode ?? ''}`);
    const invalid = await outcome(() => ai.saveAiProvider({ ...ai.newAiProviderForm() }));
    note('pages/admin/aiApis#saveAiProvider', 'validation', '필수 값 누락', !invalid.ok, invalid.ok ? '저장됨' : `resultCode ${invalid.error.resultCode}, item ${JSON.stringify(invalid.error.body?.item)}`);
    const badNumber = await outcome(() => ai.saveAiModel({ ...ai.newAiModelForm(provider!.providerId), modelCode: 'bad-number', modelName: 'x', maxOutputTokens: 'abc' }));
    note('pages/admin/aiApis#saveAiModel', 'validation', '숫자 칸에 문자', !badNumber.ok, badNumber.ok ? '저장됨' : `resultCode ${badNumber.error.resultCode}`);
    const badJson = await outcome(() => ai.saveAiModel({ ...ai.newAiModelForm(provider!.providerId), modelCode: 'bad-json', modelName: 'x', modelOptions: '{oops' }));
    note('pages/admin/aiApis#saveAiModel', 'validation', 'modelOptions 가 JSON 이 아님', !badJson.ok, badJson.ok ? '저장됨' : `resultCode ${badJson.error.resultCode}`);
    const noModel = await outcome(() => ai.fetchAiModel('no-such-model'));
    note('pages/admin/aiApis#fetchAiModel', 'error', '없는 모델 id', !noModel.ok, noModel.ok ? '성공' : `resultCode ${noModel.error.resultCode}`);
  });
});
