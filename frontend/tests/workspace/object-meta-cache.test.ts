import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchObjects: vi.fn(), fetchObjectColumns: vi.fn(), fetchObjectDdl: vi.fn() }));
vi.mock('@/pages/database/workspace/apis', () => ({ fetchObjects: api.fetchObjects, fetchObjectColumns: api.fetchObjectColumns }));
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchObjectDdl: api.fetchObjectDdl }));

const { invalidateObjectMeta, loadObjectColumns, loadObjectList } = await import('@/pages/database/workspace/objectMetaCache');

describe('객체 메타 정보 캐시', () => {
  beforeEach(() => {
    invalidateObjectMeta('C1');
    invalidateObjectMeta('C2');
    api.fetchObjects.mockReset().mockImplementation(async (_conuid: string, type: string) => (type === 'table'
      ? [{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID' }, { name: 'PRICE' }] }, { name: 'STOCK', colList: [{ name: 'QTY' }] }]
      : [{ name: 'P_CALC' }]));
    api.fetchObjectColumns.mockReset().mockResolvedValue([{ name: 'ARG1' }]);
  });

  it('객체 목록은 한 번만 읽고, 목록에 함께 온 컬럼은 다시 조회하지 않는다', async () => {
    await loadObjectList('C1', 'table', 'PUBLIC');
    await loadObjectList('C1', 'table', 'PUBLIC');
    expect(api.fetchObjects).toHaveBeenCalledTimes(1);

    expect((await loadObjectColumns('C1', 'table', 'PRODUCT', 'PUBLIC')).map((column) => column.name)).toEqual(['PRODUCT_ID', 'PRICE']);
    expect((await loadObjectColumns('C1', 'table', 'STOCK', 'PUBLIC')).map((column) => column.name)).toEqual(['QTY']);
    expect(api.fetchObjectColumns).not.toHaveBeenCalled();
  });

  it('목록을 읽는 중에 컬럼을 물어도 목록을 기다려 쓴다', async () => {
    const list = loadObjectList('C1', 'table', 'PUBLIC');
    const columns = loadObjectColumns('C1', 'table', 'PRODUCT', 'PUBLIC');
    await list;
    expect((await columns).map((column) => column.name)).toEqual(['PRODUCT_ID', 'PRICE']);
    expect(api.fetchObjectColumns).not.toHaveBeenCalled();
  });

  it('목록에 컬럼이 없는 객체와 목록을 읽지 않은 객체는 한 번만 조회한다', async () => {
    await loadObjectList('C1', 'procedure', 'PUBLIC');
    await loadObjectColumns('C1', 'procedure', 'P_CALC', 'PUBLIC');
    await loadObjectColumns('C1', 'procedure', 'P_CALC', 'PUBLIC');
    expect(api.fetchObjectColumns).toHaveBeenCalledTimes(1);

    await loadObjectColumns('C1', 'table', 'PRODUCT', 'OTHER');
    expect(api.fetchObjectColumns).toHaveBeenCalledTimes(2);
    expect(api.fetchObjects).toHaveBeenCalledTimes(1);
  });

  it('객체 하나를 새로 고치면 그 객체만 다시 읽고, 읽은 값을 목록에도 넣는다', async () => {
    await loadObjectList('C1', 'table', 'PUBLIC');
    api.fetchObjectColumns.mockResolvedValue([{ name: 'PRODUCT_ID' }, { name: 'PRICE' }, { name: 'NEW_COL' }]);
    invalidateObjectMeta('C1', { objectType: 'table', name: 'PRODUCT', schema: 'PUBLIC' });

    expect((await loadObjectColumns('C1', 'table', 'PRODUCT', 'PUBLIC')).map((column) => column.name)).toEqual(['PRODUCT_ID', 'PRICE', 'NEW_COL']);
    expect(api.fetchObjectColumns).toHaveBeenCalledTimes(1);
    // 다른 객체와 목록은 그대로 쓴다
    await loadObjectColumns('C1', 'table', 'STOCK', 'PUBLIC');
    const list = await loadObjectList('C1', 'table', 'PUBLIC');
    expect(api.fetchObjectColumns).toHaveBeenCalledTimes(1);
    expect(api.fetchObjects).toHaveBeenCalledTimes(1);
    expect((list.find((item) => item.name === 'PRODUCT')?.colList as { name: string }[]).map((column) => column.name)).toContain('NEW_COL');
  });

  it('새로 고침(refresh)과 접속 전체 비우기는 목록을 다시 읽고, 다른 접속은 그대로 둔다', async () => {
    await loadObjectList('C1', 'table', 'PUBLIC');
    await loadObjectList('C2', 'table', 'PUBLIC');
    await loadObjectList('C1', 'table', 'PUBLIC', true);
    expect(api.fetchObjects).toHaveBeenLastCalledWith('C1', 'table', true, 'PUBLIC');
    expect(api.fetchObjects).toHaveBeenCalledTimes(3);

    invalidateObjectMeta('C1');
    await loadObjectList('C1', 'table', 'PUBLIC');
    await loadObjectList('C2', 'table', 'PUBLIC');
    expect(api.fetchObjects).toHaveBeenCalledTimes(4);
  });

  it('실패한 목록 조회는 남기지 않는다', async () => {
    api.fetchObjects.mockRejectedValueOnce(new Error('조회 실패'));
    await expect(loadObjectList('C1', 'table', 'PUBLIC')).rejects.toThrow('조회 실패');
    expect(await loadObjectList('C1', 'table', 'PUBLIC')).toHaveLength(2);
  });
});
