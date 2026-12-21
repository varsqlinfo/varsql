import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '@/common/components/ConfirmDialog';
import FilesPage from '@/pages/user/preferences/pages/FilesPage';
import NotesPage, { parseSystemNote } from '@/pages/user/preferences/pages/NotesPage';

const api = vi.hoisted(() => ({
  fetchNotes: vi.fn(),
  deleteNotes: vi.fn(),
  markNoteViewed: vi.fn(),
  fetchNoteReplies: vi.fn(),
  replyNote: vi.fn(),
  fetchBatchHistory: vi.fn(),
  fetchDatabases: vi.fn(),
  fetchUserFiles: vi.fn(),
  fetchUserFileDetail: vi.fn(),
  fetchZipEntry: vi.fn(),
  deleteUserFiles: vi.fn(),
  fileDownloadUrl: (fileId: string) => `/varsql/api/files/${fileId}/download`,
}));
vi.mock('@/pages/user/preferences/apis', () => api);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Monaco 대신 내용만 보여 준다
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ label, value }: { label: string; value: string }) => <pre aria-label={label}>{value}</pre>,
}));

const PAGE = { page: 1, pageSize: 10, totalCount: 2, totalPages: 1 };
const NOTE = { noteId: 'N1', noteTitle: '안녕하세요', noteType: 'NOTE', noteCont: '쪽지 내용', parentNoteId: null, regUserInfo: '보낸이(sender)', regDt: '2026-12-20 09:00:00', viewDt: null, recvUsers: null };
const BATCH = { ...NOTE, noteId: 'N2', noteTitle: '백업 완료', noteType: 'BACKUP', noteCont: '{"histSeq":7,"status":"SUCCESS"}', viewDt: '2026-12-20 09:10:00' };

describe('쪽지', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && fn.mockReset());
    api.fetchNotes.mockResolvedValue({ list: [NOTE, BATCH], pagination: PAGE });
    api.markNoteViewed.mockResolvedValue(undefined);
    api.fetchNoteReplies.mockResolvedValue([{ noteId: 'R1', noteCont: '이전 답장', regDt: '2026-12-20 09:05:00' }]);
    api.replyNote.mockResolvedValue(undefined);
    api.deleteNotes.mockResolvedValue(undefined);
    api.fetchBatchHistory.mockResolvedValue({ histSeq: 7, resultCount: 3 });
  });

  it('시스템 쪽지 내용(JSON) 해석', () => {
    expect(parseSystemNote('{"a":1}')).toEqual({ a: 1 });
    expect(parseSystemNote('not json')).toBeNull();
    expect(parseSystemNote('[1]')).toBeNull();
  });

  it('받은 쪽지를 열면 읽음 표시하고 답장할 수 있다', async () => {
    render(<NotesPage />);
    await userEvent.click(await screen.findByRole('button', { name: '안녕하세요' }));
    expect(api.markNoteViewed).toHaveBeenCalledWith('N1');
    expect(await screen.findByText('쪽지 내용')).toBeInTheDocument();
    expect((await screen.findAllByText('이전 답장')).length).toBeGreaterThan(0);

    await userEvent.type(screen.getByLabelText('답장'), '답장 내용');
    await userEvent.click(screen.getByRole('button', { name: '답장 보내기' }));
    await waitFor(() => expect(api.replyNote).toHaveBeenCalledWith(NOTE, '답장 내용'));
  });

  it('배치 알림 쪽지는 실행 정보와 결과를 보여 준다', async () => {
    render(<NotesPage />);
    await userEvent.click(await screen.findByRole('button', { name: '백업 완료' }));
    // 이미 읽은 쪽지
    expect(api.markNoteViewed).not.toHaveBeenCalled();
    expect(screen.getByRole('table', { name: '실행 정보' })).toHaveTextContent('SUCCESS');
    expect(screen.queryByLabelText('답장')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '실행 결과 보기' }));
    expect(await screen.findByRole('table', { name: '실행 결과' })).toHaveTextContent('resultCount');
    expect(api.fetchBatchHistory).toHaveBeenCalledWith(7);
  });

  it('보낸 쪽지로 바꾸고, 선택한 쪽지를 확인 후 삭제한다', async () => {
    render(
      <>
        <NotesPage />
        <ConfirmHost />
      </>,
    );
    await screen.findByRole('button', { name: '안녕하세요' });
    await userEvent.click(screen.getByRole('radio', { name: '보낸 쪽지' }));
    await waitFor(() => expect(api.fetchNotes).toHaveBeenLastCalledWith('send', { page: 1, pageSize: 10, searchValue: '' }));

    await userEvent.click(await screen.findByRole('checkbox', { name: '안녕하세요 선택' }));
    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(api.deleteNotes).toHaveBeenCalledWith('send', ['N1']));
  });
});

describe('가져오기 / 내보내기 파일', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && fn.mockReset());
    api.fetchDatabases.mockResolvedValue([{ vconnid: '00001', type: 'H2', name: 'testdb' }]);
    api.fetchUserFiles.mockResolvedValue({
      list: [
        { fileId: 'F1', fileName: 'export.zip', ext: 'zip', regDt: '2026-12-20 09:00:00', fileSize: 2048 },
        { fileId: 'F2', fileName: 'data.sql', ext: 'sql', regDt: '2026-12-20 09:00:00', fileSize: 10 },
      ],
      pagination: PAGE,
    });
  });

  it('DB 를 바꾸면 그 DB 파일로 다시 조회한다', async () => {
    render(<FilesPage fileType="export" />);
    await screen.findByText('export.zip');
    expect(api.fetchUserFiles).toHaveBeenCalledWith('export', 'ALL', { page: 1, pageSize: 10, searchValue: '' });
    await userEvent.selectOptions(screen.getByLabelText('데이터베이스'), 'testdb');
    await waitFor(() => expect(api.fetchUserFiles).toHaveBeenLastCalledWith('export', '00001', { page: 1, pageSize: 10, searchValue: '' }));
    expect(screen.getByRole('link', { name: 'export.zip 내려받기' })).toHaveAttribute('href', '/varsql/api/files/F1/download');
  });

  it('zip 은 항목을 보여 주고, 항목 내용을 연다', async () => {
    api.fetchUserFileDetail.mockResolvedValue({ kind: 'zip', entries: [{ fileName: 'table1.sql', fileSize: 100, compressFileSize: 50, updDt: '2026-12-20 09:00:00' }] });
    api.fetchZipEntry.mockResolvedValue('insert into table1 values (1);');
    render(<FilesPage fileType="export" />);
    await userEvent.click(await screen.findByRole('button', { name: 'export.zip' }));
    await userEvent.click(await screen.findByRole('button', { name: 'table1.sql 보기' }));
    expect(api.fetchZipEntry).toHaveBeenCalledWith('F1', 'table1.sql');
    expect(await screen.findByLabelText('table1.sql 내용')).toHaveTextContent('insert into table1');
  });

  it('일반 파일은 내용을 바로 보여 준다', async () => {
    api.fetchUserFileDetail.mockResolvedValue({ kind: 'text', content: 'select 1;', lineCount: 1 });
    render(<FilesPage fileType="import" />);
    await userEvent.click(await screen.findByRole('button', { name: 'data.sql' }));
    expect(await screen.findByLabelText('data.sql 내용')).toHaveTextContent('select 1;');
  });
});
