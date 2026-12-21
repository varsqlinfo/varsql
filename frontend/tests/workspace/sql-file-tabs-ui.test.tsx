import type * as fileApi from '@/pages/database/workspace/sqlFileApis';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { choiceDialog, ConfirmHost } from '@/common/components/ConfirmDialog';
import { SqlFileTabs } from '@/pages/database/workspace/components/SqlFileTabs';
import { createSqlTabStore, SqlTabContext } from '@/pages/database/workspace/sqlTabs';

function storeWithTabs() {
  const deps = {
    fetchSqlFileTabs: vi.fn().mockResolvedValue(['A', 'B', 'C'].map((id) => ({ sqlId: id, prevSqlId: null, viewYn: id === 'A', sqlTitle: `${id}.sql`, sqlCont: '', sqlParam: null, editorCursor: null }))),
    viewSqlTab: vi.fn().mockResolvedValue(undefined),
  };
  return createSqlTabStore('CONN', deps as unknown as typeof fileApi);
}

describe('SQL 파일 탭 막대', () => {
  it('키보드로 탭을 옮기고 순서를 바꾸며, 바뀐 파일을 알린다', async () => {
    const user = userEvent.setup();
    const store = storeWithTabs();
    await store.getState().load();
    store.getState().setContent('B', 'changed');
    const onMove = vi.fn();
    const onClose = vi.fn();
    render(
      <SqlTabContext value={store}>
        <SqlFileTabs onClose={onClose} onCloseOthers={vi.fn()} onCloseAll={vi.fn()} onRename={vi.fn()} onMove={onMove} />
      </SqlTabContext>,
    );
    expect(screen.getByRole('tab', { name: 'A.sql' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'B.sql (저장 안 됨)' })).toBeInTheDocument();

    screen.getByRole('tab', { name: 'A.sql' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(store.getState().activeId).toBe('B');
    await user.keyboard('{Control>}{Shift>}{ArrowLeft}{/Shift}{/Control}');
    expect(onMove).toHaveBeenCalledWith('B', 0);
    await user.keyboard('{Delete}');
    expect(onClose).toHaveBeenCalledWith('B');

    await user.click(screen.getByRole('button', { name: '탭 메뉴' }));
    expect(screen.getByRole('menuitem', { name: '이름 바꾸기' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('선택 대화상자', () => {
  it('저장 후 닫기 / 저장하지 않고 닫기 / 취소', async () => {
    const user = userEvent.setup();
    render(<ConfirmHost />);
    let result = choiceDialog({ message: '저장할까요?', confirmLabel: '저장 후 닫기', secondaryLabel: '저장하지 않고 닫기' });
    await user.click(await screen.findByRole('button', { name: '저장하지 않고 닫기' }));
    await expect(result).resolves.toBe('secondary');

    result = choiceDialog({ message: '저장할까요?', secondaryLabel: '저장하지 않고 닫기' });
    expect(await screen.findByRole('button', { name: '취소' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await expect(result).resolves.toBe('cancel');
  });
});
