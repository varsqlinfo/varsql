import { describe, expect, it } from 'vitest';
import { alignColumns, compareObjectList, defaultSchema, lineTitle, searchObjects } from '@/pages/manager/dbCompare';

const col = (name: string, typeAndLength = 'INTEGER', extra: Record<string, string> = {}) => ({ name, typeAndLength, nullable: 'Y', constraints: '', defaultVal: '', comment: '', ...extra });

describe('DB 비교(기존 dbCompareMgmt 규칙)', () => {
  it('테이블: 이름은 대문자로 짝짓고 동일 / 다름 / 없는 수와 결과 글을 만든다', () => {
    const result = compareObjectList(
      [
        { name: 'same_t', remarks: 'a', colList: [col('ID')] },
        { name: 'DIFF_T', remarks: '원천', colList: [col('ID'), col('NAME', 'VARCHAR(10)'), col('ONLY_S')] },
        { name: 'SRC_ONLY', colList: [] },
      ],
      [
        { name: 'SAME_T', remarks: 'a', colList: [col('id')] },
        { name: 'DIFF_T', remarks: '대상', colList: [col('ID'), col('NAME', 'VARCHAR(20)'), col('ONLY_T')] },
        { name: 'TGT_ONLY', colList: [] },
      ],
      'table',
      true,
    );
    expect(result.same).toEqual(['SAME_T']);
    expect(result.different).toEqual(['DIFF_T']);
    expect(result.empty).toEqual(['SRC_ONLY']);
    expect(result.lines.map((line) => [line.kind, line.name])).toEqual([['different', 'DIFF_T'], ['sourceOnly', 'SRC_ONLY'], ['targetOnly', 'TGT_ONLY']]);
    const diff = result.lines[0];
    expect(diff.kind === 'different' && diff.details).toEqual([
      '테이블의 설명이 같지 않습니다. 원천 : [원천] 대상 : [대상]',
      '# 원천 #',
      'Column : NAME \t 데이터타입 원천 : [VARCHAR(10)] 대상 : [VARCHAR(20)]',
      '대상 테이블에 [ONLY_S] 컬럼이 존재 하지 않습니다.',
      '# 대상 #',
      '원천 테이블에 [ONLY_T] 컬럼이 존재 하지 않습니다.',
    ]);
    expect(lineTitle(result.lines[1], 'table')).toBe('대상에 [SRC_ONLY] 존재 하지 않습니다');
    expect(lineTitle(result.lines[2], 'table')).toBe('원천에 [TGT_ONLY] 존재 하지 않습니다');
    expect(lineTitle(diff, 'table')).toBe('DIFF_T 테이블 정보가 동일하지 않습니다.');
  });

  it('대소문자 무시를 끄면 컬럼 이름 / 값의 대소문자도 다르게 본다', () => {
    const source = [{ name: 'T', colList: [col('ID', 'integer')] }];
    const target = [{ name: 'T', colList: [col('id', 'INTEGER')] }];
    expect(compareObjectList(source, target, 'table', true).same).toEqual(['T']);
    const strict = compareObjectList(source, target, 'table', false);
    expect(strict.different).toEqual(['T']);
    const line = strict.lines[0];
    expect(line.kind === 'different' && line.details).toContain('대상 테이블에 [ID] 컬럼이 존재 하지 않습니다.');
  });

  it('그 밖의 객체: 모든 속성을 비교하고 createScript 는 같지 않다고만 쓴다', () => {
    const result = compareObjectList(
      [{ name: 'v1', remarks: 'x', createScript: 'create view v1 as select 1' }, { name: 'V2', createScript: 'a' }],
      [{ name: 'V1', remarks: 'y', createScript: 'CREATE VIEW V1 AS SELECT 2' }, { name: 'V2', createScript: 'A' }],
      'view',
      true,
    );
    expect(result.same).toEqual(['V2']);
    const line = result.lines[0];
    expect(line.kind === 'different' && line.details).toEqual(['[remarks] 같지 않습니다. 원천 : x 대상 : y', '[createScript] 같지 않습니다.']);
    expect(lineTitle(line, 'view')).toBe('## V1');
    // 대소문자 무시를 끄면 이름이 달라 짝이 없다
    expect(compareObjectList([{ name: 'v1' }], [{ name: 'V1' }], 'view', false).empty).toEqual(['v1']);
  });

  it('상세 컬럼: 원천 순서로 맞추고 다른 칸, 빈 행, 대상에만 있는 행을 표시한다', () => {
    const aligned = alignColumns([col('A'), col('B', 'VARCHAR(1)'), col('C')], [col('B', 'VARCHAR(2)'), col('A'), col('D')], true, true);
    expect(aligned.source.map((row) => [row.name, row._ne])).toEqual([['A', []], ['B', ['typeAndLength']], ['C', []]]);
    expect(aligned.target.map((row) => [row.name ?? null, row._missing ?? false, row._extra ?? false])).toEqual([
      ['A', false, false],
      ['B', false, false],
      [null, true, false],
      ['D', false, true],
    ]);
    // Compare view 를 끄면 빈 행을 뺀다
    expect(alignColumns([col('A'), col('C')], [col('A')], true, false).target.map((row) => row.name)).toEqual(['A']);
    // 한쪽이 비면 그대로
    expect(alignColumns([col('A')], [], true, true)).toMatchObject({ source: [{ name: 'A' }], target: [] });
  });

  it('검색, 스키마 기본값', () => {
    const items = [{ name: 'USER_INFO', remarks: '사용자' }, { name: 'ORDERS', remarks: '주문' }];
    expect(searchObjects(items, 'userinfo').map((item) => item.name)).toEqual(['USER_INFO']);
    expect(searchObjects(items, '주문').map((item) => item.name)).toEqual(['ORDERS']);
    expect(searchObjects(items, ' ')).toHaveLength(2);
    expect(defaultSchema(['A', 'B'], 'B')).toBe('B');
    expect(defaultSchema(['A', 'B'], 'C')).toBe('A');
  });
});
