import type { ErdJson } from '@daracl/diagram';
import { describe, expect, it } from 'vitest';
import { diffErd, mergeMissingTables, parseErdDoc, withSchema } from '@/pages/database/workspace/tools/erd/erdModel';

const json = (patch: Partial<ErdJson> = {}): ErdJson => ({
  version: 1,
  viewMode: 'physical',
  tables: [
    { name: 'PRODUCT', remarks: '상품', colList: [{ name: 'PRODUCT_ID', typeAndLength: 'INTEGER', nullable: 'N', constraints: 'PK' }, { name: 'NAME', typeAndLength: 'VARCHAR(100)', nullable: 'Y' }] },
    { name: 'STOCK', colList: [{ name: 'STOCK_ID', typeAndLength: 'INTEGER', constraints: 'PK' }, { name: 'PRODUCT_ID', typeAndLength: 'INTEGER', nullable: 'N' }] },
  ],
  relations: [{ table: 'STOCK', columns: ['PRODUCT_ID'], refTable: 'PRODUCT', refColumns: ['PRODUCT_ID'] }],
  positions: { PRODUCT: { x: 0, y: 0 }, STOCK: { x: 300, y: 0 } },
  collapsed: [],
  ...patch,
});

describe('ERD 저장 값', () => {
  it('스키마별로 묶어 저장하고, 한 스키마만 바꿔 넣는다', () => {
    const doc = withSchema(parseErdDoc(null), 'PUBLIC', json());
    const next = withSchema(doc, 'OTHER', json({ tables: [] }));
    expect(Object.keys(next.schemas)).toEqual(['PUBLIC', 'OTHER']);
    expect(next.schemas.PUBLIC).toBe(doc.schemas.PUBLIC);
    expect(parseErdDoc(JSON.stringify(next)).schemas.PUBLIC.tables.length).toBe(2);
  });

  it('비었거나 모양이 다른 값은 빈 문서로 읽는다', () => {
    expect(parseErdDoc('')).toEqual({ format: 1, schemas: {} });
    expect(parseErdDoc('not json').schemas).toEqual({});
    expect(parseErdDoc('{"schemas":{"A":{"tables":"x"},"B":{"tables":[]}}}').schemas).toEqual({ B: { tables: [] } });
  });
});

describe('ERD 비교', () => {
  it('같으면 same, 위치만 다르면 배치 차이로 센다', () => {
    expect(diffErd(json(), json())).toMatchObject({ same: true, layoutChanges: 0 });
    expect(diffErd(json(), json({ positions: { PRODUCT: { x: 50, y: 0 }, STOCK: { x: 300, y: 0 } } }))).toMatchObject({ same: true, layoutChanges: 1 });
  });

  it('테이블 / 컬럼 / 관계의 추가 · 삭제 · 변경을 찾는다', () => {
    const after = json({
      tables: [
        { name: 'PRODUCT', remarks: '상품 정보', colList: [{ name: 'PRODUCT_ID', typeAndLength: 'BIGINT', nullable: 'N', constraints: 'PK' }, { name: 'PRICE', typeAndLength: 'INTEGER' }] },
        { name: 'ORDERS', colList: [{ name: 'ORDER_ID', constraints: 'PK' }] },
      ],
      relations: [],
    });
    const diff = diffErd(json(), after);
    expect(diff.same).toBe(false);
    expect(diff.addedTables).toEqual(['ORDERS']);
    expect(diff.removedTables).toEqual(['STOCK']);
    expect(diff.removedRelations).toEqual(['STOCK(PRODUCT_ID) → PRODUCT(PRODUCT_ID)']);
    expect(diff.changedTables).toEqual([{
      name: 'PRODUCT',
      remarks: { before: '상품', after: '상품 정보' },
      addedColumns: ['PRICE'],
      removedColumns: ['NAME'],
      changedColumns: [{ name: 'PRODUCT_ID', fields: [{ field: 'type', before: 'INTEGER', after: 'BIGINT' }] }],
    }]);
  });

  it('관계선 끝 모양이 바뀌면 바뀐 관계, 한쪽이 없으면 모두 추가 / 삭제', () => {
    const styled = json({ relations: [{ table: 'STOCK', columns: ['PRODUCT_ID'], refTable: 'PRODUCT', refColumns: ['PRODUCT_ID'], childMarker: 'zero-many' }] });
    expect(diffErd(json(), styled).changedRelations).toEqual(['STOCK(PRODUCT_ID) → PRODUCT(PRODUCT_ID)']);
    expect(diffErd(null, json()).addedTables).toEqual(['PRODUCT', 'STOCK']);
    expect(diffErd(json(), null).removedTables).toEqual(['PRODUCT', 'STOCK']);
  });
});

describe('없는 테이블만 넣기', () => {
  const fk = (fkTable: string, pkTable: string) => ({ fkName: `FK_${fkTable}_${pkTable}`, fkTable, fkColumn: 'PRODUCT_ID', pkTable, pkColumn: 'PRODUCT_ID', keySeq: 1 });

  it('있는 테이블 / 관계 / 위치는 그대로 두고, 없는 테이블을 그림 아래에 놓는다', () => {
    const current = json();
    const db = [
      { name: 'product', colList: [{ name: 'CHANGED' }] },
      { name: 'ORDERS', colList: [{ name: 'ORDER_ID' }, { name: 'PRODUCT_ID' }] },
      { name: 'MEMO', colList: [] },
    ];
    const merged = mergeMissingTables(current, db, [fk('STOCK', 'PRODUCT'), fk('ORDERS', 'PRODUCT'), fk('ORDERS', 'NOT_HERE')]);
    expect(merged.added).toEqual(['ORDERS', 'MEMO']);
    // 이름이 같은(대소문자 무시) 테이블은 DB 값으로 바꾸지 않는다
    expect(merged.tables.slice(0, 2)).toEqual(current.tables);
    // 새 테이블이 끝인 FK 만 더한다: 기존 테이블끼리의 FK, 한쪽이 없는 FK 는 뺀다
    expect(merged.relations).toEqual([...current.relations, fk('ORDERS', 'PRODUCT')]);
    expect(merged.positions.PRODUCT).toEqual({ x: 0, y: 0 });
    expect(merged.positions.ORDERS.y).toBeGreaterThan(0 + 32 + 2 * 20);
    expect(merged.positions.MEMO).toEqual({ x: merged.positions.ORDERS.x + 320, y: merged.positions.ORDERS.y });
  });

  it('더할 테이블이 없으면 added 가 비어 있다', () => {
    expect(mergeMissingTables(json(), json().tables, []).added).toEqual([]);
  });
});
