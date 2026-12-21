import { t } from '@/common/i18n';
/**
 * DB 비교(기존 manager/dbCompareMgmt.jsp 의 비교 규칙).
 * - 테이블: 이름(대문자)으로 짝짓고 설명, 컬럼 수, 컬럼 속성(컬럼명 / 데이터타입 / Key / 기본값 / 널여부 / 설명)을 비교
 * - 그 밖의 객체: 이름으로 짝짓고 객체의 모든 속성(createScript 등)을 비교
 * - 대소문자 무시(기존 '대소문자' 체크, 기본 켜짐): 값을 대문자로 바꿔 비교(설명 / 컬럼 설명은 그대로)
 */

export interface ColumnMeta {
  name: string;
  typeAndLength?: string | null;
  typeName?: string | null;
  nullable?: string | null;
  defaultVal?: string | null;
  constraints?: string | null;
  comment?: string | null;
}

export interface ObjectMeta {
  name: string;
  remarks?: string | null;
  colList?: ColumnMeta[] | null;
  createScript?: string | null;
  [key: string]: unknown;
}

/** 컬럼 비교 항목(기존 VARSQLCont.compareColKey) */
export const COMPARE_COLUMN_KEYS = [
  { key: 'name', label: t('컬럼명') },
  { key: 'typeAndLength', label: t('데이터타입') },
  { key: 'constraints', label: 'Key' },
  { key: 'defaultVal', label: t('기본값') },
  { key: 'nullable', label: t('널여부') },
  { key: 'comment', label: t('설명') },
] as const;

export type CompareColumnKey = (typeof COMPARE_COLUMN_KEYS)[number]['key'];

/** 다른 점 한 가지(화면 / 내려받기 보고서가 쓰는 구조) */
export type DiffItem =
  /** 테이블 설명이 다르다 */
  | { type: 'remarks'; source: string; target: string }
  /** 컬럼 수가 다르다 */
  | { type: 'columnCount'; source: number; target: number }
  /** 같은 컬럼의 속성이 다르다 */
  | { type: 'column'; column: string; diffs: { key: CompareColumnKey; label: string; source: string; target: string }[] }
  /** 원천 컬럼이 대상에 없다 */
  | { type: 'columnMissing'; column: string }
  /** 대상 컬럼이 원천에 없다 */
  | { type: 'columnExtra'; column: string }
  /** 테이블이 아닌 객체의 속성이 다르다 */
  | { type: 'property'; key: string; source: string; target: string }
  /** 생성 스크립트(DDL)가 다르다 */
  | { type: 'script'; source: string; target: string };

/** 비교 결과 글 한 줄 */
export type CompareLine =
  | { kind: 'different'; name: string; items: DiffItem[]; details: string[] }
  /** 원천에만 있다(대상에 없음) */
  | { kind: 'sourceOnly'; name: string }
  /** 대상에만 있다(원천에 없음) */
  | { kind: 'targetOnly'; name: string };

export interface CompareResult {
  objectType: string;
  /** 동일한 객체 */
  same: string[];
  /** 다른 객체 */
  different: string[];
  /** 대상에 없는 원천 객체 */
  empty: string[];
  lines: CompareLine[];
  /** 비교 키(테이블은 대문자 이름) → 객체 */
  sourceMap: Map<string, ObjectMeta>;
  targetMap: Map<string, ObjectMeta>;
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

/** 비교용 값: 대소문자 무시면 대문자(설명 칸은 그대로) */
function compareValue(value: unknown, key: string, ignoreCase: boolean): string {
  const raw = text(value).trim();
  return ignoreCase && key !== 'comment' && key !== 'remarks' ? raw.toUpperCase() : raw;
}

/** 객체 비교 키: 테이블은 늘 대문자, 그 밖에는 대소문자 무시일 때만 대문자 */
export function objectKey(name: string, objectType: string, ignoreCase: boolean): string {
  return objectType === 'table' || ignoreCase ? name.toUpperCase() : name;
}

function columnKey(name: string, ignoreCase: boolean): string {
  return ignoreCase ? name.toUpperCase() : name;
}

function toMap(items: ObjectMeta[], objectType: string, ignoreCase: boolean): Map<string, ObjectMeta> {
  const map = new Map<string, ObjectMeta>();
  items.forEach((item) => map.set(objectKey(item.name, objectType, ignoreCase), item));
  return map;
}

/** 테이블 두 개의 다른 점(없으면 빈 배열) */
export function tableDiffItems(source: ObjectMeta, target: ObjectMeta, ignoreCase: boolean): DiffItem[] {
  const items: DiffItem[] = [];
  if (text(source.remarks) !== text(target.remarks)) items.push({ type: 'remarks', source: text(source.remarks), target: text(target.remarks) });
  const sourceCols = source.colList ?? [];
  const targetCols = target.colList ?? [];
  if (sourceCols.length !== targetCols.length) items.push({ type: 'columnCount', source: sourceCols.length, target: targetCols.length });
  const targetMap = new Map(targetCols.map((column) => [columnKey(column.name, ignoreCase), column]));
  sourceCols.forEach((column) => {
    const name = columnKey(column.name, ignoreCase);
    const other = targetMap.get(name);
    targetMap.delete(name);
    if (!other) {
      items.push({ type: 'columnMissing', column: name });
      return;
    }
    const diffs = COMPARE_COLUMN_KEYS
      .filter(({ key }) => compareValue(column[key], key, ignoreCase) !== compareValue(other[key], key, ignoreCase))
      .map(({ key, label }) => ({ key, label, source: text(column[key]), target: text(other[key]) }));
    if (diffs.length > 0) items.push({ type: 'column', column: name, diffs });
  });
  targetMap.forEach((_column, name) => items.push({ type: 'columnExtra', column: name }));
  return items;
}

/** 테이블이 아닌 객체 두 개의 다른 점(없으면 빈 배열) */
export function objectDiffItems(source: ObjectMeta, target: ObjectMeta, ignoreCase: boolean): DiffItem[] {
  return Object.keys(source)
    .filter((key) => !key.startsWith('_') && key !== 'colList')
    .filter((key) => compareValue(source[key], key, ignoreCase) !== compareValue(target[key], key, ignoreCase))
    .map((key) => (key === 'createScript'
      ? { type: 'script' as const, source: text(source[key]), target: text(target[key]) }
      : { type: 'property' as const, key, source: text(source[key]), target: text(target[key]) }));
}

/** 다른 점을 기존 화면 문구로(테이블은 '# 원천 #' / '# 대상 #' 구분 포함) */
export function diffDetails(items: DiffItem[], objectType: string): string[] {
  const line = (item: DiffItem): string => {
    switch (item.type) {
      case 'remarks': return t('테이블의 설명이 같지 않습니다. 원천 : [{0}] 대상 : [{1}]', item.source, item.target);
      case 'columnCount': return t('컬럼 카운트 원천 : {0} 대상 : {1}', item.source, item.target);
      case 'column': return `Column : ${item.column} \t ${item.diffs.map((diff) => t('{0} 원천 : [{1}] 대상 : [{2}]', diff.label, diff.source, diff.target)).join(', ')}`;
      case 'columnMissing': return t('대상 테이블에 [{0}] 컬럼이 존재 하지 않습니다.', item.column);
      case 'columnExtra': return t('원천 테이블에 [{0}] 컬럼이 존재 하지 않습니다.', item.column);
      case 'script': return t('[createScript] 같지 않습니다.');
      default: return t('[{0}] 같지 않습니다. 원천 : {1} 대상 : {2}', item.key, item.source, item.target);
    }
  };
  if (objectType !== 'table') return items.map(line);
  const head = items.filter((item) => item.type === 'remarks' || item.type === 'columnCount').map(line);
  const sourceSide = items.filter((item) => item.type === 'column' || item.type === 'columnMissing').map(line);
  const targetSide = items.filter((item) => item.type === 'columnExtra').map(line);
  return [...head, t('# 원천 #'), ...sourceSide, t('# 대상 #'), ...targetSide];
}

/** 원천 / 대상 객체 목록 비교(기존 tableCompare / otherCompare) */
export function compareObjectList(source: ObjectMeta[], target: ObjectMeta[], objectType: string, ignoreCase: boolean): CompareResult {
  const sourceMap = toMap(source, objectType, ignoreCase);
  const targetMap = toMap(target, objectType, ignoreCase);
  const remain = new Map(targetMap);
  const result: CompareResult = { objectType, same: [], different: [], empty: [], lines: [], sourceMap, targetMap };
  sourceMap.forEach((item, name) => {
    const other = remain.get(name);
    remain.delete(name);
    if (!other) {
      result.empty.push(name);
      result.lines.push({ kind: 'sourceOnly', name });
      return;
    }
    const items = objectType === 'table' ? tableDiffItems(item, other, ignoreCase) : objectDiffItems(item, other, ignoreCase);
    if (items.length > 0) {
      result.different.push(name);
      result.lines.push({ kind: 'different', name, items, details: diffDetails(items, objectType) });
    } else {
      result.same.push(name);
    }
  });
  remain.forEach((_item, name) => result.lines.push({ kind: 'targetOnly', name }));
  return result;
}

/** 비교 결과 줄의 머리말 */
export function lineTitle(line: CompareLine, objectType: string): string {
  if (line.kind === 'sourceOnly') return t('대상에 [{0}] 존재 하지 않습니다', line.name);
  if (line.kind === 'targetOnly') return t('원천에 [{0}] 존재 하지 않습니다', line.name);
  return objectType === 'table' ? t('{0} 테이블 정보가 동일하지 않습니다.', line.name) : `## ${line.name}`;
}

/** 객체 목록 검색(이름 / 설명 / 밑줄 뺀 이름) */
export function searchObjects<T extends { name: string; remarks?: string | null }>(items: T[], keyword: string): T[] {
  const word = keyword.trim().toLowerCase();
  if (!word) return items;
  const plain = word.replace(/_/g, '');
  return items.filter((item) => {
    const name = item.name.toLowerCase();
    return name.includes(word) || text(item.remarks).toLowerCase().includes(word) || (plain !== '' && name.replace(/_/g, '').includes(plain));
  });
}

/** 컬럼 비교 그리드 한 행 */
export interface CompareColumnRow {
  name?: string;
  typeAndLength?: string;
  constraints?: string;
  defaultVal?: string;
  nullable?: string;
  comment?: string;
  /** 값이 다른 칸 */
  _ne: CompareColumnKey[];
  /** 짝이 없어 빈 칸(-----) */
  _missing?: boolean;
  /** 원천에 없는 대상 컬럼 */
  _extra?: boolean;
  _rowKey: string;
}

function toColumnRow(column: ColumnMeta, rowKey: string): CompareColumnRow {
  const row: CompareColumnRow = { _ne: [], _rowKey: rowKey };
  COMPARE_COLUMN_KEYS.forEach(({ key }) => {
    row[key] = text(column[key]);
  });
  return row;
}

/**
 * 상세 컬럼 비교(기존 tableObjectMetaView).
 * 두 쪽 모두 컬럼이 있으면 원천 순서로 짝을 맞추고 다른 칸을 표시한다.
 * 대상 쪽에 짝이 없으면 빈 행(-----), 원천에 없는 대상 컬럼은 맨 뒤(_extra).
 * compareView 가 꺼지면 대상의 빈 행을 뺀다.
 */
export function alignColumns(source: ColumnMeta[], target: ColumnMeta[], ignoreCase: boolean, compareView: boolean): { source: CompareColumnRow[]; target: CompareColumnRow[] } {
  if (source.length === 0 || target.length === 0) {
    return {
      source: source.map((column, index) => toColumnRow(column, `s${index}`)),
      target: target.map((column, index) => toColumnRow(column, `t${index}`)),
    };
  }
  const targetMap = new Map(target.map((column) => [columnKey(column.name, ignoreCase), column]));
  const sourceRows: CompareColumnRow[] = [];
  const targetRows: CompareColumnRow[] = [];
  source.forEach((column, index) => {
    const name = columnKey(column.name, ignoreCase);
    const other = targetMap.get(name);
    targetMap.delete(name);
    const sourceRow = toColumnRow(column, `s${index}`);
    sourceRows.push(sourceRow);
    if (!other) {
      targetRows.push({ _ne: [], _missing: true, _rowKey: `m${index}` });
      return;
    }
    const targetRow = toColumnRow(other, `t${index}`);
    const diffs = COMPARE_COLUMN_KEYS.filter(({ key }) => compareValue(column[key], key, ignoreCase) !== compareValue(other[key], key, ignoreCase)).map(({ key }) => key);
    sourceRow._ne = diffs;
    targetRow._ne = diffs;
    targetRows.push(targetRow);
  });
  let extra = 0;
  targetMap.forEach((column) => {
    targetRows.push({ ...toColumnRow(column, `x${extra}`), _extra: true });
    extra += 1;
  });
  return { source: sourceRows, target: compareView ? targetRows : targetRows.filter((row) => !row._missing) };
}

/** 원천 스키마 기본값: DB 의 기본 스키마가 목록에 있으면 그것, 아니면 첫 번째 */
export function defaultSchema(schemas: string[], dbSchema?: string | null): string {
  return dbSchema && schemas.includes(dbSchema) ? dbSchema : (schemas[0] ?? '');
}
