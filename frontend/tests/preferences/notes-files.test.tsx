import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '@/common/components/ConfirmDialog';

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
  fetchSqlFiles: vi.fn(),
  fetchSqlFile: vi.fn(),
  deleteSqlFiles: vi.fn(),
  fileDownloadUrl: (fileId: string) => `/varsql/api/files/${fileId}/download`,
}));
vi.mock('@/pages/user/preferences/apis', () => api);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Monaco 대신 내용만 보여 준다
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ label, value }: { label: string; value: string }) => <pre aria-label={label}>{value}</pre>,
}));

const download = vi.hoisted(() => ({ downloadUrl: vi.fn() }));
vi.mock('@/http/download', () => download);
const grids = vi.hoisted(() => ({ props: {} as Record<string, { pageSize?: number; rowHeight?: number; searchPlaceholder?: string }> }));
// 그리드 대신 : toolbar 의 조건(select) · 버튼, 체크 상자, rowClickFields 열과 버튼 열을 누를 수 있게 그린다
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useEffect, useImperativeHandle, useRef, useState } = await import('react');
  type Row = Record<string, unknown>;
  type Props = {
    label: string;
    fields: { name: string; renderer?: { type?: string } }[];
    load: (query: unknown) => Promise<{ list: Row[] }>;
    deps?: unknown[];
    dropdowns?: { name: string; label?: string; options: { label: string; value: string }[]; value?: string; onChange: (value: string) => void }[];
    buttons?: { name: string; label: string; onClick: () => void }[];
    searchPlaceholder?: string;
    pageSize?: number;
    rowHeight?: number;
    rowIdField: string;
    rowClickFields?: string[];
    onRowClick?: (item: Row) => void;
    onCellButton?: (name: string, item: Row) => void;
  };
  return {
    ListGrid: forwardRef(({ label, fields, load, deps = [], dropdowns = [], buttons = [], searchPlaceholder, pageSize, rowHeight, rowIdField, rowClickFields = [], onRowClick, onCellButton }: Props, ref) => {
      grids.props[label] = { pageSize, rowHeight, searchPlaceholder };
      const [rows, setRows] = useState<Row[]>([]);
      const [checked, setChecked] = useState<string[]>([]);
      const loadRef = useRef(load);
      loadRef.current = load;
      const read = () => void loadRef.current({ page: 1, pageSize, searchValue: '' }).then((result) => setRows(result.list));
      useEffect(read, [JSON.stringify(deps)]);
      useImperativeHandle(ref, () => ({
        reload: read,
        search: read,
        checkedItems: () => rows.filter((row) => checked.includes(String(row[rowIdField]))),
        clearChecked: () => setChecked([]),
      }));
      return (
        <table aria-label={label}>
          <caption>
            {dropdowns.map((dropdown) => (
              <select key={dropdown.name} aria-label={dropdown.label} value={dropdown.value} onChange={(e) => dropdown.onChange(e.target.value)}>
                {dropdown.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            ))}
            {buttons.map((button) => <button key={button.name} type="button" onClick={button.onClick}>{button.label}</button>)}
          </caption>
          <tbody>
            {rows.map((row) => {
              const id = String(row[rowIdField]);
              return (
                <tr key={id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${String(row[rowClickFields[0]])} 선택`}
                      checked={checked.includes(id)}
                      onChange={() => setChecked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
                    />
                  </td>
                  {fields.map((field) => (
                    <td key={field.name}>
                      {rowClickFields.includes(field.name)
                        ? <button type="button" onClick={() => onRowClick?.(row)}>{String(row[field.name])}</button>
                        : field.renderer?.type === 'button'
                          ? <button type="button" aria-label={`${String(row[rowClickFields[0]])} ${String(row[field.name])}`} onClick={() => onCellButton?.(field.name, row)}>{String(row[field.name])}</button>
                          : String(row[field.name] ?? '')}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      );
    }),
  };
});

const { default: FilesPage } = await import('@/pages/user/preferences/pages/FilesPage');
const { default: NotesPage, parseSystemNote } = await import('@/pages/user/preferences/pages/NotesPage');
const { default: SqlFilesPage } = await import('@/pages/user/preferences/pages/SqlFilesPage');

const QUERY = { page: 1, pageSize: 15, searchValue: '' };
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
    await waitFor(() => expect(api.replyNote).toHaveBeenCalledWith(expect.objectContaining(NOTE), '답장 내용'));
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
    // 쪽지함은 그리드 toolbar 의 선택 상자다. 15건, 행 높이 32, 제목 검색
    expect(grids.props['받은 쪽지 목록']).toEqual({ pageSize: 15, rowHeight: 32, searchPlaceholder: '제목 검색' });
    await userEvent.selectOptions(screen.getByLabelText('쪽지함'), '보낸 쪽지');
    await waitFor(() => expect(api.fetchNotes).toHaveBeenLastCalledWith('send', QUERY));
    await screen.findByRole('table', { name: '보낸 쪽지 목록' });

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
    expect(api.fetchUserFiles).toHaveBeenCalledWith('export', 'ALL', QUERY);
    expect(screen.getByRole('table', { name: '내보낸 파일 목록' })).toHaveTextContent('2.0 KB');
    await userEvent.selectOptions(await screen.findByLabelText('데이터베이스'), 'testdb');
    await waitFor(() => expect(api.fetchUserFiles).toHaveBeenLastCalledWith('export', '00001', QUERY));
    // 내려받기는 그리드의 버튼 열
    await userEvent.click(await screen.findByRole('button', { name: 'export.zip 내려받기' }));
    expect(download.downloadUrl).toHaveBeenCalledWith('/varsql/api/files/F1/download');
  });

  it('선택한 파일을 확인 후 삭제하고 목록을 다시 읽는다', async () => {
    api.deleteUserFiles.mockResolvedValue(undefined);
    render(
      <>
        <FilesPage fileType="export" />
        <ConfirmHost />
      </>,
    );
    await userEvent.click(await screen.findByRole('checkbox', { name: 'data.sql 선택' }));
    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(api.deleteUserFiles).toHaveBeenCalledWith(['F2']));
    await waitFor(() => expect(api.fetchUserFiles).toHaveBeenCalledTimes(2));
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

describe('SQL 파일', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && fn.mockReset());
    api.fetchDatabases.mockResolvedValue([{ vconnid: '00001', type: 'H2', name: 'testdb' }]);
    api.fetchSqlFiles.mockResolvedValue({ list: [{ sqlId: 'S1', vconnid: '00001', vname: 'testdb', sqlTitle: '조회.sql', regDt: '2026-12-20 09:00:00' }], pagination: PAGE });
    api.fetchSqlFile.mockResolvedValue({ sqlId: 'S1', sqlTitle: '조회.sql', sqlCont: 'select 1;' });
    api.deleteSqlFiles.mockResolvedValue(undefined);
  });

  it('그리드로 조회하고, 이름을 누르면 내용을 보여 주고, 선택해서 삭제한다', async () => {
    render(
      <>
        <SqlFilesPage />
        <ConfirmHost />
      </>,
    );
    await userEvent.click(await screen.findByRole('button', { name: '조회.sql' }));
    expect(api.fetchSqlFiles).toHaveBeenCalledWith('ALL', QUERY);
    expect(grids.props['SQL 파일 목록']).toEqual({ pageSize: 15, rowHeight: 32, searchPlaceholder: '검색어' });
    expect(await screen.findByLabelText('조회.sql 내용')).toHaveTextContent('select 1;');

    await userEvent.selectOptions(await screen.findByLabelText('데이터베이스'), 'testdb');
    await waitFor(() => expect(api.fetchSqlFiles).toHaveBeenLastCalledWith('00001', QUERY));

    await userEvent.click(await screen.findByRole('checkbox', { name: '조회.sql 선택' }));
    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(api.deleteSqlFiles).toHaveBeenCalledWith(['S1']));
    // 지운 파일을 보고 있었으면 내용도 닫는다
    await waitFor(() => expect(screen.queryByLabelText('조회.sql 내용')).not.toBeInTheDocument());
  });
});
