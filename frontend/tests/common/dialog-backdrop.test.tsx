import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog, DialogBackdropLock } from '@/common/components/ui/dialog';

/** 대화상자 바깥(어두운 배경) */
function backdrop(): HTMLElement {
  return screen.getByRole('dialog').parentElement as HTMLElement;
}

describe('Dialog 바깥 클릭', () => {
  it('기본은 바깥을 누르면 닫는다', () => {
    const onClose = vi.fn();
    render(<Dialog open title="제목" onClose={onClose}>내용</Dialog>);
    fireEvent.mouseDown(backdrop());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('DialogBackdropLock 안에서는 바깥을 눌러도 닫지 않고, Esc 와 닫기 버튼으로는 닫는다', () => {
    const onClose = vi.fn();
    render(<DialogBackdropLock><Dialog open title="제목" onClose={onClose}>내용</Dialog></DialogBackdropLock>);
    fireEvent.mouseDown(backdrop());
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('레이아웃 패널 안에서 열어도 body 에 그린다(스플리터 등에 가려지지 않게)', () => {
    render(<div data-testid="panel" style={{ position: 'absolute', zIndex: 3 }}><Dialog open title="제목" onClose={() => undefined}>내용</Dialog></div>);
    expect(screen.getByTestId('panel').contains(screen.getByRole('dialog'))).toBe(false);
    expect(backdrop().parentElement).toBe(document.body);
  });

  it('머리줄을 잡고 끌면 옮겨지고, 닫기 버튼을 잡으면 옮겨지지 않는다', () => {
    render(<Dialog open title="제목" onClose={() => undefined}>내용</Dialog>);
    const dialog = screen.getByRole('dialog');
    const header = dialog.querySelector('[data-dialog-header]') as HTMLElement;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 300, top: 200, width: 400, height: 300, right: 700, bottom: 500, x: 300, y: 200, toJSON: () => ({}) });

    fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 350, clientY: 210 });
    fireEvent.pointerMove(header, { pointerId: 1, clientX: 390, clientY: 260 });
    expect(dialog.style.transform).toBe('translate(40px, 50px)');
    // 화면 위로는 나가지 않는다(머리줄을 다시 잡을 수 있게)
    fireEvent.pointerMove(header, { pointerId: 1, clientX: 350, clientY: -5000 });
    expect(dialog.style.transform).toBe('translate(0px, -200px)');
    fireEvent.pointerUp(header, { pointerId: 1 });
    // 놓은 뒤에는 따라오지 않는다
    fireEvent.pointerMove(header, { pointerId: 1, clientX: 900, clientY: 900 });
    expect(dialog.style.transform).toBe('translate(0px, -200px)');

    fireEvent.pointerDown(screen.getByRole('button', { name: '닫기' }), { button: 0, pointerId: 2, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(header, { pointerId: 2, clientX: 100, clientY: 100 });
    expect(dialog.style.transform).toBe('translate(0px, -200px)');
  });
});
