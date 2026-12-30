import { convertGoldenLayoutConfig, isGoldenLayoutConfig } from '@daracl/layout';
import { describe, expect, it, vi } from 'vitest';
import { dispositionFileName, fileIdFromUrl } from '@/http/download';
import { importSucceeded, parseSetting, tableTemplateParam } from '@/pages/database/workspace/apis/tools';
import { createLayoutStorage, goldenLayoutOptions, LAYOUT_PROP, readMainSetting, savedLayout, toLayoutConfig } from '@/pages/database/workspace/layoutStorage';
import { countObjectSql, generateSql, SQL_KIND_LABEL, TABLE_SQL_KINDS, VIEW_SQL_KINDS } from '@/pages/database/workspace/tools/sqlGen';
import { columnMatcher, toGenColumns } from '@/pages/database/workspace/tools/UtilDialogs';

const COLUMNS = [
  { no: 1, name: 'ID', constraints: 'PK' },
  { no: 2, name: 'NAME' },
  { no: 3, name: 'AGE' },
];

describe('generateSql', () => {
  it('SELECT 는 컬럼과 기본 키 조건을 넣는다', () => {
    expect(generateSql('select', 'T', COLUMNS)).toBe('SELECT ID\n     , NAME\n     , AGE\nFROM T\nWHERE ID = #{ID};');
  });

  it('UPDATE 는 기본 키를 SET 에서 빼고 WHERE 에 쓴다', () => {
    expect(generateSql('update', 'T', COLUMNS)).toBe('UPDATE T\nSET NAME = #{NAME}\n  , AGE = #{AGE}\nWHERE ID = #{ID};');
  });

  it('INSERT 는 모든 컬럼을 파라미터로', () => {
    expect(generateSql('insert', 'T', COLUMNS)).toContain('VALUES (\n  #{ID}\n, #{NAME}\n, #{AGE}\n);');
  });

  it('기존 객체 메뉴 sql ▸ 항목: select * / select count / drop 은 컬럼 없이', () => {
    expect(TABLE_SQL_KINDS.map((kind) => SQL_KIND_LABEL[kind])).toEqual(['select *', 'select column', 'select count', 'insert', 'update', 'delete', 'drop']);
    expect(VIEW_SQL_KINDS.map((kind) => SQL_KIND_LABEL[kind])).toEqual(['select *', 'select column']);
    expect(generateSql('selectStar', 'T', [])).toBe('SELECT *\nFROM T;');
    expect(generateSql('selectCount', 'T', [])).toBe('SELECT COUNT(1)\nFROM T;');
    expect(generateSql('drop', 'T', [])).toBe('DROP TABLE T;');
    expect(countObjectSql('S.T')).toBe('select count(1) CNT from S.T');
  });

  it('기본 키가 없으면 첫 컬럼으로 DELETE 조건을 만든다', () => {
    expect(generateSql('delete', 'T', [{ no: 1, name: 'A' }, { no: 2, name: 'B' }])).toBe('DELETE FROM T\nWHERE A = #{A};');
  });
});

describe('tableTemplateParam', () => {
  it('기존 genTable 의 templateParam 형식으로 만든다', () => {
    const param = tableTemplateParam('H2', ' T_NEW ', [
      { name: 'ID', typeName: 'INTEGER', length: null, nullable: 'N', defaultVal: '', comment: '아이디', primaryKey: true },
      { name: ' ', typeName: 'VARCHAR', length: 10, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false },
      { name: 'NM', typeName: 'VARCHAR', length: 0, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false },
    ], '테이블');
    expect(param.objectName).toBe('T_NEW');
    expect(param.keyList).toEqual([{ columnName: 'ID', constraintName: 'pk_T_NEW', type: 'PK' }]);
    // 이름 없는 컬럼은 버리고, 길이 0 은 null
    expect(param.columnList.map((column) => [column.name, column.length])).toEqual([['ID', null], ['NM', null]]);
    expect(param.commentsList).toEqual([{ type: 'TBL', name: 'T_NEW', comment: '테이블' }, { type: 'COL', name: 'ID', comment: '아이디' }]);
    expect(param.ddlOpt).toEqual({ addDropClause: true, addLastSemicolon: true });
  });
});

describe('toGenColumns', () => {
  it('그리드 행을 테이블 생성 컬럼으로 바꾸고, PK 는 NULL 을 막는다', () => {
    expect(toGenColumns([
      { id: '1', name: 'ID', typeName: ' integer ', length: '', nullable: 'Y', defaultVal: '', comment: '', primaryKey: true },
      { id: '2', name: 'NM', typeName: 'varchar', length: '20', nullable: 'N', defaultVal: null, comment: '이름', primaryKey: false },
      { id: '3', name: 'AGE', typeName: 'INT', length: 0, nullable: 'Y', primaryKey: 'false' },
      // NULL 열은 체크박스라 참 / 거짓으로 온다
      { id: '4', name: 'A', typeName: 'INT', length: null, nullable: true, primaryKey: false },
      { id: '5', name: 'B', typeName: 'INT', length: null, nullable: false, primaryKey: false },
    ])).toEqual([
      { name: 'ID', typeName: 'INTEGER', length: null, nullable: 'N', defaultVal: '', comment: '', primaryKey: true },
      { name: 'NM', typeName: 'VARCHAR', length: 20, nullable: 'N', defaultVal: '', comment: '이름', primaryKey: false },
      { name: 'AGE', typeName: 'INT', length: null, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false },
      { name: 'A', typeName: 'INT', length: null, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false },
      { name: 'B', typeName: 'INT', length: null, nullable: 'N', defaultVal: '', comment: '', primaryKey: false },
    ]);
  });
});

describe('columnMatcher', () => {
  it('* ? 와일드카드와 부분 일치', () => {
    expect(columnMatcher('user*')('USER_ID')).toBe(true);
    expect(columnMatcher('user*')('MY_USER')).toBe(false);
    expect(columnMatcher('?D')('ID')).toBe(true);
    expect(columnMatcher('name')('USER_NAME_KO')).toBe(true);
    expect(columnMatcher('')('X')).toBe(true);
    expect(columnMatcher('a.b')('AXB')).toBe(false);
  });
});

describe('settings helpers', () => {
  it('parseSetting 은 문자열, 객체, 잘못된 값을 처리한다', () => {
    expect(parseSetting('{"a":1}', { a: 0, b: 2 })).toEqual({ a: 1, b: 2 });
    expect(parseSetting({ a: 3 }, { a: 0 })).toEqual({ a: 3 });
    expect(parseSetting('oops', { a: 0 })).toEqual({ a: 0 });
    expect(parseSetting(null, { a: 0 })).toEqual({ a: 0 });
  });

  it('다운로드 파일 이름과 fileId', () => {
    expect(dispositionFileName('attachment; filename*=UTF-8\'\'%ED%85%8C%EC%9D%B4%EB%B8%94.xlsx', 'x')).toBe('테이블.xlsx');
    expect(dispositionFileName('attachment; filename="a b.sql"', 'x')).toBe('a b.sql');
    expect(dispositionFileName(null, 'fallback')).toBe('fallback');
    expect(fileIdFromUrl('/file/download?contId=1&fileId=abc%2F1')).toBe('abc/1');
    expect(fileIdFromUrl(null)).toBeNull();
  });

  it('가져오기 성공 코드', () => {
    expect(importSucceeded({ resultCode: 'SUCCESS' })).toBe(true);
    expect(importSucceeded({ resultCode: 200 })).toBe(true);
    expect(importSucceeded({ resultCode: 'ERROR' })).toBe(false);
  });
});

const LEGACY = JSON.stringify({
  settings: {},
  content: [{
    type: 'row',
    content: [
      { type: 'column', width: 20, content: [{ type: 'component', componentName: 'dbObjectComponent', componentState: { key: 'dbObject' } }] },
      {
        type: 'column',
        width: 80,
        content: [
          { type: 'stack', content: [{ type: 'component', componentName: 'sqlEditorComponent', componentState: {} }, { type: 'component', componentName: 'pluginComponent', componentState: { key: 'glossary', nm: 'glossary' } }] },
          { type: 'component', componentName: 'sqlDataComponent', componentState: {} },
          { type: 'component', componentName: 'pluginComponent', componentState: { key: 'unknownPlugin' } },
        ],
      },
    ],
  }],
});

describe('layout storage', () => {
  it('main.database.setting 은 객체나 JSON 문자열', () => {
    expect(readMainSetting({ screenSetting: { 'main.database.setting': { mainTheme: 'dark' } } })).toEqual({ mainTheme: 'dark' });
    expect(readMainSetting({ screenSetting: { 'main.database.setting': '{"a":1}' } })).toEqual({ a: 1 });
    expect(readMainSetting({ screenSetting: { 'main.database.setting': 'broken' } })).toEqual({});
    expect(readMainSetting({ screenSetting: null })).toEqual({});
  });

  it('새 저장값이 있으면 그것을, 없으면 기존 layoutConfig 를 읽는다', () => {
    expect(savedLayout({ [LAYOUT_PROP]: { version: 1, root: null }, layoutConfig: LEGACY })).toEqual({ version: 1, root: null });
    expect(isGoldenLayoutConfig(savedLayout({ layoutConfig: LEGACY }))).toBe(true);
    expect(savedLayout({ layoutConfig: '{bad' })).toBeNull();
    expect(savedLayout({})).toBeNull();
  });

  it('기존 Golden Layout 컴포넌트를 새 패널로 바꾸고 모르는 플러그인은 버린다', () => {
    const config = convertGoldenLayoutConfig(JSON.parse(LEGACY), goldenLayoutOptions);
    const components: string[] = [];
    const walk = (node: unknown) => {
      const item = node as { type?: string; component?: string; children?: unknown[] } | null;
      if (!item) return;
      if (item.component) components.push(item.component);
      item.children?.forEach(walk);
    };
    walk(config.root);
    expect(components.sort()).toEqual(['dbObject', 'glossary', 'sqlData', 'sqlEditor']);
  });

  it('불러올 때 기존 값을 변환하고 기본 패널은 닫을 수 없게 한다', () => {
    const config = toLayoutConfig(JSON.parse(LEGACY)) as { root: unknown };
    const panels: { component: string; closable?: boolean }[] = [];
    const walk = (node: unknown) => {
      const item = node as { component?: string; closable?: boolean; children?: unknown[] } | null;
      if (!item) return;
      if (item.component) panels.push({ component: item.component, closable: item.closable });
      item.children?.forEach(walk);
    };
    walk(config.root);
    expect(panels.find((panel) => panel.component === 'sqlEditor')?.closable).toBe(false);
    expect(panels.find((panel) => panel.component === 'glossary')?.closable).not.toBe(false);
    expect(toLayoutConfig(null)).toBeNull();
  });

  it('저장된 레이아웃의 패널 이름은 지금 언어 이름으로 바꾸고, 모르는 패널은 그대로 둔다', () => {
    const saved = { root: { type: 'row', children: [
      { type: 'stack', children: [{ id: 'dbObject', component: 'dbObject', title: 'Objects' }] },
      { type: 'stack', children: [{ id: 'x', component: 'unknown', title: '그대로' }] },
    ] } };
    const config = toLayoutConfig(saved) as { root: { children: { children: { title: string }[] }[] } };
    expect(config.root.children[0].children[0].title).toBe('객체');
    expect(config.root.children[1].children[0].title).toBe('그대로');
  });

  it('저장할 때 다른 설정과 기존 layoutConfig 는 그대로 두고 새 속성만 바꾼다', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const storage = createLayoutStorage('c1', { layoutConfig: LEGACY, mainTheme: 'dark' }, save);
    const config = { version: 1, root: null } as unknown as Parameters<typeof storage.save>[0];
    await storage.save(config);
    expect(save).toHaveBeenCalledWith('c1', 'main.database.setting', JSON.stringify({ layoutConfig: LEGACY, mainTheme: 'dark', [LAYOUT_PROP]: config }));
    expect(storage.load()).toEqual(config);
    await storage.clear?.();
    expect(JSON.parse(save.mock.calls[1][2] as string)).toEqual({ layoutConfig: LEGACY, mainTheme: 'dark' });
  });
});

describe('타입 자동 완성(matchDataTypes)', async () => {
  const { matchDataTypes } = await import('@/pages/database/workspace/apis/tools');
  const types = ['VARCHAR2', 'NUMBER', 'NVARCHAR', 'CHAR', 'VARCHAR', 'INTEGER', 'TIMESTAMP'];

  it('입력이 없으면 받은 순서 그대로(DB 고유 타입이 먼저)', () => {
    expect(matchDataTypes(types, '')).toEqual(types);
    expect(matchDataTypes(types, '  ', 2)).toEqual(['VARCHAR2', 'NUMBER']);
  });

  it('입력한 글자로 시작하는 타입이 먼저, 그 다음 글자가 들어 있는 타입. 대소문자를 가리지 않는다', () => {
    expect(matchDataTypes(types, 'var')).toEqual(['VARCHAR2', 'VARCHAR', 'NVARCHAR']);
    expect(matchDataTypes(types, 'CHAR')).toEqual(['CHAR', 'VARCHAR2', 'NVARCHAR', 'VARCHAR']);
    expect(matchDataTypes(types, 'xyz')).toEqual([]);
  });
});
