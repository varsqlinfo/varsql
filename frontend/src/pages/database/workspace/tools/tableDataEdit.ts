import type { ResultColumn, SqlResult } from '../apis';
import type { TableEditInfo, TableRowEdit } from '../apis/tools';
import { t } from '@/common/i18n';

/** 수정 화면의 행 하나 */
export interface EditRow {
  /** 행 식별자(ROWID 방식) */
  rowId: string | null;
  /** 조회한 값(컬럼 이름 → 값) */
  original: Record<string, unknown>;
}

/** 수정 화면의 컬럼(조회 결과 순서) */
export interface EditColumn {
  name: string;
  typeName: string;
  editable: boolean;
  /** 긴 글 컬럼(CLOB 등). 표의 칸에서는 고치지 않고 폼의 여러 줄 입력칸에서 고친다 */
  longText: boolean;
  primaryKey: boolean;
  number: boolean;
  /** 행을 추가할 때 값을 꼭 적어야 하는 컬럼 */
  required: boolean;
}

export interface EditData {
  columns: EditColumn[];
  rows: EditRow[];
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 글을 담는 타입 이름(드라이버가 LOB 으로 알려 주지만 값은 글인 컬럼 : PostgreSQL / MySQL 의 TEXT 등) */
const TEXT_TYPE = /CLOB|TEXT|CHAR|STRING|JSON|XML/i;

/** 줄바꿈 표기(CRLF / LF)만 다른 글인지 비교할 때 쓴다 */
const normalizeNewline = (value: string) => value.replace(/\r\n?/g, '\n');

/**
 * 폼에서 온 긴 글 값. 여러 줄 입력칸은 줄바꿈을 LF 로 바꾸므로, 줄바꿈 표기만 다르면 원래 값을 그대로 둔다(고치지 않은 값이 바뀐 것으로 저장되지 않게).
 */
export function keepLongText(current: unknown, next: unknown): string {
  const before = displayValue(current);
  const after = displayValue(next);
  return normalizeNewline(before) === normalizeNewline(after) ? before : after;
}

/** 폼에서 긴 글을 보여 줄 때 앞에서부터 보이는 글자 수 */
export const LONG_TEXT_PREVIEW = 2000;

/**
 * 폼에 보여 줄 긴 글의 앞부분. 긴 글을 입력칸에 통째로 넣으면 브라우저가 느려지거나 멈출 수 있어 앞부분만 보인다(전체는 편집기로 연다).
 */
export function previewLongText(value: unknown): string {
  const text = displayValue(value);
  return text.length > LONG_TEXT_PREVIEW ? `${text.slice(0, LONG_TEXT_PREVIEW)}\n… ${t('(전체 {0}자 가운데 앞 {1}자)', text.length, LONG_TEXT_PREVIEW)}` : text;
}

/** 조회 결과(SqlResult) → 수정 화면 데이터. 행 식별자 컬럼은 화면 컬럼에서 빼고 행마다 따로 둔다 */
export function toEditData(info: TableEditInfo, result: SqlResult | undefined): EditData {
  const resultColumns: ResultColumn[] = result?.column ?? [];
  // 조회 결과에 컬럼 정보가 없으면(빈 테이블 등) 서버가 준 컬럼으로 표를 만든다 — 행 추가는 할 수 있어야 한다
  if (resultColumns.length === 0) {
    return {
      columns: info.columns.map((column) => ({ name: column.name, typeName: column.typeName, editable: column.editable, longText: column.editable && Boolean(column.longText), primaryKey: column.primaryKey, number: false, required: Boolean(column.required) })),
      rows: [],
    };
  }
  const rowIdKey = info.rowIdColumn ? resultColumns.find((column) => sameName(column.label, info.rowIdColumn!))?.key : undefined;

  const mapped = resultColumns
    .filter((column) => column.key !== rowIdKey)
    .map((column) => {
      const meta = info.columns.find((item) => sameName(item.name, column.label));
      const typeName = meta?.typeName ?? column.dbType ?? '';
      // LOB 으로 온 컬럼은 글일 때만 고친다(BLOB 등 이진 값은 자리 표시만 와서 고칠 수 없다)
      const textLob = Boolean(meta?.longText) || TEXT_TYPE.test(typeName);
      const editable = Boolean(meta?.editable) && (!column.lob || textLob);
      return {
        key: column.key,
        column: {
          // 서버가 아는 이름(대소문자)을 쓴다
          name: meta?.name ?? column.label,
          typeName,
          editable,
          longText: editable && (Boolean(meta?.longText) || Boolean(column.lob)),
          primaryKey: Boolean(meta?.primaryKey),
          number: Boolean(column.number),
          required: Boolean(meta?.required) && editable,
        } satisfies EditColumn,
      };
    });

  const rows = (result?.data ?? []).map((item) => ({
    rowId: rowIdKey === undefined || item[rowIdKey] === null || item[rowIdKey] === undefined ? null : String(item[rowIdKey]),
    original: Object.fromEntries(mapped.map(({ key, column }) => [column.name, item[key] ?? null])),
  }));
  return { columns: mapped.map((item) => item.column), rows };
}

/**
 * 조회 SQL 에 사용자가 적은 조건을 붙인다. 앞의 WHERE 와 끝의 ; 는 떼고, 비어 있으면 그대로 돌려준다.
 * 테이블 별칭은 t 다(조건에서 컬럼 이름만 써도 된다).
 */
/** 적어 둔 조회 조건 끝에 컬럼 이름을 붙인다(머리글의 help 를 눌렀을 때). 앞에 글자가 있으면 한 칸 띄운다 */
export function appendWhereColumn(where: string, name: string): string {
  if (!name) return where;
  return !where || /\s$/.test(where) ? `${where}${name}` : `${where} ${name}`;
}

export function withWhere(selectSql: string, where: string): string {
  const condition = where.trim().replace(/;+\s*$/, '').replace(/^where\s+/i, '').trim();
  return condition ? `${selectSql} WHERE ${condition}` : selectSql;
}

/** 화면에 보여줄 글자 */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** 그리드 행의 고유 값 필드(rowIdField). 조회한 행은 r{순번}, 추가한 행은 n{순번} */
export const ROW_KEY = 'vsqlRow';
/** 행 맨 앞의 버튼 열(수정 : 폼으로 열기, 삭제 : 행 빼기). 값이 버튼의 글자가 된다 */
export const ROW_EDIT = 'vsqlEdit';
export const ROW_DELETE = 'vsqlDelete';
const rowButtons = (): GridItem => ({ [ROW_EDIT]: t('수정'), [ROW_DELETE]: t('삭제') });

/** 컬럼의 그리드 / 폼 필드 이름(컬럼 이름에는 필드 이름으로 쓸 수 없는 글자가 있을 수 있어 순번으로 만든다) */
export const fieldOf = (index: number) => `f${index}`;

export type GridItem = Record<string, unknown>;

const existingKey = (index: number) => `r${index}`;
const isNewKey = (key: unknown) => typeof key === 'string' && key.startsWith('n');

/** 조회한 행 → 그리드 행. null 은 빈 칸으로 보인다 */
/**
 * 이어 읽은 행을 뒤에 붙인다. 조회 사이에 순서가 달라져 이미 읽은 행이 다시 오면 뺀다
 * (행 식별자가 있으면 그것으로, 없으면 조회한 값 전체로 같은 행인지 본다).
 */
export function appendEditRows(data: EditData, page: EditRow[]): EditData {
  const idOf = (row: EditRow) => (row.rowId != null ? `id:${row.rowId}` : `v:${JSON.stringify(row.original)}`);
  const seen = new Set(data.rows.map(idOf));
  const added = page.filter((row) => {
    const id = idOf(row);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return added.length === 0 ? data : { columns: data.columns, rows: [...data.rows, ...added] };
}

export function toGridItems(data: EditData): GridItem[] {
  return data.rows.map((row, rowIndex) => {
    const item: GridItem = { [ROW_KEY]: existingKey(rowIndex), ...rowButtons() };
    data.columns.forEach((column, index) => {
      item[fieldOf(index)] = displayValue(row.original[column.name]);
    });
    return item;
  });
}

/** 추가할 행의 그리드 행. values 는 필드 이름(fieldOf) → 값 */
export function newGridItem(data: EditData, seq: number, values: Record<string, unknown> = {}): GridItem {
  const item: GridItem = { [ROW_KEY]: `n${seq}`, ...rowButtons() };
  data.columns.forEach((column, index) => {
    const value = values[fieldOf(index)];
    item[fieldOf(index)] = column.editable && value !== null && value !== undefined ? String(value) : '';
  });
  return item;
}

/** 요청한 행이 화면의 어느 행인지 */
export interface RowRef {
  /** 그리드 행의 고유 값(ROW_KEY) */
  key: string;
  /** 화면(그리드)의 행 번호(1 부터). 그리드에 없는 행은 처음 조회했을 때의 번호 */
  no: number;
  action: TableRowEdit['action'];
}

export interface GridDiff {
  /** 서버로 보낼 행. 조회한 행의 삭제 / 수정(조회 순서) 다음에 추가 행 */
  rows: TableRowEdit[];
  /** 요청 순번 → 화면 행 */
  refs: RowRef[];
  updated: number;
  inserted: number;
  deleted: number;
  /** 추가한 행 가운데 필수 값이 빠진 것(행 번호, 컬럼) */
  missing: { ref: RowRef; columns: string[] }[];
}

/**
 * 그리드의 현재 행과 조회한 값을 비교해 바뀐 내용을 구한다(그리드의 내부 상태에 기대지 않는다).
 * - 조회한 행이 삭제 표시(deleted : 그리드의 soft 삭제 상태 D 인 행의 키)이거나 그리드에 없으면 삭제.
 *   삭제 표시한 행은 고친 칸이 있어도 삭제만 보낸다
 * - 조회한 행의 칸이 조회한 값과 다르면 수정. 비운 칸은 NULL 로 바꾼다
 * - 추가한 행은 적은 칸만 넣는다(비운 칸은 DB 의 기본값). 아무것도 적지 않은 행은 보내지 않는다
 */
export function diffGridItems(data: EditData, items: GridItem[], deleted: ReadonlySet<string> = new Set()): GridDiff {
  const diff: GridDiff = { rows: [], refs: [], updated: 0, inserted: 0, deleted: 0, missing: [] };
  const byKey = new Map(items.map((item) => [String(item[ROW_KEY]), item]));
  const noOf = new Map(items.map((item, index) => [String(item[ROW_KEY]), index + 1]));

  data.rows.forEach((row, rowIndex) => {
    const key = existingKey(rowIndex);
    const item = byKey.get(key);
    if (!item || deleted.has(key)) {
      diff.rows.push({ action: 'DELETE', rowId: row.rowId, original: row.original, values: {} });
      diff.refs.push({ key, no: noOf.get(key) ?? rowIndex + 1, action: 'DELETE' });
      diff.deleted++;
      return;
    }
    const values: Record<string, string | null> = {};
    data.columns.forEach((column, index) => {
      if (!column.editable) return;
      const value = displayValue(item[fieldOf(index)]);
      if (value === displayValue(row.original[column.name])) return;
      values[column.name] = value === '' ? null : value;
    });
    if (Object.keys(values).length === 0) return;
    diff.rows.push({ action: 'UPDATE', rowId: row.rowId, original: row.original, values });
    diff.refs.push({ key, no: noOf.get(key) ?? rowIndex + 1, action: 'UPDATE' });
    diff.updated++;
  });

  items.filter((item) => isNewKey(item[ROW_KEY])).forEach((item) => {
    const values: Record<string, string> = {};
    data.columns.forEach((column, index) => {
      const value = displayValue(item[fieldOf(index)]);
      if (column.editable && value !== '') values[column.name] = value;
    });
    if (Object.keys(values).length === 0) return;
    const ref: RowRef = { key: String(item[ROW_KEY]), no: noOf.get(String(item[ROW_KEY])) ?? 0, action: 'INSERT' };
    diff.rows.push({ action: 'INSERT', rowId: null, original: {}, values });
    diff.refs.push(ref);
    diff.inserted++;
    const columns = data.columns.filter((column) => column.required && !(column.name in values)).map((column) => column.name);
    if (columns.length > 0) diff.missing.push({ ref, columns });
  });
  return diff;
}

/** 행을 가리키는 방법 안내 */
export function keyTypeMessage(info: TableEditInfo): string {
  if (info.keyType === 'ROWID') return t('행 식별자(ROWID)로 행을 찾아 수정합니다.');
  if (info.keyType === 'PK') return t('primary key({0})로 행을 찾아 수정합니다.', info.keyColumns.join(', '));
  return t('primary key 가 없어 모든 컬럼 값으로 행을 찾습니다. 같은 값의 행이 여러 개면 반영되지 않습니다.');
}

/** 한 건이 아니어서 되돌린 경우의 안내. displayRow 는 화면의 행 번호 */
export function notSingleRowMessage(displayRow: number, affected: number): string {
  return affected === 0
    ? t('{0}번째 행 : 수정할 행을 찾지 못했습니다(다른 곳에서 바뀌었을 수 있습니다). 모두 되돌렸습니다. 다시 조회한 뒤 수정하세요.', displayRow)
    : t('{0}번째 행 : 같은 조건의 행이 {1}건입니다. 한 건만 수정할 수 있어 모두 되돌렸습니다.', displayRow, affected);
}

/** 저장 전 확인 창에 보여줄 작업 내용 */
export function editSummary(counts: { inserted: number; updated: number; deleted: number }): string {
  return [
    counts.inserted > 0 ? t('추가 {0}행', counts.inserted) : '',
    counts.updated > 0 ? t('수정 {0}행', counts.updated) : '',
    counts.deleted > 0 ? t('삭제 {0}행', counts.deleted) : '',
  ].filter(Boolean).join(', ');
}
