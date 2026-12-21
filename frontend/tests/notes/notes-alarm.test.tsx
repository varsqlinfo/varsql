import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultNoteTitle, SendNoteDialog, validateSendNote } from '@/common/notes/SendNoteDialog';
import { useNoteAlarm } from '@/common/notes/store';
import { NoteAlarm } from '@/layouts/NoteAlarm';

const notesApi = vi.hoisted(() => ({ fetchNewNotes: vi.fn(), searchRecipients: vi.fn(), sendNote: vi.fn() }));
const prefApi = vi.hoisted(() => ({ markNoteViewed: vi.fn(), fetchNoteReplies: vi.fn(), replyNote: vi.fn(), fetchBatchHistory: vi.fn() }));
vi.mock('@/common/notes/apis', () => notesApi);
vi.mock('@/pages/user/preferences/apis', () => prefApi);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const NOTE = { noteId: 'N1', noteTitle: '회의 자료', noteType: 'NOTE', noteCont: '내용입니다', parentNoteId: null, regUserInfo: '홍길동(hong)', regDt: '2026-12-20 10:00:00', viewDt: null, recvUsers: null };
const USERS = [
  { viewid: 'V1', uid: 'kim', uname: '김철수', deptNm: '개발' },
  { viewid: 'V2', uid: 'lee', uname: '이영희', deptNm: null },
];

describe('쪽지 보내기', () => {
  beforeEach(() => {
    Object.values(notesApi).forEach((fn) => fn.mockReset());
    notesApi.searchRecipients.mockResolvedValue(USERS);
    notesApi.sendNote.mockResolvedValue(undefined);
  });

  it('제목과 받는 사람을 검사한다', () => {
    expect(validateSendNote({ noteTitle: ' ', recipients: [] })).toEqual({ noteTitle: '제목을 입력하세요.', recipients: '받는 사람을 추가하세요.' });
    expect(validateSendNote({ noteTitle: 'a'.repeat(1001), recipients: USERS })).toHaveProperty('noteTitle');
    expect(validateSendNote({ noteTitle: '제목', recipients: USERS })).toEqual({});
    expect(defaultNoteTitle(new Date(2026, 0, 2, 3, 4))).toBe('2026-01-02 03:04_title');
  });

  it('받는 사람을 검색해 추가 / 빼고 SQL 을 보낸다', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SendNoteDialog open onClose={onClose} initialContent="select 1" />);
    const dialog = screen.getByRole('dialog', { name: '쪽지 보내기' });
    expect(screen.getByLabelText('받는 사람 검색')).toHaveFocus();
    expect(screen.getByLabelText(/^내용/)).toHaveValue('select 1');

    // 받는 사람 없이 보내면 오류
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(screen.getByText('받는 사람을 추가하세요.')).toBeInTheDocument();
    expect(notesApi.sendNote).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('받는 사람 검색'), '김{Enter}');
    expect(notesApi.searchRecipients).toHaveBeenCalledWith('김');
    await user.click(await screen.findByRole('button', { name: '김철수(kim) 추가' }));
    await user.click(screen.getByRole('button', { name: '이영희(lee) 추가' }));
    expect(screen.getByRole('button', { name: '김철수(kim) 추가' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '이영희(lee) 빼기' }));
    expect(within(screen.getByRole('list', { name: '받는 사람 목록' })).getAllByRole('listitem')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(notesApi.sendNote).toHaveBeenCalledWith(expect.objectContaining({ noteCont: 'select 1', recipients: [USERS[0]] }));
  });

  it('Esc 로 닫는다', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SendNoteDialog open onClose={onClose} />);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('상단 쪽지 알림', () => {
  beforeEach(() => {
    Object.values(notesApi).forEach((fn) => fn.mockReset());
    Object.values(prefApi).forEach((fn) => fn.mockReset());
    useNoteAlarm.getState().reset();
    notesApi.fetchNewNotes.mockResolvedValue([NOTE]);
    prefApi.markNoteViewed.mockResolvedValue(undefined);
    prefApi.fetchNoteReplies.mockResolvedValue([]);
  });

  it('읽지 않은 쪽지 수를 보여 주고, 열면 읽음 표시 후 목록에서 뺀다', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><NoteAlarm openInNewTab /></MemoryRouter>);
    const bell = await screen.findByRole('button', { name: '새 쪽지 1개' });
    await user.click(bell);
    expect(bell).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: '새 쪽지' });
    expect(within(panel).getByRole('link', { name: /쪽지함 열기/ })).toHaveAttribute('target', '_blank');

    notesApi.fetchNewNotes.mockResolvedValue([]);
    await user.click(within(panel).getByRole('button', { name: /회의 자료/ }));
    expect(prefApi.markNoteViewed).toHaveBeenCalledWith('N1');
    const dialog = screen.getByRole('dialog', { name: '쪽지' });
    expect(within(dialog).getByText('내용입니다')).toBeInTheDocument();
    // 받은 사용자 쪽지라 답장할 수 있다
    expect(within(dialog).getByLabelText('답장')).toBeInTheDocument();
    await screen.findByRole('button', { name: '새 쪽지 없음' });

    await user.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('알림을 받으면 목록을 다시 불러온다', async () => {
    notesApi.fetchNewNotes.mockResolvedValue([]);
    render(<MemoryRouter><NoteAlarm openInNewTab={false} /></MemoryRouter>);
    await screen.findByRole('button', { name: '새 쪽지 없음' });
    notesApi.fetchNewNotes.mockResolvedValue([NOTE, { ...NOTE, noteId: 'N2' }]);
    useNoteAlarm.getState().notifyArrived();
    await useNoteAlarm.getState().refresh();
    expect(await screen.findByRole('button', { name: '새 쪽지 2개' })).toBeInTheDocument();
  });
});
