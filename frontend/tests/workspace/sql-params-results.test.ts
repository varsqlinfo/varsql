import type { SqlResult } from '@/pages/database/workspace/apis';
import { describe, expect, it, vi } from 'vitest';
import { sqlParamNames } from '@/common/utils/sql';
import { isDirty, missingParams, newParamRow, parseSqlParam, serializeSqlParam } from '@/pages/database/workspace/sqlTabs';
import { createWorkspaceStore } from '@/pages/database/workspace/store';

const info = { conuid: 'C1', vname: 'db', type: 'H2', limitSelectRow: 100, maxExportCount: 1000 };
const result = (cnt: number): SqlResult[] => [{ resultCnt: cnt, column: [], data: [] } as unknown as SqlResult];

describe('SQL 파라미터', () => {
  it('SQL 에서 파라미터 이름을 찾는다(주석 제외, 속성 제외, 중복 제외)', () => {
    const sql = `-- #{commented}\nselect * from T where id = #{ id } and name = #{name, mode=IN}\n/* #{block} */ and a = #{id}`;
    expect(sqlParamNames(sql)).toEqual(['id', 'name']);
    expect(sqlParamNames('select 1')).toEqual([]);
  });

  it('동적 SQL : {{if}} / {{when}} 조건 변수, foreach collection, 함수 인수도 파라미터다', () => {
    const sql = [
      'select * from T {{where}}',
      '{{if name != null and name != \'\'}} name = #{name} {{/if}}',
      '{{if user.age > 10 && status == "Y"}} and age = #{user.age} {{/if}}',
      '{{choose}}{{when type == \'1\'}} and a = 1 {{/when}}{{/choose}}',
      'and id in {{foreach collection="ids" item="id" index="i" open="(" separator="," close=")"}}#{id}{{/foreach}}',
      '{{/where}} and reg = {{@fn:currentDate()}} and x = {{@fn:upper(code)}}',
    ].join('\n');
    expect(sqlParamNames(sql)).toEqual(['name', 'user', 'status', 'type', 'ids', 'code']);
  });

  it('저장 형식 읽기 / 쓰기는 기존 화면과 같다', () => {
    expect(parseSqlParam(null).map((row) => [row.key, row.value])).toEqual([['', '']]);
    expect(parseSqlParam('{bad').map((row) => row.key)).toEqual(['']);
    const rows = parseSqlParam('{"id":"1","name":""}');
    expect(rows.map((row) => [row.key, row.value])).toEqual([['id', '1'], ['name', '']]);
    // 이름 없는 값은 순번, 둘 다 비면 뺀다
    expect(JSON.parse(serializeSqlParam([...rows, newParamRow('', 'x'), newParamRow()]))).toEqual({ id: '1', name: '', 2: 'x' });
    expect(missingParams(['id', 'age'], rows)).toEqual(['age']);
  });

  it('파라미터만 바뀌어도 저장 안 됨으로 본다', () => {
    const params = parseSqlParam('{"id":"1"}');
    const tab = { content: 'a', savedContent: 'a', params, savedParam: serializeSqlParam(params) };
    expect(isDirty(tab)).toBe(false);
    expect(isDirty({ ...tab, params: [{ ...params[0], value: '2' }] })).toBe(true);
  });
});

describe('탭별 결과', () => {
  it('탭을 바꾸면 그 탭의 결과를 보여 주고, 실행 중 탭을 바꿔도 실행한 탭에 결과를 둔다', async () => {
    let finish: (value: SqlResult[]) => void = () => undefined;
    const executeSql = vi.fn()
      .mockResolvedValueOnce(result(1))
      .mockImplementationOnce(() => new Promise<SqlResult[]>((resolve) => {
        finish = resolve;
      }));
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });
    store.getState().setResultKey('A');
    await store.getState().runSql('select 1', { key: 'A', sqlParam: '{"id":"1"}' });
    expect(executeSql).toHaveBeenCalledWith('C1', expect.objectContaining({ sql: 'select 1', sqlParam: '{"id":"1"}' }));
    expect(store.getState().results).toEqual(result(1));

    // B 로 바꾸면 빈 결과, A 로 돌아오면 A 결과
    store.getState().setResultKey('B');
    expect(store.getState().results).toEqual([]);
    const running = store.getState().runSql('select 2', { key: 'B' });
    store.getState().setResultKey('A');
    finish(result(2));
    await running;
    expect(store.getState().results).toEqual(result(1));
    store.getState().setResultKey('B');
    expect(store.getState().results).toEqual(result(2));

    // 닫은 탭 결과는 버린다
    store.getState().dropResults(['B']);
    expect(store.getState().results).toEqual([]);
    expect(store.getState().resultKey).toBeNull();
    store.getState().setResultKey('A');
    expect(store.getState().results).toEqual(result(1));
    expect(Object.keys(store.getState().resultViews)).toEqual([]);
  });
});

describe('결과 컬럼 / 로그 도우미', () => {
  it('헤더 help 는 컬럼 이름과 타입(escape), field 이름으로 컬럼을 찾는다', async () => {
    const { findColumn, logTime, toGridFields } = await import('@/pages/database/workspace/panels/SqlResultPanel');
    const result = { column: [{ no: 1, key: 'A_1', label: 'A<1>', dbType: 'VARCHAR' }] };
    expect(toGridFields(result)[0].headerHelp).toContain('A&lt;1&gt;');
    expect(toGridFields(result)[0].headerHelp).toContain('VARCHAR');
    expect(findColumn(result, 'A_1')?.label).toBe('A<1>');
    expect(findColumn(result, 'nope')).toBeUndefined();
    expect(logTime(new Date(2026, 11, 20, 9, 5, 7, 42).getTime())).toBe('09:05:07.042');
  });
});

describe('결과 우클릭 메뉴', () => {
  it('기존 메뉴와 같은 구성: 다운로드에 "선택 데이터" 체크박스와 형식 4개', async () => {
    const { resultMenuItems } = await import('@/pages/database/workspace/panels/SqlResultPanel');
    const items = resultMenuItems();
    expect(items.filter((item) => !item.divider).map((item) => item.key)).toEqual(['copy', 'select_col', 'detail', 'download']);
    expect(items.find((item) => item.key === 'select_col')?.children?.map((item) => item.key)).toEqual(['select_col_copy', 'select_col_editor', 'select_col_val_editor']);
    const download = items.find((item) => item.key === 'download')?.children ?? [];
    // 체크박스는 처음에 꺼져 있다(전체 내려받기)
    expect(download[0]).toEqual({ key: 'sqlGridResultSelect', label: '선택 데이터', checkbox: true });
    expect(download[1]).toEqual({ divider: true });
    expect(download.slice(2).map((item) => item.key)).toEqual(['download_EXCEL', 'download_CSV', 'download_XML', 'download_JSON']);
  });
});
