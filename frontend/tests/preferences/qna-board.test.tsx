import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '@/common/components/ConfirmDialog';
import { QnaBoard } from '@/pages/user/qna/QnaBoard';
import { fieldByLabel } from '../helpers';

const api = vi.hoisted(() => ({ fetchQnaList: vi.fn(), createQna: vi.fn(), updateQna: vi.fn(), deleteQna: vi.fn() }));
vi.mock('@/pages/user/qna/apis', () => api);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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
    expect(api.fetchQnaList).toHaveBeenCalledWith('guest', { page: 1, pageSize: 10, searchValue: '' });

    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(fieldByLabel('제목')).toHaveAttribute('aria-invalid', 'true');
    expect(api.createQna).not.toHaveBeenCalled();

    await userEvent.type(fieldByLabel('제목'), '새 제목');
    await userEvent.type(fieldByLabel('질문'), '새 질문');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(api.createQna).toHaveBeenCalledWith('guest', { title: '새 제목', question: '새 질문' }));
    expect(api.fetchQnaList).toHaveBeenCalledTimes(2);
  });

  it('검색어로 1페이지부터 다시 조회한다', async () => {
    renderBoard();
    await screen.findByText('접속 문의');
    await userEvent.type(screen.getByLabelText('문의 검색'), ' 권한 ');
    await userEvent.click(screen.getByRole('button', { name: '검색' }));
    await waitFor(() => expect(api.fetchQnaList).toHaveBeenLastCalledWith('user', { page: 1, pageSize: 10, searchValue: '권한' }));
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
