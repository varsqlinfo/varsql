import type { CompletionResult, TableRef } from '@daracl/sql-parser';
import type { languages } from 'monaco-editor';
import { complete, getDialect, parse, statementAt } from '@daracl/sql-parser';
import { monaco } from '@/common/components/SqlEditor/monaco';

/**
 * SQL 편집기 자동완성(기존 편집기의 addSuggestionInfo / sql-hint).
 * 커서 자리에 무엇이 올 수 있는지는 @daracl/sql-parser 가 SQL 문법(DB 방언별)으로 알아내고,
 * 여기서는 그 결과에 맞춰 이 DB 의 테이블 / 뷰 / 컬럼을 후보로 만든다.
 */

export type HintObjectType = 'table' | 'view';

export interface HintColumn {
  name: string;
  typeAndLength?: string;
  comment?: string;
}

export interface HintObject {
  name: string;
  type: HintObjectType;
  remarks?: string;
  /** 없으면 필요할 때 loadColumns 로 읽는다 */
  columns?: HintColumn[];
}

/** DB 탭 하나의 자동완성 정보를 읽는 방법 */
export interface CompletionSource {
  /** DB 종류(H2, ORACLE …). SQL 방언을 고른다 */
  dbType?: string;
  /** 객체 패널에서 보고 있는 스키마 */
  schema: string;
  defaultSchema: string;
  schemas: string[];
  loadObjects: (type: HintObjectType, schema: string) => Promise<HintObject[]>;
  loadColumns: (type: HintObjectType, name: string, schema: string) => Promise<HintColumn[]>;
}

export interface Suggestion {
  label: string;
  kind: 'keyword' | 'function' | 'table' | 'view' | 'column' | 'schema' | 'alias' | 'type';
  detail?: string;
  /** 넣을 글자(없으면 label) */
  insertText?: string;
  /** 목록에서의 순서(작을수록 위) */
  order: number;
}

function same(a: string | undefined, b: string | undefined): boolean {
  return (a ?? '').toUpperCase() === (b ?? '').toUpperCase();
}

/* ---------- 읽어 둔 정보(DB 탭 / 스키마 단위) ---------- */

const sources = new Map<string, CompletionSource>();
const objectCache = new Map<string, Promise<HintObject[]>>();
const columnCache = new Map<string, Promise<HintColumn[]>>();

/** SQL 편집기가 자기 DB 의 정보를 읽는 방법을 알려 준다. null 이면 지운다 */
export function setCompletionSource(conuid: string, source: CompletionSource | null) {
  if (source) sources.set(conuid, source);
  else {
    sources.delete(conuid);
    invalidateCompletion(conuid);
  }
}

/** 객체 목록을 새로 읽었을 때(새로 고침) 읽어 둔 자동완성 정보를 버린다 */
export function invalidateCompletion(conuid: string) {
  [objectCache, columnCache].forEach((cache) => {
    [...cache.keys()].filter((key) => key.startsWith(`${conuid}\n`)).forEach((key) => cache.delete(key));
  });
}

function loadObjects(conuid: string, source: CompletionSource, schema: string): Promise<HintObject[]> {
  const key = `${conuid}\n${schema}`;
  let loading = objectCache.get(key);
  if (!loading) {
    loading = Promise.all((['table', 'view'] as const).map(async (type) => source.loadObjects(type, schema).catch(() => [] as HintObject[]))).then((lists) => lists.flat());
    objectCache.set(key, loading);
    // 실패한 요청은 다음에 다시 읽는다
    loading.then((list) => list.length === 0 && objectCache.delete(key)).catch(() => objectCache.delete(key));
  }
  return loading;
}

async function loadColumns(conuid: string, source: CompletionSource, schema: string, object: HintObject): Promise<HintColumn[]> {
  if (object.columns?.length) return object.columns;
  const key = `${conuid}\n${schema}\n${object.type}\n${object.name}`;
  let loading = columnCache.get(key);
  if (!loading) {
    loading = source.loadColumns(object.type, object.name, schema);
    columnCache.set(key, loading);
    loading.catch(() => columnCache.delete(key));
  }
  return loading.catch(() => []);
}

/* ---------- 후보 만들기 ---------- */

/** 종류별 순서(자리마다 다르다). 그 자리의 것이 1, 다음 절 키워드가 그 뒤 */
const ORDER = {
  column: { column: 1, alias: 2, function: 3, keyword: 4, table: 5, view: 6, schema: 7, type: 8 },
  value: { keyword: 1, function: 2, column: 3, alias: 4, table: 5, view: 6, schema: 7, type: 8 },
  table: { table: 1, view: 2, schema: 3, keyword: 4, column: 5, alias: 6, function: 7, type: 8 },
  type: { type: 1, keyword: 2, column: 3, alias: 4, function: 5, table: 6, view: 7, schema: 8 },
  schema: { schema: 1, keyword: 2, table: 3, view: 4, column: 5, alias: 6, function: 7, type: 8 },
} as const;

type Draft = Omit<Suggestion, 'order'>;

/**
 * 자동완성 후보.
 * textBefore: 문서 처음부터 커서까지, textAfter: 커서 뒤.
 */
export async function suggest(conuid: string | null, textBefore: string, textAfter = ''): Promise<Suggestion[]> {
  const source = conuid ? sources.get(conuid) : undefined;
  const dialect = getDialect(source?.dbType);
  const result: CompletionResult = complete(textBefore + textAfter, textBefore.length, { dialect: dialect.id });
  if (result.inLiteral) return [];

  const drafts: Draft[] = [];
  const findSchema = (name: string | undefined) => source?.schemas.find((item) => same(item, name));
  const objectsOf = async (schema: string): Promise<Draft[]> => (source && conuid ? (await loadObjects(conuid, source, schema)).map((item) => ({ label: item.name, kind: item.type, detail: item.remarks || item.type })) : []);

  /** 테이블 참조의 컬럼(CTE / 서브쿼리는 파서가 알려 준 컬럼) */
  const columnsOf = async (ref: Pick<TableRef, 'kind' | 'schema' | 'name' | 'alias' | 'columns'>): Promise<Draft[]> => {
    const owner = ref.alias || ref.name;
    if (ref.kind !== 'table') return (ref.columns ?? []).map((label) => ({ label, kind: 'column' as const, detail: owner }));
    if (!source || !conuid) return [];
    const schema = findSchema(ref.schema) ?? source.schema;
    const object = (await loadObjects(conuid, source, schema)).find((item) => same(item.name, ref.name));
    if (!object) return [];
    return (await loadColumns(conuid, source, schema, object)).map((column) => ({ label: column.name, kind: 'column' as const, detail: [object.name, column.typeAndLength, column.comment].filter(Boolean).join(' · ') }));
  };

  for (const expected of result.names) {
    const { kind, qualifier } = expected;
    if (kind === 'type') drafts.push(...dialect.dataTypes.map((label) => ({ label, kind: 'type' as const })));
    else if (kind === 'schema') drafts.push(...(source?.schemas ?? []).map((label) => ({ label, kind: 'schema' as const, detail: 'schema' })));
    else if (kind === 'table') {
      if (qualifier.length > 0) {
        // 스키마. → 그 스키마의 테이블 / 뷰
        const schema = findSchema(qualifier[qualifier.length - 1]);
        if (schema) drafts.push(...await objectsOf(schema));
      } else {
        drafts.push(...result.ctes.map((cte) => ({ label: cte.name, kind: 'table' as const, detail: 'WITH' })));
        if (source) drafts.push(...await objectsOf(source.schema));
        if (source && source.schemas.length > 1) drafts.push(...source.schemas.map((label) => ({ label, kind: 'schema' as const, detail: 'schema' })));
      }
    } else if (qualifier.length > 1) {
      // 스키마.테이블. → 컬럼
      drafts.push(...await columnsOf({ kind: 'table', schema: qualifier[qualifier.length - 2], name: qualifier[qualifier.length - 1]! }));
    } else if (qualifier.length === 1) {
      // 별칭. / 테이블. → 컬럼. 아니면 스키마. → 테이블 / 뷰
      const name = qualifier[0]!;
      const ref = result.tables.find((item) => same(item.alias, name)) ?? result.tables.find((item) => !item.alias && same(item.name, name)) ?? result.tables.find((item) => same(item.name, name));
      const columns = await columnsOf(ref ?? { kind: 'table', name });
      if (columns.length > 0) drafts.push(...columns);
      else {
        const schema = findSchema(name);
        if (schema) drafts.push(...await objectsOf(schema));
      }
    } else {
      // 컬럼 / 값 자리: 이 자리에서 쓸 수 있는 테이블의 컬럼, 별칭, 함수
      drafts.push(...(await Promise.all(result.tables.map(columnsOf))).flat());
      drafts.push(...result.tables.filter((item) => item.alias || item.kind !== 'subquery').map((item) => ({ label: item.alias || item.name, kind: 'alias' as const, detail: item.alias ? item.name : 'table' })));
      drafts.push(...dialect.functions.map((label) => ({ label, kind: 'function' as const, insertText: /^(?:CURRENT_|SYSDATE|SYSTIMESTAMP|ROWNUM)/.test(label) ? label : `${label}()` })));
    }
  }
  drafts.push(...result.keywords.map((label) => ({ label, kind: 'keyword' as const })));

  // 그 자리의 종류가 먼저, 같은 종류 안에서는 만든 순서(컬럼은 테이블 순서, 키워드는 문법 순서)
  const order = ORDER[result.names[0]?.kind ?? 'column'];
  const keywordFirst = result.names.length === 0;
  const seen = new Set<string>();
  return drafts
    .filter((item) => {
      const key = `${item.kind === 'view' ? 'table' : item.kind}\n${item.label.toUpperCase()}`;
      return !seen.has(key) && seen.add(key);
    })
    .map((item, index) => ({ ...item, order: (keywordFirst && item.kind === 'keyword' ? 0 : order[item.kind]) + index / 100000 }))
    .sort((a, b) => a.order - b.order);
}

/* ---------- 편집기에서 가리킨 객체 ---------- */

/** 이름 하나 : "따옴표", `백틱`, [대괄호] 로 감싼 것 또는 글자 · 숫자 · _ $ # */
const NAME_TOKEN = /"[^"]+"|`[^`]+`|\[[^\]]+\]|[\p{L}_][\p{L}\p{N}_$#]*/gu;

function unquote(token: string): string {
  return /^["`[]/.test(token) ? token.slice(1, -1) : token;
}

/**
 * 편집기 한 줄에서 column(1부터) 위치의 이름이 보고 있는 스키마의 테이블 / 뷰이면 그 객체와 이름의 범위.
 * `스키마.이름` 은 스키마가 보고 있는 스키마일 때만 찾는다(메타 정보는 보고 있는 스키마의 것만 보여 준다).
 * 별칭 · 컬럼(`a.NAME`)은 찾지 않는다.
 */
export async function findObjectAt(conuid: string | null, lineText: string, column: number): Promise<{ object: HintObject; startColumn: number; endColumn: number } | null> {
  const source = conuid ? sources.get(conuid) : undefined;
  if (!source || !conuid) return null;
  const pointed = nameAt(lineText, column);
  if (!pointed) return null;
  // 앞에 `.` 으로 이어진 이름이 있으면 그것이 스키마여야 한다
  if (pointed.qualifier !== undefined && !same(pointed.qualifier, source.schema)) return null;
  const object = (await loadObjects(conuid, source, source.schema)).find((item) => same(item.name, pointed.name));
  return object ? { object, startColumn: pointed.start + 1, endColumn: pointed.end + 1 } : null;
}

/** 한 줄에서 column(1부터) 위치의 이름과, 바로 앞에 `.` 으로 이어진 이름(qualifier). start / end 는 줄 안의 위치(0부터) */
function nameAt(lineText: string, column: number): { name: string; qualifier?: string; start: number; end: number } | null {
  const tokens = [...lineText.matchAll(NAME_TOKEN)].map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));
  const index = tokens.findIndex((token) => column >= token.start + 1 && column <= token.end + 1);
  const token = tokens[index];
  if (!token) return null;
  const before = tokens[index - 1];
  const joined = before && /^\s*\.\s*$/.test(lineText.slice(before.end, token.start));
  return { name: unquote(token.text), qualifier: joined ? unquote(before.text) : undefined, start: token.start, end: token.end };
}

/* ---------- 마우스를 올린 이름의 설명 ---------- */

/** 말풍선 한 줄 : 이름(테이블 / 테이블.컬럼), 종류나 유형, 설명 */
export interface HoverInfo {
  name: string;
  /** 테이블 / 뷰는 table · view, 컬럼은 유형(VARCHAR(100) …) */
  detail?: string;
  comment?: string;
}

/**
 * 편집기에서 offset 위치의 이름이 테이블 / 뷰 / 컬럼이면 그 설명(없으면 null). start / end 는 그 이름의 범위(문서 기준).
 * - `별칭.컬럼` `테이블.컬럼` : 그 테이블의 컬럼
 * - `스키마.테이블` : 그 스키마의 테이블 / 뷰
 * - 이름만 : 이 문장이 쓰는 테이블 → 그 테이블들의 컬럼(여러 테이블에 있으면 모두) → 보고 있는 스키마의 테이블 / 뷰 → 별칭이 가리키는 테이블
 */
export async function describeAt(conuid: string | null, text: string, offset: number): Promise<{ items: HoverInfo[]; start: number; end: number } | null> {
  const source = conuid ? sources.get(conuid) : undefined;
  if (!source || !conuid) return null;
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1;
  const lineEnd = text.indexOf('\n', offset);
  const pointed = nameAt(text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd), offset - lineStart + 1);
  if (!pointed) return null;
  const start = lineStart + pointed.start;

  const dialect = getDialect(source.dbType);
  const result: CompletionResult = complete(text, lineStart + pointed.end, { dialect: dialect.id });
  if (result.inLiteral) return null;
  // 그 자리에서 쓸 수 있는 테이블이 먼저, 그다음 이 문장이 쓴 테이블 전부
  // (자리 분석은 가리킨 이름 자신 — 테이블 이름, 별칭 — 을 입력 중인 글자로 보고 뺀다)
  const statement = statementAt(text, start, dialect);
  const tables: TableRef[] = [...result.tables, ...(statement ? parse(statement.text, { dialect: dialect.id }).flatMap((item) => item.tables) : [])];

  const findSchema = (name: string | undefined) => source.schemas.find((item) => same(item, name));
  const objectOf = async (schema: string, name: string) => (await loadObjects(conuid, source, schema)).find((item) => same(item.name, name));
  const objectInfo = (object: HintObject): HoverInfo => ({ name: object.name, detail: object.type, comment: object.remarks });
  /** 테이블 참조의 컬럼 가운데 이름이 같은 것 */
  const columnOf = async (ref: Pick<TableRef, 'kind' | 'schema' | 'name'>, name: string): Promise<HoverInfo | null> => {
    if (ref.kind !== 'table') return null;
    const schema = findSchema(ref.schema) ?? source.schema;
    const object = await objectOf(schema, ref.name);
    const column = object && (await loadColumns(conuid, source, schema, object)).find((item) => same(item.name, name));
    return column ? { name: `${object.name}.${column.name}`, detail: column.typeAndLength, comment: column.comment } : null;
  };
  const tableRef = (name: string) => tables.find((item) => same(item.alias, name)) ?? tables.find((item) => same(item.name, name));

  let items: HoverInfo[] = [];
  const { name, qualifier } = pointed;
  if (qualifier !== undefined) {
    const ref = tableRef(qualifier);
    const column = await columnOf(ref ?? { kind: 'table', name: qualifier }, name);
    if (column) items = [column];
    else {
      const schema = findSchema(qualifier);
      const object = schema && await objectOf(schema, name);
      if (object) items = [objectInfo(object)];
    }
  } else {
    const used = tables.find((item) => item.kind === 'table' && same(item.name, name));
    const object = used && await objectOf(findSchema(used.schema) ?? source.schema, used.name);
    if (object) items = [objectInfo(object)];
    else {
      const columns = (await Promise.all(tables.map((ref) => columnOf(ref, name)))).filter((item): item is HoverInfo => item !== null);
      // 같은 테이블을 두 번 쓴 문장(self join)은 한 번만 보여 준다
      items = columns.filter((item, index) => columns.findIndex((other) => other.name === item.name) === index);
      if (items.length === 0) {
        const alias = tables.find((item) => item.kind === 'table' && same(item.alias, name));
        const target = alias ? await objectOf(findSchema(alias.schema) ?? source.schema, alias.name) : await objectOf(source.schema, name);
        if (target) items = [objectInfo(target)];
      }
    }
  }
  return items.length > 0 ? { items, start, end: lineStart + pointed.end } : null;
}

/** 말풍선에 넣을 글(markdown). 이름은 코드로, 설명은 markdown 기호를 글자 그대로 보여 준다 */
export function hoverMarkdown(info: HoverInfo): string {
  const head = [`\`${info.name.replace(/`/g, '')}\``, info.detail].filter(Boolean).join(' · ');
  const comment = (info.comment ?? '').trim().replace(/[\\`*_{}[\]()#+\-.!|<>~]/g, '\\$&').replace(/\r?\n/g, '  \n');
  return comment ? `${head}  \n${comment}` : head;
}

/* ---------- Monaco 연결 ---------- */

/** 편집기 모델 경로(varsql-sql/{conuid}/{sqlId}.sql)에서 conuid */
export function conuidOfModelPath(path: string): string | null {
  const match = /varsql-sql\/([^/]+)\/[^/]+\.sql$/.exec(path);
  return match ? decodeURIComponent(match[1]!) : null;
}

let registered = false;

/** SQL 자동완성 제공자 등록(한 번만. 모든 SQL 편집기가 같이 쓴다) */
export function registerSqlCompletion() {
  if (registered) return;
  registered = true;
  const kinds: Record<Suggestion['kind'], languages.CompletionItemKind> = {
    column: monaco.languages.CompletionItemKind.Field,
    table: monaco.languages.CompletionItemKind.Class,
    alias: monaco.languages.CompletionItemKind.Variable,
    view: monaco.languages.CompletionItemKind.Interface,
    schema: monaco.languages.CompletionItemKind.Module,
    keyword: monaco.languages.CompletionItemKind.Keyword,
    function: monaco.languages.CompletionItemKind.Function,
    type: monaco.languages.CompletionItemKind.TypeParameter,
  };
  // 마우스를 올리면 테이블 / 뷰 / 컬럼의 설명을 보여 준다
  monaco.languages.registerHoverProvider('sql', {
    provideHover: async (model, position) => {
      const found = await describeAt(conuidOfModelPath(model.uri.path), model.getValue(), model.getOffsetAt(position));
      if (!found) return null;
      const from = model.getPositionAt(found.start);
      const to = model.getPositionAt(found.end);
      return {
        range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column },
        contents: found.items.map((item) => ({ value: hoverMarkdown(item) })),
      };
    },
  });
  monaco.languages.registerCompletionItemProvider('sql', {
    triggerCharacters: ['.'],
    provideCompletionItems: async (model, position) => {
      const offset = model.getOffsetAt(position);
      const text = model.getValue();
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      // 소문자로 쓰고 있으면 키워드 / 함수도 소문자로 넣는다
      const lower = word.word !== '' && word.word === word.word.toLowerCase();
      const items = await suggest(conuidOfModelPath(model.uri.path), text.slice(0, offset), text.slice(offset));
      return {
        suggestions: items.map((item, index) => {
          const general = item.kind === 'keyword' || item.kind === 'function' || item.kind === 'type';
          const insert = item.insertText ?? item.label;
          const call = item.kind === 'function' && insert.endsWith('()');
          return {
            label: item.label,
            kind: kinds[item.kind],
            detail: item.detail,
            // 후보를 만든 순서 그대로 보여 준다
            sortText: String(index).padStart(6, '0'),
            // 함수는 괄호 안에 커서를 둔다
            insertText: call ? `${general && lower ? item.label.toLowerCase() : item.label}($0)` : (general && lower ? insert.toLowerCase() : insert),
            insertTextRules: call ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
            range,
          };
        }),
      };
    },
  });
}
