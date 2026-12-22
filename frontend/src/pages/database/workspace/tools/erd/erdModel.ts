import type { ErdColumn, ErdJson, ErdRelation, ErdTable } from '@daracl/diagram';

/*
 * ERD 저장 값과 버전 비교.
 * VTERD 는 접속 db 하나에 한 줄이라, 스키마별 ERD 를 한 JSON 에 묶어 저장한다: { format, schemas: { 스키마: ErdJson } }
 */

export const ERD_DOC_FORMAT = 1;

/** VTERD.ERD_VAL 의 모양 */
export interface ErdDoc {
  format: number;
  /** 스키마 이름 → 그 스키마의 ERD(@daracl/diagram 의 toJSON 값) */
  schemas: Record<string, ErdJson>;
}

function isErdJson(value: unknown): value is ErdJson {
  return Boolean(value) && typeof value === 'object' && Array.isArray((value as ErdJson).tables);
}

/** 저장 값(JSON 문자열) 읽기. 비었거나 모양이 다르면 빈 문서 */
export function parseErdDoc(value: string | null | undefined): ErdDoc {
  const empty: ErdDoc = { format: ERD_DOC_FORMAT, schemas: {} };
  if (!value) return empty;
  try {
    const parsed = JSON.parse(value) as Partial<ErdDoc> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.schemas || typeof parsed.schemas !== 'object') return empty;
    const schemas: Record<string, ErdJson> = {};
    for (const [name, json] of Object.entries(parsed.schemas)) {
      if (isErdJson(json)) schemas[name] = json;
    }
    return { format: Number(parsed.format) || ERD_DOC_FORMAT, schemas };
  } catch {
    return empty;
  }
}

/** 한 스키마의 ERD 를 바꿔 넣은 새 문서(다른 스키마는 그대로) */
export function withSchema(doc: ErdDoc, schema: string, json: ErdJson): ErdDoc {
  return { format: ERD_DOC_FORMAT, schemas: { ...doc.schemas, [schema]: json } };
}

/* ---------- 비교 ---------- */

export interface ColumnChange {
  name: string;
  /** 바뀐 항목: 유형, PK, NOT NULL, 설명 */
  fields: { field: 'type' | 'pk' | 'notNull' | 'comment'; before: string; after: string }[];
}

export interface TableChange {
  name: string;
  /** 테이블 설명이 바뀜 */
  remarks?: { before: string; after: string };
  addedColumns: string[];
  removedColumns: string[];
  changedColumns: ColumnChange[];
}

export interface ErdDiff {
  addedTables: string[];
  removedTables: string[];
  changedTables: TableChange[];
  addedRelations: string[];
  removedRelations: string[];
  /** 끝 모양 / 선 종류가 바뀐 관계 */
  changedRelations: string[];
  /** 위치 / 크기 / 색 / 꺾임점만 바뀐 테이블 · 관계 수 */
  layoutChanges: number;
  /** 내용(테이블 / 컬럼 / 관계)이 같으면 true */
  same: boolean;
}

function isPk(column: ErdColumn): boolean {
  return /PK|PRIMARY/i.test(String(column.constraints ?? ''));
}

function isNotNull(column: ErdColumn): boolean {
  const value = column.nullable;
  if (typeof value === 'boolean') return !value;
  return String(value ?? '').toUpperCase() === 'N' || isPk(column);
}

function typeOf(column: ErdColumn): string {
  return String(column.typeAndLength ?? column.typeName ?? '');
}

const yn = (value: boolean) => (value ? 'Y' : 'N');

/** 관계 이름: 자식(컬럼) → 부모(컬럼) */
export function relationLabel(relation: ErdRelation): string {
  return `${relation.table}(${relation.columns.join(', ')}) → ${relation.refTable}(${relation.refColumns.join(', ')})`;
}

function relationStyle(relation: ErdRelation): string {
  return [relation.childMarker ?? '', relation.parentMarker ?? '', relation.lineStyle ?? ''].join('|');
}

function compareTable(before: ErdTable, after: ErdTable): TableChange | null {
  const beforeColumns = new Map((before.colList ?? []).map((column) => [column.name, column]));
  const afterColumns = new Map((after.colList ?? []).map((column) => [column.name, column]));
  const change: TableChange = {
    name: after.name,
    addedColumns: [...afterColumns.keys()].filter((name) => !beforeColumns.has(name)),
    removedColumns: [...beforeColumns.keys()].filter((name) => !afterColumns.has(name)),
    changedColumns: [],
  };
  const remarks = { before: String(before.remarks ?? ''), after: String(after.remarks ?? '') };
  if (remarks.before !== remarks.after) change.remarks = remarks;

  for (const [name, next] of afterColumns) {
    const prev = beforeColumns.get(name);
    if (!prev) continue;
    const fields: ColumnChange['fields'] = [];
    const add = (field: ColumnChange['fields'][number]['field'], a: string, b: string) => {
      if (a !== b) fields.push({ field, before: a, after: b });
    };
    add('type', typeOf(prev), typeOf(next));
    add('pk', yn(isPk(prev)), yn(isPk(next)));
    add('notNull', yn(isNotNull(prev)), yn(isNotNull(next)));
    add('comment', String(prev.comment ?? ''), String(next.comment ?? ''));
    if (fields.length > 0) change.changedColumns.push({ name, fields });
  }
  const changed = change.remarks || change.addedColumns.length || change.removedColumns.length || change.changedColumns.length;
  return changed ? change : null;
}

/** 위치 / 크기 / 색처럼 내용이 아닌 값이 달라졌는지 */
function layoutOf(json: ErdJson, table: ErdTable): string {
  const position = json.positions?.[table.name];
  return JSON.stringify([position ? Math.round(position.x) : null, position ? Math.round(position.y) : null, table.width ?? null, table.height ?? null, table.headerColor ?? null]);
}

/**
 * 두 ERD 를 비교한다(before → after).
 * 한쪽이 없으면(그 버전에 그 스키마가 없으면) 빈 ERD 로 본다.
 */
export function diffErd(before: ErdJson | null | undefined, after: ErdJson | null | undefined): ErdDiff {
  const empty: ErdJson = { version: 1, viewMode: 'physical', tables: [], relations: [], positions: {}, collapsed: [] };
  const a = before ?? empty;
  const b = after ?? empty;
  const beforeTables = new Map(a.tables.map((table) => [table.name, table]));
  const afterTables = new Map(b.tables.map((table) => [table.name, table]));

  const diff: ErdDiff = {
    addedTables: [...afterTables.keys()].filter((name) => !beforeTables.has(name)),
    removedTables: [...beforeTables.keys()].filter((name) => !afterTables.has(name)),
    changedTables: [],
    addedRelations: [],
    removedRelations: [],
    changedRelations: [],
    layoutChanges: 0,
    same: false,
  };

  for (const [name, next] of afterTables) {
    const prev = beforeTables.get(name);
    if (!prev) continue;
    const change = compareTable(prev, next);
    if (change) diff.changedTables.push(change);
    if (layoutOf(a, prev) !== layoutOf(b, next)) diff.layoutChanges += 1;
  }

  const beforeRelations = new Map((a.relations ?? []).map((relation) => [relationLabel(relation), relation]));
  const afterRelations = new Map((b.relations ?? []).map((relation) => [relationLabel(relation), relation]));
  for (const [label, next] of afterRelations) {
    const prev = beforeRelations.get(label);
    if (!prev) diff.addedRelations.push(label);
    else if (relationStyle(prev) !== relationStyle(next)) diff.changedRelations.push(label);
    else if (JSON.stringify(prev.points ?? null) !== JSON.stringify(next.points ?? null)) diff.layoutChanges += 1;
  }
  diff.removedRelations = [...beforeRelations.keys()].filter((label) => !afterRelations.has(label));

  diff.same = diff.addedTables.length + diff.removedTables.length + diff.changedTables.length
    + diff.addedRelations.length + diff.removedRelations.length + diff.changedRelations.length === 0;
  return diff;
}

/** DB 의 FK 한 줄(JDBC getImportedKeys 형식) 중 여기서 쓰는 값 */
interface ForeignKeyLike {
  fkTable: string;
  pkTable: string;
}

const NEW_TABLE_GAP_X = 320;
const NEW_TABLE_GAP_Y = 60;
const NEW_TABLE_PER_ROW = 5;

/**
 * 지금 ERD 에 없는 DB 테이블만 더한다. 있는 테이블 / 관계 / 위치는 건드리지 않는다.
 * - 관계(FK)는 새로 넣은 테이블이 한쪽 끝인 것만 더한다(직접 지운 기존 관계를 되살리지 않는다).
 * - 새 테이블은 지금 그림 아래에 줄지어 놓는다.
 * @returns 넣을 값과 더한 테이블 이름
 */
export function mergeMissingTables<F extends ForeignKeyLike>(current: ErdJson, dbTables: ErdTable[], dbRelations: F[]): { tables: ErdTable[]; relations: (ErdRelation | F)[]; positions: ErdJson['positions']; added: string[] } {
  const key = (name: string) => name.toUpperCase();
  const existing = new Set(current.tables.map((table) => key(table.name)));
  const missing = dbTables.filter((table) => !existing.has(key(table.name)));
  const added = new Set(missing.map((table) => key(table.name)));
  const all = new Set([...existing, ...added]);

  // 지금 그림의 아래쪽 끝(테이블 높이는 컬럼 수로 어림한다)
  const positions = { ...(current.positions ?? {}) };
  const points = Object.values(positions);
  const left = points.length > 0 ? Math.min(...points.map((point) => point.x)) : 0;
  const bottom = current.tables.reduce((max, table) => {
    const point = positions[table.name];
    return point ? Math.max(max, point.y + 32 + (table.colList?.length ?? 0) * 20) : max;
  }, 0);
  let rowTop = points.length > 0 ? bottom + NEW_TABLE_GAP_Y : 0;
  let rowHeight = 0;
  missing.forEach((table, index) => {
    const column = index % NEW_TABLE_PER_ROW;
    if (column === 0 && index > 0) {
      rowTop += rowHeight + NEW_TABLE_GAP_Y;
      rowHeight = 0;
    }
    positions[table.name] = { x: left + column * NEW_TABLE_GAP_X, y: rowTop };
    rowHeight = Math.max(rowHeight, 32 + (table.colList?.length ?? 0) * 20);
  });

  const relations = dbRelations.filter((row) => (added.has(key(row.fkTable)) || added.has(key(row.pkTable))) && all.has(key(row.fkTable)) && all.has(key(row.pkTable)));
  return { tables: [...current.tables, ...missing], relations: [...current.relations, ...relations], positions, added: missing.map((table) => table.name) };
}
