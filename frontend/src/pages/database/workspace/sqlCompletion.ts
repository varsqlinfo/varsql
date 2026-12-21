import type { CompletionResult, TableRef } from '@daracl/sql-parser';
import type { languages } from 'monaco-editor';
import { complete, getDialect } from '@daracl/sql-parser';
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
