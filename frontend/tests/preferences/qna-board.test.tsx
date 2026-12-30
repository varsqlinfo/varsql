import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '@/common/components/ConfirmDialog';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchQnaList: vi.fn(), createQna: vi.fn(), updateQna: vi.fn(), deleteQna: vi.fn() }));
vi.mock('@/pages/user/qna/apis', () => api);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const grids = vi.hoisted(() => ({ props: {} as Record<string, { pageSize?: number; rowHeight?: number; searchPlaceholder?: string }> }));
// 그리드 대신 : rowClickFields 열만 버튼으로 그려 누를 수 있게 한다(검색은 그리드 toolbar 가 한다)
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useEffect, useImperativeHandle, useRef, useState } = await import('react');
  type Row = Record<string, unknown>;
  type Props = { label: string; fields: { name: string }[]; load: (query: unknown) => Promise<{ list: Row[] }>; deps?: unknown[]; pageSize?: number; rowHeight?: number; searchPlaceholder?: string; rowClickFields?: string[]; onRowClick?: (item: Row) => void };
  return {
    ListGrid: forwardRef(({ label, fields, load, deps = [], pageSize, rowHeight, searchPlaceholder, rowClickFields = [], onRowClick }: Props, ref) => {
      grids.props[label] = { pageSize, rowHeight, searchPlaceholder };
      const [rows, setRows] = useState<Row[]>([]);
      const loadRef = useRef(load);
      loadRef.current = load;
      const read = () => void loadRef.current({ page: 1, pageSize, searchValue: '' }).then((result) => setRows(result.list));
      useEffect(read, [JSON.stringify(deps)]);
      useImperativeHandle(ref, () => ({ reload: read, search: read, checkedItems: () => [], clearChecked: () => undefined }));
      return (
        <table aria-label={label}>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {fields.map((field) => (
                  <td key={field.name}>
                    {rowClickFields.includes(field.name) ? <button type="button" onClick={() => onRowClick?.(row)}>{String(row[field.name])}</button> : String(row[field.name] ?? '')}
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

const { QnaBoard } = await import('@/pages/user/qna/QnaBoard');

const WAITING = { qnaid: 'Q1', title: '접속 문의', question: '질문 1', answer: null, answerDt: null, answerYn: 'N', regDt: '2026-12-20 09:00:00' };
const ANSWERED = { qnaid: 'Q2', title: '권한 문의', question: '질문 2', answer: '권한을 줬습니다.', answerDt: '2026-12-20 10:00:00', answerYn: 'Y', regDt: '2026-12-19 09:00:00' };

function renderBoard(scope: 'user' | 'guest' = 'user') {
  render(
    <>
      <QnaBoard scope={scope} />
      <ConfirmHost />
    </>,
  );
}

describe('문의(QnA)', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchQnaList.mockResolvedValue({ list: [WAITING, ANSWERED], pagination: { page: 1, pageSize: 10, totalCount: 2, totalPages: 1 } });
    api.createQna.mockResolvedValue(undefined);
    api.deleteQna.mockResolvedValue(undefined);
  });

  it('새 문의를 등록한다(guest 는 guest API)', async () => {
    renderBoard('guest');
    await screen.findByText('접속 문의');
    expect(api.fetchQnaList).toHaveBeenCalledWith('guest', { page: 1, pageSize: 15, searchValue: '' });

    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(fieldByLabel('제목')).toHaveAttribute('aria-invalid', 'true');
    expect(api.createQna).not.toHaveBeenCalled();

    await userEvent.type(fieldByLabel('제목'), '새 제목');
    await userEvent.type(fieldByLabel('질문'), '새 질문');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(api.createQna).toHaveBeenCalledWith('guest', { title: '새 제목', question: '새 질문' }));
    expect(api.fetchQnaList).toHaveBeenCalledTimes(2);
  });

  it('목록은 그리드로 그린다 : 15건, 행 높이 32, toolbar 검색, 답변 여부 열', async () => {
    renderBoard();
    await screen.findByText('접속 문의');
    expect(grids.props['문의 목록']).toEqual({ pageSize: 15, rowHeight: 32, searchPlaceholder: '제목 / 내용 검색' });
    const rows = within(screen.getByRole('table', { name: '문의 목록' })).getAllByRole('row');
    expect(rows[0]).not.toHaveTextContent('답변');
    expect(rows[1]).toHaveTextContent('답변');
  });

  it('답변이 달린 문의는 답변을 보여 주고 삭제할 수 없다', async () => {
    renderBoard();
    await userEvent.click(await screen.findByRole('button', { name: /권한 문의/ }));
    expect(screen.getByText('권한을 줬습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('삭제는 확인 후 한다', async () => {
    renderBoard();
    await userEvent.click(await screen.findByRole('button', { name: /접속 문의/ }));
    expect(screen.getByText('아직 답변이 없습니다.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    const dialog = screen.getByRole('alertdialog');
    // 취소에 초점(Enter 로 바로 지워지지 않게)
    expect(within(dialog).getByRole('button', { name: '취소' })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(api.deleteQna).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(api.deleteQna).toHaveBeenCalledWith('user', 'Q1'));
  });
});
