import type { ColumnInfo } from '@/pages/database/workspace/apis';
import { describe, expect, it } from 'vitest';
import { pickColumns } from '@/pages/database/workspace/panels/MetadataPanel';
import { generateColumnSql } from '@/pages/database/workspace/tools/sqlGen';

const COLUMNS = [{ name: 'ID', constraints: 'PK' }, { name: 'NAME' }, { name: 'LINK' }] as ColumnInfo[];

describe('메타 정보 우클릭 메뉴', () => {
  it('선택한 행(목록 순서), 선택 밖을 우클릭하면 그 행만', () => {
    expect(pickColumns(COLUMNS, ['LINK', 'ID']).map((column) => column.name)).toEqual(['ID', 'LINK']);
    expect(pickColumns(COLUMNS, ['LINK', 'ID'], 'ID').map((column) => column.name)).toEqual(['ID', 'LINK']);
    expect(pickColumns(COLUMNS, ['LINK'], 'NAME').map((column) => column.name)).toEqual(['NAME']);
  });

  it('고른 컬럼으로 select / selectWhere / update 를 만든다', () => {
    expect(generateColumnSql('select', 'T', COLUMNS.slice(1))).toBe('SELECT NAME\n     , LINK\nFROM T');
    expect(generateColumnSql('selectWhere', 'T', COLUMNS.slice(0, 2))).toBe('SELECT ID\n     , NAME\nFROM T\nWHERE ID = \'\'\n  AND NAME = \'\'');
    expect(generateColumnSql('update', 'T', COLUMNS.slice(0, 2))).toBe('UPDATE T\nSET NAME = #{NAME}\nWHERE ID = #{ID};');
  });
});
