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

const TAB_FIELDS: FormFieldDef[] = [
  {
    name: 'tabs',
    label: '구분',
    renderType: 'tab',
    style: { labelHide: true },
    children: [
      { label: '기본', children: [{ name: 'word', label: '단어', required: true }, { name: 'desc', label: '설명' }] },
      { label: '옵션', children: [{ name: 'size', label: '크기', required: true }] },
    ],
  } as unknown as FormFieldDef,
];

describe('daracl form 래퍼 - 탭', () => {
  const activeTab = (container: HTMLElement) => container.querySelector('.df-tab-item.active')?.textContent;

  it('탭마다 자기 값만 받아, 한 탭의 값이 다른 탭의 입력을 덮어쓰지 않는다', () => {
    const ref = createRef<DaraFormHandle>();
    const onChange = vi.fn();
    const { container } = render(<DaraFormView ref={ref} fields={TAB_FIELDS} initialValues={{ word: '', desc: '', size: '1', etc: 'x' }} onChange={onChange} />);
    expect(container.querySelectorAll('.df-tab-item')).toHaveLength(2);
    expect(ref.current!.values()).toMatchObject({ word: '', size: '1', etc: 'x' });

    // 탭 안의 입력이 바뀌면 onChange 가 전체 값을 알린다
    const word = container.querySelector<HTMLInputElement>('[name="df_word"]')!;
    word.value = 'abc';
    word.dispatchEvent(new Event('input', { bubbles: true }));
    word.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onChange).toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)![0]).toMatchObject({ word: 'abc', size: '1' });
    expect(ref.current!.validate()).toMatchObject({ word: 'abc', desc: '', size: '1' });

    // 일부만 넣으면(clear=false) 나머지는 그대로
    ref.current!.setValues({ desc: '설명' }, false);
    expect(ref.current!.values()).toMatchObject({ word: 'abc', desc: '설명', size: '1' });
    ref.current!.setValues({ word: 'new', size: '2' });
    expect(ref.current!.values()).toMatchObject({ word: 'new', desc: '', size: '2' });
  });

  it('닫힌 탭에 오류가 있으면 그 탭을 열고, focus / activateTab 도 탭을 연다', () => {
    const ref = createRef<DaraFormHandle>();
    const { container } = render(<DaraFormView ref={ref} fields={TAB_FIELDS} initialValues={{ word: 'abc' }} />);
    expect(activeTab(container)).toBe('기본');
    expect(ref.current!.validate()).toBeNull();
    expect(activeTab(container)).toBe('옵션');

    ref.current!.focus('word');
    expect(activeTab(container)).toBe('기본');
    expect(document.activeElement).toBe(container.querySelector('[name="df_word"]'));
    ref.current!.activateTab(1);
    expect(activeTab(container)).toBe('옵션');
  });

  it('필드가 바뀌어 폼을 다시 만들어도 탭 안의 값은 남는다', () => {
    const ref = createRef<DaraFormHandle>();
    const { rerender } = render(<DaraFormView ref={ref} fields={TAB_FIELDS} initialValues={{ word: 'abc', size: '3' }} />);
    const next = [{ ...TAB_FIELDS[0], children: [TAB_FIELDS[0].children![0], { label: '옵션', children: [{ name: 'size', label: '크기' }, { name: 'extra', label: '추가' }] }] }] as FormFieldDef[];
    rerender(<DaraFormView ref={ref} fields={next} initialValues={{}} />);
    expect(ref.current!.values()).toMatchObject({ word: 'abc', size: '3' });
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
