/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { beforeAll, describe, expect, it } from 'vitest';
import { rawRequest } from '@/http/axios';
import * as wsApis from '@/pages/database/workspace/apis';
import * as toolApis from '@/pages/database/workspace/apis/tools';
import * as prefApis from '@/pages/user/preferences/apis';
import { isPagination, loginAs, note, outcome, Q, readState, runTag, saveState, search, track } from './support';

const ws = track('pages/database/workspace/apis', wsApis);
const tools = track('pages/database/workspace/apis/tools', toolApis);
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

describe('도구: 내보내기', () => {
  it('명세서 / DDL / 테이블 데이터 내보내기', async () => {
    const spec = await tools.fetchSpecInfo(db());
    expect(typeof spec.currentSchemaName).toBe('string');
    note('pages/database/workspace/apis/tools#fetchSpecInfo', 'normal', 'schemaList 는 스키마 보기를 켠 DB 에서만 온다', true, `schemaList ${spec.schemaList ? `${spec.schemaList.length}개` : '없음'}`);
    expect(spec.columnInfo.length).toBeGreaterThan(0);
    const schema = spec.currentSchemaName;
    const tables = await tools.fetchExportTables(db(), schema);
    expect(tables.length).toBeGreaterThan(0);
    downloads.length = 0;
    const specFile = await outcome(() => tools.downloadSpec(db(), { exportName: `${tag}-spec`, schema, sheetFlag: 'false', addTableDefinitionFlag: true, tables: tables.slice(0, 2).map((item) => ({ name: item.name })), columns: spec.columnInfo } as unknown as toolApis.SpecExport));
    note('pages/database/workspace/apis/tools#downloadSpec', 'normal', '명세서 엑셀을 받는다', specFile.ok && (downloads[0]?.size ?? 0) > 1000, specFile.ok ? `${specFile.value}, ${downloads[0]?.size} bytes` : `resultCode ${specFile.error.resultCode} ${specFile.error.message.slice(0, 80)}`);

    const ddlInfo = await tools.fetchDdlExportInfo(db());
    expect(ddlInfo.exportServiceMenu.length).toBeGreaterThan(0);
    const types = ddlInfo.exportServiceMenu.map((item) => item.contentid);
    const objects = await tools.fetchDdlObjects(db(), ddlInfo.currentSchemaName, types);
    const tableType = types.find((type) => type.toLowerCase() === 'table') ?? types[0];
    expect(objects[tableType].length).toBeGreaterThan(0);
    note('pages/database/workspace/apis/tools#fetchDdlObjects', 'normal', '객체 종류별 목록', true, `요청 ${types.join(',')} → 응답 키 ${Object.keys(objects).join(',')}`);
    downloads.length = 0;
    const ddlFile = await outcome(() => tools.downloadDdl(db(), ddlInfo.currentSchemaName, `${tag}-ddl`, { [tableType]: objects[tableType].slice(0, 2).map((item) => ({ name: item.name })) }));
    const ddlText = downloads[0] ? await downloads[0].text() : '';
    note('pages/database/workspace/apis/tools#downloadDdl', 'normal', 'DDL 파일에 CREATE 문이 있다', ddlFile.ok && ddlText.toUpperCase().includes('CREATE'), ddlFile.ok ? `${ddlFile.value}, ${ddlText.length}자` : `resultCode ${ddlFile.error.resultCode} ${ddlFile.error.message.slice(0, 80)}`);

    const dataInfo = await tools.fetchTableDataInfo(db());
    expect(typeof dataInfo.currentSchemaName).toBe('string');
    for (const exportType of ['json', 'csv', 'sql', 'xml'] as const) {
      const fileId = await outcome(() => tools.exportTableData(db(), { schema, exportType, fileName: `${tag}-data-${exportType}`, limit: 100, charset: 'UTF-8', exportItems: tables.slice(0, 2).map((item) => ({ name: item.name })) } as unknown as toolApis.TableDataExport, uid()));
      note('pages/database/workspace/apis/tools#exportTableData', 'normal', `테이블 데이터 ${exportType} 내보내기`, fileId.ok && !!fileId.value, fileId.ok ? `파일 id ${fileId.value ? '있음' : '없음'}` : `resultCode ${fileId.error.resultCode} ${fileId.error.message.slice(0, 80)}`);
    }
    const noTable = await outcome(() => tools.exportTableData(db(), { schema, exportType: 'json', fileName: 'x', limit: 10, charset: 'UTF-8', exportItems: [{ name: 'NO_SUCH_TABLE_ZZ' }] } as unknown as toolApis.TableDataExport, uid()));
    note('pages/database/workspace/apis/tools#exportTableData', 'error', '없는 테이블 내보내기', !noTable.ok, noTable.ok ? `파일 id ${String(noTable.value)}` : `resultCode ${noTable.error.resultCode}`);
  });

  it('결과 내려받기, 객체 데이터 내보내기, 가져오기', async () => {
    const table = String(state().wsTable);
    const result = (await ws.executeSql(db(), { sql: `select * from ${table}`, limit: 5, requid: uid() }))[0];
    for (const type of ['CSV', 'JSON', 'XML', 'EXCEL'] as const) {
      downloads.length = 0;
      const name = await outcome(() => tools.downloadGrid(db(), type, result.column!, result.data!, `${tag}-grid`));
      note('pages/database/workspace/apis/tools#downloadGrid', 'normal', `결과 ${type} 내려받기`, name.ok && (downloads[0]?.size ?? 0) > 0, name.ok ? `${name.value}, ${downloads[0]?.size} bytes` : `resultCode ${name.error.resultCode} ${name.error.message.slice(0, 80)}`);
    }
    const columns = await ws.fetchObjectColumns(db(), 'table', table);
    const currentSchema = (await tools.fetchSpecInfo(db())).currentSchemaName;
    for (const exportType of ['SQL', 'CSV', 'JSON', 'XML', 'EXCEL'] as const) {
      const fileId = await outcome(() => tools.exportObjectData(db(), { objectName: table, exportObjectName: `${tag}-${table}`, exportType, charset: 'UTF-8', limit: 50, conditionQuery: '', schema: currentSchema, columnInfo: columns.map((column) => ({ name: column.name })) } as unknown as toolApis.ObjectDataExport, uid()));
      note('pages/database/workspace/apis/tools#exportObjectData', 'normal', `객체 데이터 ${exportType} 내보내기`, fileId.ok && !!fileId.value, fileId.ok ? `파일 id ${fileId.value ? '있음' : '없음'}` : `resultCode ${fileId.error.resultCode} ${fileId.error.message.slice(0, 80)}`);
    }

    // 가져오기: 연동 테스트 DB 의 표에 SQL 파일로 넣는다
    const itTable = String(state().itTable);
    const importId = 1000 + (Math.floor(Date.now() / 1000) % 100000);
    const sqlFile = new File([`insert into ${itTable} (id, name, memo) values (${importId}, '가져오기로 넣은 행', '${tag}');\n`], `${tag}-import.sql`, { type: 'text/plain' });
    const uploaded = await tools.uploadImportFiles(itdb(), 'sql', [sqlFile]);
    expect(uploaded.length).toBe(1);
    expect(uploaded[0]).toEqual(expect.objectContaining({ fileId: expect.any(String), fileName: expect.any(String) }));
    const imported = await tools.importFiles(itdb(), 'sql', [uploaded[0].fileId], uid());
    expect(imported.length).toBe(1);
    note('pages/database/workspace/apis/tools#importFiles', 'normal', 'SQL 파일 올리기 → 가져오기', tools.importSucceeded(imported[0]), `응답 ${JSON.stringify(imported[0]).slice(0, 140)}`);
    const rows = (await ws.executeSql(itdb(), { sql: `select * from ${itTable} where id = ${importId}`, limit: 10, requid: uid() }))[0].data ?? [];
    note('pages/database/workspace/apis/tools#importFiles', 'crud', '가져온 행이 DB 에 있다', rows.length === 1, `id ${importId}, ${rows.length}건`);
    const badType = await outcome(() => tools.uploadImportFiles(itdb(), 'sql', [new File(['x'], 'bad.exe', { type: 'application/octet-stream' })]));
    note('pages/database/workspace/apis/tools#uploadImportFiles', 'validation', '확장자 .exe 올리기', !badType.ok, badType.ok ? `올라감 ${badType.value.length}건` : `resultCode ${badType.error.resultCode}`);
  });
});

describe('도구: 유틸', () => {
  it('DDL 변환, 테이블 DDL 만들기, 여러 DB, ERD, 템플릿, 용어집 / History', async () => {
    const convert = await tools.fetchDdlConvertInfo(db());
    expect(typeof convert.currentSchemaName).toBe('string');
    const column = await tools.fetchColumnSearchInfo(db());
    expect(typeof column.currentSchemaName).toBe('string');
    const table = String(state().wsTable);
    const dbTypes = ((convert as unknown as { dbTypeList?: unknown[] }).dbTypeList ?? []) as unknown[];
    note('pages/database/workspace/apis/tools#fetchDdlConvertInfo', 'normal', '변환 대상 DB 종류 목록', dbTypes.length > 0, `${dbTypes.length}개, 첫 항목 ${JSON.stringify(dbTypes[0])?.slice(0, 80)}`);
    const first = dbTypes.find((type) => /mysql|maria/i.test(JSON.stringify(type))) ?? dbTypes[0];
    const target = typeof first === 'string' ? first : String((first as Record<string, unknown>)?.urlprefix ?? (first as Record<string, unknown>)?.code ?? (first as Record<string, unknown>)?.name ?? 'MYSQL');
    const converted = await outcome(() => tools.convertTableDdl(db(), convert.currentSchemaName, target, [table]));
    note('pages/database/workspace/apis/tools#convertTableDdl', 'normal', `${target} 용 DDL 로 변환`, converted.ok && converted.value.length === 1 && converted.value[0].toUpperCase().includes('CREATE TABLE'), converted.ok ? `${converted.value.length}건, ${converted.value[0]?.slice(0, 50)}` : `resultCode ${converted.error.resultCode} ${converted.error.message.slice(0, 80)}`);
    const param = tools.tableTemplateParam(target, 'IT_GEN_TABLE', [
      { name: 'ID', typeName: 'INT', length: null, nullable: 'N', defaultVal: '', comment: '번호', primaryKey: true },
      { name: 'NAME', typeName: 'VARCHAR', length: 100, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false },
    ] as unknown as toolApis.GenColumn[], '연동 테스트 표');
    const created = await outcome(() => tools.createTableDdl(db(), convert.currentSchemaName, target, param));
    note('pages/database/workspace/apis/tools#createTableDdl', 'normal', '만든 DDL 에 표 이름이 있다', created.ok && created.value.toUpperCase().includes('IT_GEN_TABLE'), created.ok ? created.value.slice(0, 60) : `resultCode ${created.error.resultCode} ${created.error.message.slice(0, 80)}`);

    const multi = await tools.fetchMultiDbInfo(db());
    expect(multi.dblist.length).toBeGreaterThanOrEqual(2);
    const erd = await tools.fetchErdInfo(db());
    expect(typeof erd.currentSchemaName).toBe('string');
    const relations = await tools.fetchErdRelations(db(), erd.currentSchemaName);
    expect(Array.isArray(relations)).toBe(true);
    note('pages/database/workspace/apis/tools#fetchErdRelations', 'normal', '외래 키 관계 목록', true, `${relations.length}건 ${JSON.stringify(relations[0] ?? {}).slice(0, 100)}`);

    const rendered = await outcome(() => tools.renderTemplate(db(), 'Hello ${name}', { name: 'VarSQL' }));
    note('pages/database/workspace/apis/tools#renderTemplate', 'normal', '템플릿 ${name} 치환(JEXL)', rendered.ok && rendered.value.includes('VarSQL'), rendered.ok ? `"${rendered.value}"` : `resultCode ${rendered.error.resultCode}`);
    const badTemplate = await outcome(() => tools.renderTemplate(db(), '${', {}));
    note('pages/database/workspace/apis/tools#renderTemplate', 'error', '문법이 틀린 템플릿', !badTemplate.ok, badTemplate.ok ? `결과 "${badTemplate.value}"` : `resultCode ${badTemplate.error.resultCode}`);
    const glossary = await tools.searchGlossary(db(), search(tag));
    note('pages/database/workspace/apis/tools#searchGlossary', 'normal', '응답에 pagination 이 있는지(화면 타입은 PageResult)', isPagination(glossary.pagination), `pagination ${JSON.stringify(glossary.pagination ?? null)}`);
    note('pages/database/workspace/apis/tools#searchGlossary', 'normal', '매니저가 넣은 용어가 작업 화면 용어집에 있다', glossary.list.some((item) => item.wordAbbr === 'IT_TERM'), `${glossary.list.length}건`);
    const history = await tools.searchSqlHistory(db(), Q);
    expect(isPagination(history.pagination)).toBe(true);
    note('pages/database/workspace/apis/tools#searchSqlHistory', 'normal', '실행한 SQL 이 이력에 있다', history.list.length > 0, `total ${history.pagination?.totalCount}`);
  });
});

describe('환경설정: 내보낸 / 가져온 파일', () => {
  it('목록 / 상세 / zip 안 파일 / 내려받기 / 삭제', async () => {
    const vconnid = String(state().userPrefDb);
    const exported = await pref.fetchUserFiles('export', vconnid, search('', 50));
    expect(isPagination(exported.pagination)).toBe(true);
    note('pages/user/preferences/apis#fetchUserFiles', 'normal', '내보낸 파일 목록', exported.list.length > 0, `total ${exported.pagination?.totalCount}`);
    const imported = await pref.fetchUserFiles('import', String(state().itdb), search('', 50));
    note('pages/user/preferences/apis#fetchUserFiles', 'normal', '가져온 파일 목록', imported.list.length > 0, `total ${imported.pagination?.totalCount}`);
    if (exported.list.length === 0) return;
    let zipChecked = false;
    let textChecked = false;
    for (const file of exported.list.slice(0, 12)) {
      const detail = await outcome(() => pref.fetchUserFileDetail(file.fileId));
      if (!detail.ok) {
        note('pages/user/preferences/apis#fetchUserFileDetail', 'normal', `파일 상세 ${file.fileName}`, false, `resultCode ${detail.error.resultCode}`);
        continue;
      }
      if (detail.value.kind === 'zip' && !zipChecked && detail.value.entries.length > 0) {
        const entry = await outcome(() => pref.fetchZipEntry(file.fileId, detail.value.kind === 'zip' ? detail.value.entries[0].fileName : ''));
        zipChecked = true;
        note('pages/user/preferences/apis#fetchZipEntry', 'normal', 'zip 안의 파일 내용을 읽는다', entry.ok && entry.value.length > 0, entry.ok ? `${detail.value.entries[0].fileName}, ${entry.value.length}자` : `resultCode ${entry.error.resultCode}`);
      }
      if (detail.value.kind === 'text' && !detail.value.binary && !textChecked) {
        textChecked = true;
        note('pages/user/preferences/apis#fetchUserFileDetail', 'normal', '텍스트 파일 내용을 읽는다', detail.value.content.length > 0, `${file.fileName}, ${detail.value.content.length}자`);
      }
    }
    // 내려받기 주소(화면은 주소로 바로 연다)
    const url = pref.fileDownloadUrl(exported.list[0].fileId);
    const response = await rawRequest<Blob>({ url, method: 'get', baseURL: '', responseType: 'blob', validateStatus: () => true });
    note('pages/user/preferences/apis#fileDownloadUrl', 'normal', `GET ${url.replace(exported.list[0].fileId, '{fileId}')}`, response.status === 200 && (response.data as Blob).size > 0, `http ${response.status}, ${(response.data as Blob).size} bytes`);

    // 삭제는 마지막 파일 하나만(같은 종류가 여러 개 남는다)
    const total = exported.pagination!.totalCount;
    const last = exported.list[exported.list.length - 1];
    await pref.deleteUserFiles([last.fileId]);
    const after = (await pref.fetchUserFiles('export', vconnid, search('', 50))).pagination!.totalCount;
    note('pages/user/preferences/apis#deleteUserFiles', 'crud', '파일 하나 삭제 → 전체 건수 1 감소', after === total - 1, `${total} → ${after}`);
    const none = await outcome(() => pref.fetchUserFileDetail('no-such-file'));
    note('pages/user/preferences/apis#fetchUserFileDetail', 'error', '없는 파일 id', !none.ok, none.ok ? JSON.stringify(none.value).slice(0, 80) : `resultCode ${none.error.resultCode}`);
  });
});
