import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MenuButton } from '@/common/components/ui/menu';

describe('MenuButton', () => {
  it('기본은 버튼 옆에 아래 화살표를 그린다', () => {
    render(<MenuButton label="내려받기" items={[{ label: 'CSV', onSelect: () => undefined }]} />);
    expect(screen.getByRole('button', { name: '내려받기' }).querySelector('svg')).not.toBeNull();
  });

  it('caret={false} 면(SQL 작업 화면 1단계 메뉴) 화살표를 그리지 않는다', () => {
    render(<MenuButton caret={false} label="파일" items={[{ label: '저장', onSelect: () => undefined }]} />);
    expect(screen.getByRole('button', { name: '파일' }).querySelector('svg')).toBeNull();
  });
});
