import type { ResultColumn } from '@/pages/database/workspace/apis';
import { describe, expect, it } from 'vitest';
import { columnInsertText } from '@/pages/database/workspace/tools/resultColumnText';

const ID: ResultColumn = { no: 1, key: 'ID', label: 'ID', number: true };
const NAME: ResultColumn = { no: 2, key: 'NAME', label: 'NAME' };
const BODY: ResultColumn = { no: 3, key: 'BODY', label: 'BODY', lob: true };

describe('columnInsertText(기존 addTextChangeFormat)', () => {
  it('컬럼명 추가: 쉼표로 잇는다', () => {
    expect(columnInsertText([ID, NAME])).toBe('ID , NAME ');
  });

  it('컬럼명 & 값 추가: 한 값은 =, 여러 값은 in, 숫자는 따옴표 없이, 같은 값은 한 번', () => {
    expect(columnInsertText([ID, NAME], [{ ID: 1, NAME: 'a' }])).toBe('ID=1 \nand NAME=\'a\' ');
    expect(columnInsertText([ID, NAME], [{ ID: 1, NAME: 'a' }, { ID: 2, NAME: 'a' }])).toBe('ID in (1,2) \nand NAME=\'a\' ');
  });

  it('빈 값은 숫자 0, 문자 \'\', LOB 는 값 없이 이름만', () => {
    expect(columnInsertText([ID, NAME, BODY], [{ ID: null, NAME: '', BODY: 'x' }])).toBe('ID=0 \nand NAME=\'\' \nand BODY ');
  });
});
