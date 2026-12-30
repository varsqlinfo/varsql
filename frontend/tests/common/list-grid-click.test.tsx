import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

type Options = {
  fields: { name: string; cellClassName?: (info: { item?: Record<string, unknown> }) => string }[];
  body: { cellClick: (info: { item?: Record<string, unknown>; field?: { name?: string } }) => void };
};
const captured = vi.hoisted(() => ({ options: null as unknown }));

// grid 대신 넘겨받은 옵션만 잡아 둔다
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ options }: { options: unknown }) => {
    captured.options = options;
    return null;
  },
}));
vi.mock('@daracl/grid/dist/daracl.grid.css', () => ({}));

const { ListGrid } = await import('@/common/components/grid/ListGrid');

const FIELDS = [{ name: 'title', label: '제목' }, { name: 'writer', label: '작성자' }, { name: 'btn', label: '작업', renderer: { type: 'button' } }];

describe('목록 grid 의 제목 / 이름만 누르기(rowClickFields)', () => {
  it('지정한 열의 값이 있는 칸만 onRowClick 을 부르고 링크 모양을 붙인다', () => {
    const onRowClick = vi.fn();
    render(<ListGrid label="목록" fields={FIELDS} items={[]} rowClickFields={['title']} onRowClick={onRowClick} />);
    const options = captured.options as Options;
    const item = { title: '글 제목', writer: '관리자' };

    options.body.cellClick({ item, field: { name: 'writer' } });
    options.body.cellClick({ item, field: { name: 'btn' } });
    expect(onRowClick).not.toHaveBeenCalled();
    options.body.cellClick({ item, field: { name: 'title' } });
    expect(onRowClick).toHaveBeenCalledWith(item);
    // 빈 제목은 누를 수 없다
    options.body.cellClick({ item: { title: ' ' }, field: { name: 'title' } });
    expect(onRowClick).toHaveBeenCalledTimes(1);

    const title = options.fields.find((field) => field.name === 'title')!;
    expect(title.cellClassName?.({ item })).toBe('varsql-link-cell');
    expect(title.cellClassName?.({ item: { title: null } })).toBe('');
    expect(options.fields.find((field) => field.name === 'writer')!.cellClassName).toBeUndefined();
  });

  it('지정하지 않으면 버튼 열 말고 행 어디를 눌러도 onRowClick 을 부른다', () => {
    const onRowClick = vi.fn();
    render(<ListGrid label="목록" fields={FIELDS} items={[]} onRowClick={onRowClick} />);
    const options = captured.options as Options;
    options.body.cellClick({ item: { title: 'a' }, field: { name: 'writer' } });
    options.body.cellClick({ item: { title: 'a' }, field: { name: 'btn' } });
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });
});
