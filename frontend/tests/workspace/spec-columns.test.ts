import { describe, expect, it } from 'vitest';
import { checkedNames, checkedSpecColumns, specRows } from '@/pages/database/workspace/tools/ExportDialogs';

const ALL = [{ code: 'NO', title: 'NO', custom: { width: 2 } }, { code: 'NAME', title: 'NAME', custom: { width: 15 } }, { code: 'TYPE', title: 'TYPE' }];

describe('명세서 컬럼 그리드', () => {
  it('저장한 설정이 없으면 전부 체크, 있으면 저장한 것(순서대로)만 체크하고 나머지는 뒤에 붙인다', () => {
    expect(specRows(ALL, []).map((row) => `${row.code}:${row.checked}:${row.width}`)).toEqual(['NO:true:2', 'NAME:true:15', 'TYPE:true:undefined']);
    const rows = specRows(ALL, [{ code: 'NAME', title: '이름', width: 20 }]);
    expect(rows.map((row) => `${row.code}:${row.checked}:${row.title}:${row.width}`)).toEqual(['NAME:true:이름:20', 'NO:false:NO:2', 'TYPE:false:TYPE:undefined']);
  });

  it('체크한 행만 그리드 순서대로, 빈 이름은 코드로, 너비는 양수만 보낸다', () => {
    const rows = [{ code: 'TYPE', title: ' ', width: '' }, { code: 'NO', title: 'NO', width: 2 }, { code: 'NAME', title: '컬럼명', width: '15' }];
    expect(checkedSpecColumns(rows, ['NAME', 'TYPE'])).toEqual([{ code: 'TYPE', title: 'TYPE' }, { code: 'NAME', title: '컬럼명', width: 15 }]);
  });
});

describe('DDL 객체 체크 그리드', () => {
  it('체크한 이름을 목록 순서대로 돌려준다', () => {
    expect(checkedNames([{ name: 'A' }, { name: 'B' }, { name: 'C' }], ['C', 'A', 'X'])).toEqual(['A', 'C']);
  });
});
