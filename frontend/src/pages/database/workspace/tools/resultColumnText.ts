import type { ResultColumn } from '../apis';

type Row = Record<string, unknown>;

/**
 * 결과 그리드에서 고른 컬럼(과 값)을 편집기에 넣을 문장으로 바꾼다(기존 varsql.db.ui.js addTextChangeFormat).
 * - 값 없이: `A , B ` (컬럼명 추가)
 * - 값과 함께: `A=1 \nand B='x' `, 값이 여러 개면 `A in (1,2) ` (컬럼명 & 값 추가). 같은 값은 한 번만, 20개마다 줄바꿈
 */
export function columnInsertText(headers: ResultColumn[], rows?: Row[]): string {
  const withData = Array.isArray(rows);
  const separator = withData ? 'and ' : ', ';
  const data = rows ?? [];

  return headers.map((header, index) => {
    let format = '{col}';
    let value: string | number | null = null;
    if (header.lob !== true) {
      const parts: string[] = [];
      const seen: unknown[] = [];
      let count = 0;
      for (const row of data) {
        const raw = row[header.key];
        if (raw && !seen.includes(raw)) {
          if (count > 0) parts.push(',');
          parts.push(header.number ? String(raw) : `'${String(raw)}'`);
          count += 1;
          if (count % 20 === 0) parts.push('\n');
          seen.push(raw);
        }
      }
      if (parts.length > 1 && withData) {
        value = parts.join('');
        format = '{col} in ({val})';
      } else {
        value = parts[0] ?? null;
        format = withData ? '{col}={val}' : '{col}';
      }
    }
    if (value == null || String(value).trim() === '') value = header.number ? 0 : '\'\'';
    if (index !== 0) {
      format = separator + format;
      if (separator.trim() !== ',') format = `\n${format}`;
    }
    return `${format.replace('{col}', header.label).replace('{val}', String(value))} `;
  }).join('');
}
