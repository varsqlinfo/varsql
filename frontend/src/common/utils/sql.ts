/**
 * SQL 텍스트를 ';' 로 나눈 각 문장의 시작 줄(0부터)을 구한다.
 * 문자열('...', "...")·주석(-- , /* *\/) 안의 ';' 는 구분자로 보지 않고, 공백뿐인 문장은 건너뛴다.
 * 백엔드 오류 응답의 errorLine 은 "몇 번째 문장(0부터)" 이므로 편집기 줄로 바꿀 때 쓴다.
 */
export function statementStartLines(sql: string): number[] {
  const starts: number[] = [];
  let line = 0;
  let start = -1;
  let i = 0;
  const n = sql.length;

  const mark = () => {
    if (start < 0) start = line;
  };

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === ';') {
      if (start >= 0) starts.push(start);
      start = -1;
      i++;
      continue;
    }

    mark();
    if (ch === '-' && next === '-') {
      while (i < n && sql[i] !== '\n') i++;
    } else if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) {
        if (sql[i] === '\n') line++;
        i++;
      }
      i += 2;
    } else if (ch === '\'' || ch === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '\n') line++;
        if (sql[i] === ch) {
          // '' / "" 는 이스케이프
          if (sql[i + 1] === ch) {
            i += 2;
            continue;
          }
          break;
        }
        i++;
      }
      i++;
    } else {
      i++;
    }
  }
  if (start >= 0) starts.push(start);
  return starts;
}

/** 주석(줄 주석, 여러 줄 주석) 빼기 */
function removeComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
}

/** 동적 SQL 조건식에서 변수가 아닌 낱말 */
const CONDITION_WORDS = new Set(['null', 'true', 'false', 'and', 'or', 'not', 'empty', 'size', 'eq', 'ne', 'lt', 'gt', 'le', 'ge', 'in']);

/** 조건식 / 함수 인수의 최상위 변수 이름(문자열 값, 숫자, 예약어, a.b 의 b 는 뺀다) */
function expressionNames(expression: string): string[] {
  const text = expression.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, ' ');
  const names: string[] = [];
  for (const match of text.matchAll(/(^|[^\w.@:])([A-Za-z_]\w*)\b(?!\s*\()/g)) {
    const name = match[2];
    if (!CONDITION_WORDS.has(name.toLowerCase())) names.push(name);
  }
  return names;
}

/**
 * SQL 안의 파라미터 이름(실행 전에 값을 물을 이름). 서버(daracl-sql-parser DynamicSqlUtil)와 같은 규칙:
 * - #{이름}, #{이름, jdbcType=VARCHAR} : 쉼표 뒤 'key=value' 는 속성. a.b 는 a
 * - {{if 조건}} / {{when 조건}} 의 변수, {{foreach collection="이름"}} 의 collection, {{@fn:함수(인수)}} 의 변수 인수
 * - foreach 의 item / index 이름은 반복 안 변수라 뺀다. 주석은 뺀다. 순서대로 중복 없이
 * - ${} 문자 치환은 쓸 수 없다(서버 오류)
 */
export function sqlParamNames(sql: string): string[] {
  const text = removeComments(sql);
  const local = new Set<string>();
  for (const match of text.matchAll(/\{\{\s*foreach\b([^}]*)\}\}/g)) {
    for (const attr of match[1].matchAll(/\b(item|index)\s*=\s*["']([^"']+)["']/g)) local.add(attr[2]);
  }
  const names: string[] = [];
  const add = (name: string) => {
    const top = name.split('.')[0].trim();
    if (top && !local.has(top) && !names.includes(top)) names.push(top);
  };
  for (const match of text.matchAll(/#\{([^}]*)\}|\{\{\s*(?:if|when)\s+([^}]*)\}\}|\{\{\s*foreach\b([^}]*)\}\}|\{\{\s*@fn:\w+\(([^)]*)\)\s*\}\}/g)) {
    const [, param, condition, foreach, fnArgs] = match;
    if (param !== undefined) {
      const parts = param.replace(/\s/g, '').split(',');
      add(parts.find((part) => !part.includes('=')) ?? '');
    } else if (condition !== undefined) {
      expressionNames(condition).forEach(add);
    } else if (foreach !== undefined) {
      const collection = /\bcollection\s*=\s*["']([^"']+)["']/.exec(foreach);
      if (collection) add(collection[1]);
    } else if (fnArgs !== undefined) {
      expressionNames(fnArgs).forEach(add);
    }
  }
  return names;
}
