import type { ColumnInfo } from '../apis';

/* 객체 메뉴의 SQL 만들기(기존 컨텍스트 메뉴 select / insert / update / delete 기본 템플릿) */

export type SqlKind = 'selectStar' | 'select' | 'selectCount' | 'insert' | 'update' | 'delete' | 'drop';

/** 객체 메뉴 sql ▸ 항목 이름(기존 컨텍스트 메뉴와 같다) */
export const SQL_KIND_LABEL: Record<SqlKind, string> = {
  selectStar: 'select *',
  select: 'select column',
  selectCount: 'select count',
  insert: 'insert',
  update: 'update',
  delete: 'delete',
  drop: 'drop',
};

/** 테이블 메뉴 순서(기존과 같다). 뷰는 selectStar / select 만 */
export const TABLE_SQL_KINDS: SqlKind[] = ['selectStar', 'select', 'selectCount', 'insert', 'update', 'delete', 'drop'];
export const VIEW_SQL_KINDS: SqlKind[] = ['selectStar', 'select'];

/** 데이터 건수 조회(기존 데이터 보기 ▸ 건수) */
export function countObjectSql(name: string): string {
  return `select count(1) CNT from ${name}`;
}

function isKey(column: ColumnInfo): boolean {
  return /PK|PRIMARY/i.test(column.constraints ?? '');
}

/** 기본 키 컬럼(없으면 첫 컬럼)으로 WHERE 절 */
function whereClause(columns: ColumnInfo[]): string {
  const keys = columns.filter(isKey);
  const targets = keys.length > 0 ? keys : columns.slice(0, 1);
  if (targets.length === 0) return '';
  return `\nWHERE ${targets.map((column) => `${column.name} = #{${column.name}}`).join('\n  AND ')}`;
}

/** 표 이름과 컬럼으로 SQL 만들기. 값 자리는 VarSQL SQL 파라미터 #{이름} 형식 */
export function generateSql(kind: SqlKind, tableName: string, columns: ColumnInfo[]): string {
  const names = columns.map((column) => column.name);
  switch (kind) {
    case 'selectStar':
      return `SELECT *\nFROM ${tableName};`;
    case 'selectCount':
      return `SELECT COUNT(1)\nFROM ${tableName};`;
    case 'drop':
      return `DROP TABLE ${tableName};`;
    case 'select':
      return `SELECT ${names.length > 0 ? names.join('\n     , ') : '*'}\nFROM ${tableName}${whereClause(columns)};`;
    case 'insert':
      return `INSERT INTO ${tableName} (\n  ${names.join('\n, ')}\n) VALUES (\n  ${names.map((name) => `#{${name}}`).join('\n, ')}\n);`;
    case 'update': {
      const keys = new Set(columns.filter(isKey).map((column) => column.name));
      const sets = columns.filter((column) => !keys.has(column.name)).map((column) => `${column.name} = #{${column.name}}`);
      return `UPDATE ${tableName}\nSET ${(sets.length > 0 ? sets : names.map((name) => `${name} = #{${name}}`)).join('\n  , ')}${whereClause(columns)};`;
    }
    case 'delete':
      return `DELETE FROM ${tableName}${whereClause(columns)};`;
    default:
      return '';
  }
}

/** 메타 정보 컬럼 메뉴의 SQL(기존 generateSQL: select / selectWhere / insert / update) */
export type ColumnSqlKind = 'select' | 'selectWhere' | 'insert' | 'update';

export const COLUMN_SQL_KINDS: ColumnSqlKind[] = ['select', 'selectWhere', 'insert', 'update'];

/** 고른 컬럼만으로 SQL 만들기. select 는 WHERE 없이, selectWhere 는 컬럼마다 = '' 조건 */
export function generateColumnSql(kind: ColumnSqlKind, tableName: string, columns: ColumnInfo[]): string {
  const names = columns.map((column) => column.name);
  if (kind === 'select') return `SELECT ${names.join('\n     , ')}\nFROM ${tableName}`;
  if (kind === 'selectWhere') {
    return `SELECT ${names.join('\n     , ')}\nFROM ${tableName}\nWHERE ${names.map((name) => `${name} = ''`).join('\n  AND ')}`;
  }
  return generateSql(kind, tableName, columns);
}
