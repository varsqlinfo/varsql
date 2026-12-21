import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { render, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ListGrid } from '@/common/components/grid/ListGrid';

const FIELDS: FormFieldDef[] = [
  { name: 'word', label: '단어', required: true, rule: { maxLength: 5 } },
  { name: 'desc', label: '설명', renderType: 'textarea' },
  { name: 'useYn', label: '사용', renderType: 'checkbox', listItem: { list: [{ label: '사용', value: 'Y' }] } },
];

describe('daracl form 래퍼', () => {
  it('필수 값이 없으면 validate 는 null, 값을 넣으면 값을 돌려준다', () => {
    const ref = createRef<DaraFormHandle>();
    const { container } = render(<DaraFormView ref={ref} fields={FIELDS} aria-label="입력" />);
    expect(container.querySelector('[name="df_word"]')).not.toBeNull();
    expect(ref.current!.validate()).toBeNull();

    ref.current!.setValues({ word: '사용자', desc: '설명', useYn: 'Y' });
    expect(ref.current!.validate()).toMatchObject({ word: '사용자', desc: '설명', useYn: 'Y' });
  });

  it('focus 는 df_ 이름의 입력으로 간다', () => {
    const ref = createRef<DaraFormHandle>();
    const { container } = render(<DaraFormView ref={ref} fields={FIELDS} />);
    ref.current!.focus('word');
    expect(document.activeElement).toBe(container.querySelector('[name="df_word"]'));
  });

  it('처음 값과 길이 규칙', () => {
    const ref = createRef<DaraFormHandle>();
    render(<DaraFormView ref={ref} fields={FIELDS} initialValues={{ word: '123456' }} />);
    expect(ref.current!.values()).toMatchObject({ word: '123456' });
    expect(ref.current!.validate()).toBeNull();
  });

  it('필드가 바뀌어도 입력한 값은 남는다', () => {
    const ref = createRef<DaraFormHandle>();
    const { rerender } = render(<DaraFormView ref={ref} fields={FIELDS} initialValues={{ word: 'abc' }} />);
    rerender(<DaraFormView ref={ref} fields={[...FIELDS, { name: 'extra', label: '추가' }]} initialValues={{ word: 'abc' }} />);
    expect(ref.current!.values()).toMatchObject({ word: 'abc' });
  });
});

describe('daracl grid 래퍼', () => {
  // happy-dom 에는 canvas 가 없다(grid 는 글자 폭을 canvas 로 잰다)
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ font: '', measureText: (text: string) => ({ width: text.length * 7 }) }) as never);
  });

  it('toolbar 검색 / 버튼을 두고 서버 조회(page / pageSize / searchValue)를 부른다', async () => {
    const load = vi.fn(async (_query: unknown) => ({ list: [{ id: '1', name: '하나' }], pagination: null }));
    const { container } = render(
      <ListGrid
        label="목록"
        fields={[{ name: 'name', label: '이름', width: 100 }]}
        load={load}
        searchPlaceholder="이름"
        buttons={[{ name: 'add', label: '새로 만들기', icon: 'add', onClick: () => undefined }]}
        rowIdField="id"
      />,
    );
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(load.mock.calls[0][0]).toMatchObject({ page: 1, pageSize: 10, searchValue: '' });
    expect(container.querySelector('[role="region"][aria-label="목록"]')).not.toBeNull();
    expect(container.textContent).toContain('새로 만들기');
  });
});

describe('KeyValueTable(APP 정보)', () => {
  it('객체 값은 칸 안에 하위 표로, 그 밖은 글자로', async () => {
    const { KeyValueTable } = await import('@/common/components/KeyValueTable');
    const { render, screen, within } = await import('@testing-library/react');
    render(<KeyValueTable label="APP 정보" data={{ version: '1.3.35', db: { type: 'h2', url: 'jdbc:h2:file' }, mail: { host: 'smtp', port: 25, extra: {} }, list: ['a'] }} />);
    const table = screen.getByRole('table', { name: 'APP 정보' });
    const nested = within(table).getAllByRole('table');
    expect(nested).toHaveLength(2);
    expect(within(nested[0]).getByRole('rowheader', { name: 'url' })).toBeTruthy();
    expect(within(nested[0]).getByText('jdbc:h2:file')).toBeTruthy();
    expect(within(nested[1]).getByText('(비어 있음)')).toBeTruthy();
    expect(within(table).getByText('1.3.35')).toBeTruthy();
  });
});
