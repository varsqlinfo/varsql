import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/common/components/SqlEditor/monaco', () => ({ monaco: {} }));

const { conuidOfModelPath, describeAt, findObjectAt, hoverMarkdown, invalidateCompletion, setCompletionSource, suggest } = await import('@/pages/database/workspace/sqlCompletion');

const tables = {
  PUBLIC: [
    { name: 'TB_BOARD', type: 'table' as const, remarks: '게시판', columns: [{ name: 'BOARD_ID', typeAndLength: 'BIGINT' }, { name: 'TITLE', typeAndLength: 'VARCHAR(200)' }] },
    { name: 'MENU', type: 'table' as const },
  ],
  OTHER: [{ name: 'T_OTHER', type: 'table' as const, columns: [{ name: 'OID' }] }],
};

function source(dbType = 'H2') {
  const loadObjects = vi.fn(async (type: string, target: string) => (type === 'table' ? tables[target as keyof typeof tables] ?? [] : []));
  const loadColumns = vi.fn(async () => [{ name: 'MENU_ID' }, { name: 'MENU_NAME' }]);
  setCompletionSource('C1', { dbType, schema: 'PUBLIC', defaultSchema: 'PUBLIC', schemas: ['PUBLIC', 'OTHER'], loadObjects, loadColumns });
  return { loadObjects, loadColumns };
}

/** `|` 가 커서 */
async function at(sql: string, conuid: string | null = 'C1') {
  const [before, after = ''] = sql.split('|');
  return suggest(conuid, before!, after);
}
const labels = async (sql: string) => (await at(sql)).map((item) => item.label);
const ofKind = async (sql: string, kind: string) => (await at(sql)).filter((item) => item.kind === kind).map((item) => item.label);

describe('SQL 자동완성', () => {
  afterEach(() => setCompletionSource('C1', null));

  it('편집기 모델 경로에서 DB 를 안다', () => {
    expect(conuidOfModelPath('/varsql-sql/C1/abc.sql')).toBe('C1');
    expect(conuidOfModelPath('/other.sql')).toBeNull();
  });

  it('from / join / update / insert into / delete from 뒤에는 테이블이 먼저', async () => {
    source();
    for (const sql of ['select * from |', 'select * from TB_BOARD b join |', 'update |', 'insert into |', 'delete from |']) {
      const list = await at(sql);
      expect([sql, list.slice(0, 2).map((item) => item.label)]).toEqual([sql, ['TB_BOARD', 'MENU']]);
      expect(list.some((item) => item.kind === 'column')).toBe(false);
    }
    // 스키마가 여럿이면 스키마도 준다
    expect(await ofKind('select * from |', 'schema')).toEqual(['PUBLIC', 'OTHER']);
  });

  it('select / where / on / set 뒤에는 그 문의 테이블 컬럼이 먼저', async () => {
    source();
    expect((await labels('select | from TB_BOARD b')).slice(0, 3)).toEqual(['BOARD_ID', 'TITLE', 'b']);
    expect((await labels('select * from TB_BOARD b where |')).slice(0, 3)).toEqual(['BOARD_ID', 'TITLE', 'b']);
    expect((await labels('update TB_BOARD set |')).slice(0, 2)).toEqual(['BOARD_ID', 'TITLE']);
    expect((await labels('insert into TB_BOARD (|')).slice(0, 2)).toEqual(['BOARD_ID', 'TITLE']);
    expect((await labels('delete from TB_BOARD where |')).slice(0, 2)).toEqual(['BOARD_ID', 'TITLE']);
    // 컬럼 자리에는 함수도 나온다(테이블은 나오지 않는다)
    const list = await at('select * from TB_BOARD b where |');
    expect(list.some((item) => item.kind === 'function' && item.label === 'COUNT')).toBe(true);
    expect(list.some((item) => item.kind === 'table')).toBe(false);
  });

  it('이름이 올 자리가 아니면 다음 절 키워드', async () => {
    source();
    expect((await labels('select * from TB_BOARD b |'))[0]).toBe('WHERE');
    expect((await labels('select BOARD_ID |'))[0]).toBe('FROM');
    expect((await labels('update TB_BOARD |'))[0]).toBe('SET');
    expect((await labels('insert |'))).toEqual(['INTO']);
    expect((await labels('insert into TB_BOARD (BOARD_ID) |'))[0]).toBe('VALUES');
    expect((await labels('delete |'))).toEqual(['FROM']);
    expect((await labels('delete from TB_BOARD |'))).toContain('WHERE');
    expect((await labels('select * from TB_BOARD where BOARD_ID = 1 |')).slice(0, 2)).toEqual(['AND', 'OR']);
    expect((await labels('|'))).toEqual(expect.arrayContaining(['SELECT', 'INSERT INTO', 'UPDATE', 'DELETE FROM']));
    // 다음 문은 앞 문을 따르지 않는다
    expect((await labels('select * from MENU; |'))).toContain('SELECT');
  });

  it('별칭. / 테이블. 뒤에는 컬럼만(컬럼이 없던 테이블은 읽어 온다)', async () => {
    const { loadColumns } = source();
    expect(await labels('select b.| from TB_BOARD b')).toEqual(['BOARD_ID', 'TITLE']);
    expect(await labels('select * from MENU where MENU.|')).toEqual(['MENU_ID', 'MENU_NAME']);
    expect(await labels('select m.| from menu m')).toEqual(['MENU_ID', 'MENU_NAME']);
    // 같은 테이블의 컬럼은 한 번만 읽는다
    expect(loadColumns).toHaveBeenCalledTimes(1);
  });

  it('스키마. 뒤에는 그 스키마의 테이블, 스키마.테이블. 뒤에는 컬럼', async () => {
    source();
    expect(await labels('select * from OTHER.|')).toEqual(['T_OTHER']);
    expect(await labels('select OTHER.T_OTHER.| from OTHER.T_OTHER')).toEqual(['OID']);
    expect(await labels('select nothing.|')).toEqual([]);
  });

  it('서브쿼리 / CTE: 범위에 맞는 테이블과 내보내는 컬럼', async () => {
    source();
    // 서브쿼리 안에서는 안쪽 테이블의 컬럼이 먼저, 바깥 테이블도 쓸 수 있다
    const inner = await ofKind('select * from TB_BOARD b where b.BOARD_ID in (select | from OTHER.T_OTHER o)', 'column');
    expect(inner).toEqual(['OID', 'BOARD_ID', 'TITLE']);
    // 닫힌 서브쿼리의 테이블은 보이지 않는다
    expect(await ofKind('select * from TB_BOARD b where b.BOARD_ID in (select OID from OTHER.T_OTHER) and |', 'column')).toEqual(['BOARD_ID', 'TITLE']);
    // CTE 는 테이블 후보이고 컬럼을 안다
    expect((await labels('with recent as (select BOARD_ID as id, TITLE from TB_BOARD) select * from |'))[0]).toBe('recent');
    expect(await labels('with recent as (select BOARD_ID as id, TITLE from TB_BOARD) select r.| from recent r')).toEqual(['id', 'TITLE']);
    expect(await labels('select t.| from (select BOARD_ID, TITLE as nm from TB_BOARD) t')).toEqual(['BOARD_ID', 'nm']);
  });

  it('DB 종류에 따라 문법이 다르다', async () => {
    source('MYSQL');
    expect(await labels('select * from MENU order by MENU_ID |')).toContain('LIMIT');
    setCompletionSource('C1', null);
    source('ORACLE');
    const oracle = await labels('select * from MENU order by MENU_ID |');
    expect(oracle).not.toContain('LIMIT');
    expect(oracle).toContain('FETCH');
    expect((await at('select * from MENU where |')).some((item) => item.label === 'NVL')).toBe(true);
  });

  it('문자열 / 주석 안에서는 후보가 없다', async () => {
    source();
    expect(await labels('select * from MENU where MENU_NAME = \'a|\'')).toEqual([]);
    expect(await labels('select * from MENU -- note |')).toEqual([]);
  });

  it('객체 목록은 스키마마다 한 번 읽고, 새로 고치면 다시 읽는다', async () => {
    const { loadObjects } = source();
    await labels('select * from |');
    await labels('select * from |');
    expect(loadObjects).toHaveBeenCalledTimes(2); // table + view
    invalidateCompletion('C1');
    await labels('select * from |');
    expect(loadObjects).toHaveBeenCalledTimes(4);
  });

  it('가리킨 이름이 보고 있는 스키마의 테이블이면 그 객체와 범위를 준다(Ctrl + 클릭)', async () => {
    source();
    const line = 'select b.TITLE from PUBLIC.tb_board b, "MENU" m, OTHER.T_OTHER o';
    const at = (text: string, offset = 1) => findObjectAt('C1', line, line.indexOf(text) + 1 + offset);
    // 대소문자를 가리지 않고, 이름의 처음 · 끝 위치도 찾는다
    expect(await at('tb_board')).toMatchObject({ object: { name: 'TB_BOARD', type: 'table' }, startColumn: line.indexOf('tb_board') + 1, endColumn: line.indexOf('tb_board') + 9 });
    expect((await at('tb_board', 0))?.object.name).toBe('TB_BOARD');
    expect((await at('tb_board', 8))?.object.name).toBe('TB_BOARD');
    // 따옴표로 감싼 이름
    expect((await at('"MENU"'))?.object.name).toBe('MENU');
    // 다른 스키마의 객체, 스키마 이름, 별칭.컬럼, 키워드는 찾지 않는다
    expect(await at('T_OTHER')).toBeNull();
    expect(await at('PUBLIC')).toBeNull();
    expect(await at('TITLE')).toBeNull();
    expect(await at('select')).toBeNull();
    // DB 정보가 없는 편집기
    expect(await findObjectAt(null, line, 5)).toBeNull();
  });

  it('마우스를 올린 이름이 테이블 / 컬럼이면 설명을 준다', async () => {
    const { loadColumns } = source();
    loadColumns.mockResolvedValue([{ name: 'MENU_ID', typeAndLength: 'INT', comment: '메뉴 번호' }, { name: 'MENU_NAME' }] as never);
    const sql = 'select b.TITLE, m.menu_id, MENU_NAME, x.NOPE\nfrom TB_BOARD b join MENU m on m.MENU_ID = b.BOARD_ID\nwhere OTHER.T_OTHER is null and b.TITLE = \'MENU\'';
    const at = async (text: string, nth = 0) => {
      let offset = -1;
      for (let i = 0; i <= nth; i += 1) offset = sql.indexOf(text, offset + 1);
      const found = await describeAt('C1', sql, offset + 1);
      return found && { items: found.items, text: sql.slice(found.start, found.end) };
    };
    // 테이블 : 종류와 설명
    expect(await at('TB_BOARD')).toEqual({ items: [{ name: 'TB_BOARD', detail: 'table', comment: '게시판' }], text: 'TB_BOARD' });
    // 별칭.컬럼 : 그 테이블의 컬럼(유형, 설명). 대소문자를 가리지 않는다
    expect(await at('TITLE')).toEqual({ items: [{ name: 'TB_BOARD.TITLE', detail: 'VARCHAR(200)', comment: undefined }], text: 'TITLE' });
    expect((await at('menu_id'))?.items).toEqual([{ name: 'MENU.MENU_ID', detail: 'INT', comment: '메뉴 번호' }]);
    // 이름만 쓴 컬럼 : 이 문장의 테이블에서 찾는다
    expect((await at('MENU_NAME'))?.items).toEqual([{ name: 'MENU.MENU_NAME', detail: undefined, comment: undefined }]);
    // 별칭 : 가리키는 테이블
    expect((await at(' b ', 0)) ?? (await describeAt('C1', sql, sql.indexOf('TB_BOARD b') + 10))).toMatchObject({ items: [{ name: 'TB_BOARD' }] });
    // 다른 스키마의 테이블
    expect((await at('T_OTHER'))?.items).toEqual([{ name: 'T_OTHER', detail: 'table', comment: undefined }]);
    // 없는 컬럼, 키워드, 문자열 안은 설명이 없다
    expect(await at('NOPE')).toBeNull();
    expect(await at('select')).toBeNull();
    expect(await at('MENU', 3)).toBeNull();
    expect(await describeAt(null, sql, 10)).toBeNull();
  });

  it('말풍선 글 : 이름은 코드로, 설명의 markdown 기호는 글자 그대로', () => {
    expect(hoverMarkdown({ name: 'TB_BOARD', detail: 'table', comment: '게시판' })).toBe('`TB_BOARD` · table  \n게시판');
    expect(hoverMarkdown({ name: 'T.C', detail: 'INT' })).toBe('`T.C` · INT');
    expect(hoverMarkdown({ name: 'T.C', comment: '*a* <b>\n2줄' })).toBe('`T.C`  \n\\*a\\* \\<b\\>  \n2줄');
  });

  it('DB 정보가 없는 편집기는 키워드 / 함수만', async () => {
    expect((await at('sel|', null)).map((item) => item.label)).toContain('SELECT');
    expect(await at('select a.| from T a', null)).toEqual([]);
    expect((await at('select * from T where |', null)).some((item) => item.kind === 'function')).toBe(true);
  });
});
