import { describe, expect, it } from 'vitest';
import { statementStartLines } from '@/common/utils/sql';

describe('statementStartLines', () => {
  it('각 문장의 첫 글자가 있는 줄을 돌려준다', () => {
    expect(statementStartLines('select 1;\n\n  select 2\n  from t;\nselect 3')).toEqual([0, 2, 4]);
  });

  it('문자열과 주석 안의 ; 는 구분자로 보지 않는다', () => {
    const sql = 'select \'a;b\' from t;\n-- x;y\nselect "c;d"\n/* ;\n; */ from t2;select \'it\'\'s;\'';
    expect(statementStartLines(sql)).toEqual([0, 1, 4]);
  });

  it('빈 문장과 끝의 ; 는 건너뛴다', () => {
    expect(statementStartLines(';;\nselect 1;;\n\n')).toEqual([1]);
  });
});
