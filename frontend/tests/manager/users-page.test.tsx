import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchUsers: vi.fn(), fetchUserDetail: vi.fn() }));
const grids = vi.hoisted(() => ({ props: {} as Record<string, { rowClickFields?: string[] }> }));

vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
// 그리드 대신: rowClickFields 열만 버튼으로 그려 누를 수 있게 한다
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useEffect, useState } = await import('react');
  type Props = {
    label: string;
    fields: { name: string }[];
    load?: (query: unknown) => Promise<{ list: Record<string, unknown>[] }>;
    items?: Record<string, unknown>[];
    rowClickFields?: string[];
    onRowClick?: (item: Record<string, unknown>) => void;
  };
  return {
    ListGrid: forwardRef(({ label, fields, load, items, rowClickFields, onRowClick }: Props, _ref) => {
      grids.props[label] = { rowClickFields };
      const [rows, setRows] = useState<Record<string, unknown>[]>(items ?? []);
      useEffect(() => {
        if (load) void load({}).then((result) => setRows(result.list));
        else setRows(items ?? []);
      }, [items]);
      return (
        <table aria-label={label}>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {fields.map((field) => (
                  <td key={field.name}>
                    {rowClickFields?.includes(field.name)
                      ? <button type="button" onClick={() => onRowClick?.(row)}>{String(row[field.name])}</button>
                      : String(row[field.name] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }),
  };
});

const { default: UsersPage } = await import('@/pages/manager/pages/UsersPage');

const USER = { viewid: 'v1', uid: 'kim', uname: '김철수', uemail: 'kim@example.com', orgNm: '바라', deptNm: '개발', userRole: 'USER', description: '설명 글', acceptYn: true, blockYn: false, regDt: '2026-12-01' };

describe('사용자 관리', () => {
  beforeEach(() => {
    api.fetchUsers.mockResolvedValue({ list: [USER], pagination: null });
    api.fetchUserDetail.mockResolvedValue({
      user: USER,
      groups: [{ groupId: 'g1', groupName: '개발 그룹', groupDesc: '개발자' }],
      databases: [{ vconnid: 'd1', vname: 'testdb', blockYn: 'N', manager: false }, { vconnid: 'd2', vname: 'testdb2', blockYn: 'Y', manager: false }],
    });
  });

  it('아이디 열만 누를 수 있고, 누르면 오른쪽에 사용자 정보, DB 그룹, 사용할 수 있는 DB 가 차례로 나온다', async () => {
    render(<UsersPage />);
    expect(grids.props['사용자 목록'].rowClickFields).toEqual(['uid']);
    const list = await screen.findByRole('table', { name: '사용자 목록' });
    // 이름은 글자, 아이디만 버튼
    expect(within(list).queryByRole('button', { name: '김철수' })).toBeNull();
    fireEvent.click(await within(list).findByRole('button', { name: 'kim' }));

    const detail = screen.getByRole('region', { name: '사용자 상세' });
    const info = await within(detail).findByRole('table', { name: '사용자 정보' });
    expect(api.fetchUserDetail).toHaveBeenCalledWith('v1');
    expect(within(info).getByRole('rowheader', { name: '메일' }).nextElementSibling?.textContent).toBe('kim@example.com');
    expect(within(info).getByRole('rowheader', { name: '회사 / 부서' }).nextElementSibling?.textContent).toBe('바라 / 개발');
    expect(within(info).getByRole('rowheader', { name: '상태' }).nextElementSibling?.textContent).toBe('승인');

    const groups = within(detail).getByRole('table', { name: 'DB 그룹' });
    const dbs = within(detail).getByRole('table', { name: '사용할 수 있는 DB' });
    expect(within(detail).getByText('DB 그룹 1')).toBeTruthy();
    expect(within(detail).getByText('사용할 수 있는 DB 2')).toBeTruthy();
    expect(groups.textContent).toContain('개발 그룹');
    await waitFor(() => expect(dbs.textContent).toContain('testdb2'));
    expect(dbs.textContent).toContain('차단');
    // 순서: 사용자 정보 → DB 그룹 → 사용할 수 있는 DB
    expect(info.compareDocumentPosition(groups) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(groups.compareDocumentPosition(dbs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
