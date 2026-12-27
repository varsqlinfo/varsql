import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GlossaryPage, { uploadErrorMessage } from '@/pages/manager/pages/GlossaryPage';

const api = vi.hoisted(() => ({ fetchGlossary: vi.fn(), uploadGlossary: vi.fn(), downloadGlossaryTemplate: vi.fn() }));
const grid = vi.hoisted(() => ({ reloads: 0 }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock('sonner', () => ({ toast }));
// 그리드와 폼은 그리지 않는다(올리기 흐름만 본다)
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    ListGrid: forwardRef(({ label }: { label: string }, ref) => {
      useImperativeHandle(ref, () => ({
        reload: () => {
          grid.reloads += 1;
        },
      }));
      return <div role="region" aria-label={label} />;
    }),
  };
});
vi.mock('@/common/components/form/DaraFormView', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    DaraFormView: forwardRef((_props: object, ref) => {
      useImperativeHandle(ref, () => ({ reset: () => {}, setValues: () => {}, validate: () => null, focus: () => {} }));
      return <form />;
    }),
  };
});

const excel = (name = 'words.xlsx', size = 100) => {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
};
const choose = (file: File) => fireEvent.change(screen.getByLabelText('올릴 엑셀 파일'), { target: { files: [file] } });

describe('매니저 용어집 : 엑셀 템플릿 / 업로드', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    Object.values(toast).forEach((mock) => mock.mockReset());
    grid.reloads = 0;
    api.downloadGlossaryTemplate.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('엑셀 템플릿 버튼은 템플릿을 받는다', async () => {
    render(<GlossaryPage />);
    fireEvent.click(screen.getByRole('button', { name: '엑셀 템플릿' }));
    await waitFor(() => expect(api.downloadGlossaryTemplate).toHaveBeenCalledTimes(1));
  });

  it('엑셀을 올리면 추가 / 수정 건수를 알리고 목록을 다시 읽는다', async () => {
    api.uploadGlossary.mockResolvedValue({ inserted: 3, updated: 2, errors: [], errorsTruncated: false, tooManyRows: false });
    render(<GlossaryPage />);
    const file = excel();
    choose(file);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('용어를 올렸습니다. 추가 3건, 수정 2건'));
    expect(api.uploadGlossary).toHaveBeenCalledWith(file);
    expect(grid.reloads).toBe(1);
  });

  it('잘못된 행이 있으면 저장되지 않았다고 알리고 행 번호와 이유를 보여 준다', async () => {
    api.uploadGlossary.mockResolvedValue({
      inserted: 0,
      updated: 0,
      errors: [
        { row: 3, field: 'word', code: 'REQUIRED', value: 0 },
        { row: 4, field: 'word', code: 'DUPLICATE', value: 2 },
        { row: 5, field: 'wordDesc', code: 'TOO_LONG', value: 2000 },
      ],
      errorsTruncated: true,
      tooManyRows: false,
    });
    render(<GlossaryPage />);
    choose(excel());
    const dialog = await screen.findByRole('dialog', { name: '엑셀 업로드 오류' });
    expect(dialog.textContent).toContain('아무것도 저장하지 않았습니다');
    expect(dialog.textContent).toContain('3행 : 용어 을(를) 적어야 합니다.');
    expect(dialog.textContent).toContain('4행 : 2행과 같은 용어입니다.');
    expect(dialog.textContent).toContain('5행 : 설명 이(가) 2000자를 넘습니다.');
    expect(dialog.textContent).toContain('앞의 3건만');
    expect(grid.reloads).toBe(0);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('엑셀이 아니거나 너무 큰 파일, 빈 파일은 올리지 않거나 알린다', async () => {
    render(<GlossaryPage />);
    choose(excel('words.csv'));
    expect(toast.error).toHaveBeenCalledWith('엑셀 파일(.xlsx, .xls)만 올릴 수 있습니다.');
    choose(excel('big.xlsx', 5 * 1024 * 1024 + 1));
    expect(toast.error).toHaveBeenCalledWith('파일은 5MB 까지 올릴 수 있습니다.');
    expect(api.uploadGlossary).not.toHaveBeenCalled();

    api.uploadGlossary.mockResolvedValue({ inserted: 0, updated: 0, errors: [], errorsTruncated: false, tooManyRows: false });
    choose(excel('empty.xls'));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('올릴 용어가 없습니다. 2행부터 적었는지 확인하세요.'));
    expect(grid.reloads).toBe(0);
  });

  it('행 수가 너무 많으면 알린다. 모르는 오류 코드도 행 번호를 보여 준다', async () => {
    api.uploadGlossary.mockResolvedValue({ inserted: 0, updated: 0, errors: [], errorsTruncated: false, tooManyRows: true });
    render(<GlossaryPage />);
    choose(excel());
    expect((await screen.findByRole('dialog', { name: '엑셀 업로드 오류' })).textContent).toContain('한 번에 5000행까지');
    expect(uploadErrorMessage({ row: 7, field: 'wordEn', code: 'OTHER', value: 0 })).toBe('7행 : 영문 값을 확인하세요.');
  });
});
