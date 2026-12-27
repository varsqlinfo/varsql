import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
interface PickInfo { item?: Row; rowIndex?: number; moveRow?: number }
interface ListOptions { body: { cellClick: (info: PickInfo) => void; keyNavHandler: (info: PickInfo) => void } }

// 그리드는 실제로 띄우지 않고 넘긴 옵션만 잡아 둔다(happy-dom 에 canvas 가 없다)
const captured: { options?: ListOptions } = {};
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ options, items }: { options: ListOptions; items: Row[] }) => {
    captured.options = options;
    return <div data-testid="list-grid">{items.length}</div>;
  },
}));

// 레이아웃도 실제로 띄우지 않고, 넘긴 배치와 등록한 패널을 그대로 그린다
interface LayoutProps { initialLayout: { root: { type: string; children: { children: { component: string }[] }[] } }; components: Record<string, (props: { panel: { height: number; width: number } }) => unknown> }
vi.mock('@daracl/layout/react', () => ({
  DaraclLayout: ({ initialLayout, components }: LayoutProps) => (
    <div data-testid="layout" data-root={initialLayout.root.type} data-order={initialLayout.root.children.map((stack) => stack.children[0]?.component).join(',')}>
      {Object.entries(components).map(([name, Panel]) => <div key={name}>{Panel({ panel: { height: 200, width: 300 } }) as never}</div>)}
    </div>
  ),
}));
vi.mock('@daracl/layout/style.css', () => ({}));

// Monaco 는 띄우지 않고 넘긴 글만 그린다
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value }: { value: string }) => <pre data-testid="code">{value}</pre>,
}));

const { RowDetailDialog } = await import('@/pages/database/workspace/tools/RowDetailDialog');

const COLUMNS = [{ no: 1, key: 'ID', label: 'ID' }, { no: 2, key: 'NAME', label: 'NAME' }];

describe('RowDetailDialog(상세 보기)', () => {
  it('누른 행부터 컬럼 / 값을 보여 주고 이전 / 다음으로 옮긴다', () => {
    const rows = [{ ID: 1, NAME: 'a' }, { ID: 2, NAME: null }];
    render(<RowDetailDialog columns={COLUMNS} rows={rows} index={0} onClose={vi.fn()} />);
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('a')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다음 행' }));
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByText('(null)')).toBeTruthy();
    expect((screen.getByRole('button', { name: '다음 행' }) as HTMLButtonElement).disabled).toBe(true);
    // 목록 열을 주지 않으면 목록 없이 상세만 보여 준다
    expect(screen.queryByTestId('row-detail-list')).toBeNull();
  });

  it('목록 그리드에서 행을 누르면 그 행의 상세를 보여 준다(기존 detailView)', () => {
    const rows = [{ ID: 1, NAME: 'alpha' }, { ID: 2, NAME: 'beta' }, { ID: 3, NAME: 'gamma' }];
    const fields = [{ name: 'ID', label: 'ID' }, { name: 'NAME', label: 'NAME' }];
    render(<RowDetailDialog columns={COLUMNS} fields={fields} rows={rows} index={0} onClose={vi.fn()} />);
    expect(screen.getByTestId('list-grid').textContent).toBe('3');
    expect(screen.getByTestId('row-detail-values').textContent).toContain('alpha');
    act(() => captured.options?.body.cellClick({ item: rows[2], rowIndex: 2 }));
    expect(screen.getByText('3 / 3')).toBeTruthy();
    expect(screen.getByTestId('row-detail-values').textContent).toContain('gamma');
    // 화살표 키로 옮긴 행(같은 값의 다른 객체여도 그 행을 보여 준다)
    act(() => captured.options?.body.keyNavHandler({ item: { ...rows[1] }, moveRow: 1 }));
    expect(screen.getByText('2 / 3')).toBeTruthy();
    expect(screen.getByTestId('row-detail-values').textContent).toContain('beta');
  });

  it('목록 위치(위 / 왼쪽 / 오른쪽)를 바꾸고 기억한다', () => {
    const rows = [{ ID: 1, NAME: 'a' }, { ID: 2, NAME: 'b' }];
    const fields = [{ name: 'ID', label: 'ID' }, { name: 'NAME', label: 'NAME' }];
    render(<RowDetailDialog columns={COLUMNS} fields={fields} rows={rows} index={1} onClose={vi.fn()} />);
    expect(screen.getByTestId('layout').getAttribute('data-root')).toBe('column');
    expect(screen.getByTestId('layout').getAttribute('data-order')).toBe('rowList,rowValues');
    fireEvent.click(screen.getByRole('button', { name: '목록을 왼쪽에' }));
    expect(screen.getByTestId('layout').getAttribute('data-root')).toBe('row');
    expect(screen.getByRole('button', { name: '목록을 왼쪽에' }).getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('varsql.rowDetail.layout')).toBe('left');
    // 오른쪽 : 상세가 앞, 목록이 뒤
    fireEvent.click(screen.getByRole('button', { name: '목록을 오른쪽에' }));
    expect(screen.getByTestId('layout').getAttribute('data-order')).toBe('rowValues,rowList');
  });

  it('긴 글(CLOB) 컬럼은 미리보기 버튼으로 JSON / HTML 을 팝업에서 본다', () => {
    const columns = [{ no: 1, key: 'ID', label: 'ID', dbType: 'INTEGER' }, { no: 2, key: 'DOC', label: 'DOC', dbType: 'CLOB' }, { no: 3, key: 'NAME', label: 'NAME', dbType: 'VARCHAR' }];
    const rows = [{ ID: 1, DOC: '{"a":1,"b":[2]}', NAME: '{"x":1}' }, { ID: 2, DOC: '<div><b>굵게</b><script>alert(1)</script></div>', NAME: 'n' }, { ID: 3, DOC: null, NAME: 'n' }];
    render(<RowDetailDialog columns={columns} rows={rows} index={0} onClose={vi.fn()} />);
    // 긴 글 타입이 아니어도 내용이 JSON 이면 버튼이 있다(MariaDB 는 TEXT / JSON 을 VARCHAR 로 알려 준다). 숫자 컬럼에는 없다
    expect(screen.getByRole('button', { name: 'NAME 미리보기' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ID 미리보기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'DOC 미리보기' }));
    expect(screen.getByTestId('value-preview').getAttribute('data-mode')).toBe('json');
    expect(screen.getByTestId('code').textContent).toBe(JSON.stringify({ a: 1, b: [2] }, null, 2));
    // 원문으로 바꿔 본다
    fireEvent.click(screen.getByRole('button', { name: '원문' }));
    expect(screen.getByTestId('code').textContent).toBe('{"a":1,"b":[2]}');
    fireEvent.click(screen.getAllByRole('button', { name: '닫기' }).at(-1) as HTMLElement);
    expect(screen.queryByTestId('value-preview')).toBeNull();
    // HTML : 스크립트가 꺼진 iframe(sandbox) 에 그린다
    fireEvent.click(screen.getByRole('button', { name: '다음 행' }));
    fireEvent.click(screen.getByRole('button', { name: 'DOC 미리보기' }));
    expect(screen.getByTestId('value-preview').getAttribute('data-mode')).toBe('html');
    const frame = screen.getByTestId('value-preview').querySelector('iframe') as HTMLIFrameElement;
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('<b>굵게</b>');
    // 스크립트 제거(DOMPurify)는 happy-dom 의 HTML 해석이 실제 브라우저와 달라 여기서 확인하지 않는다. 바깥 자원을 막는 CSP 는 항상 들어간다
    expect(frame.getAttribute('srcdoc')).toContain('default-src \'none\'');
    fireEvent.click(screen.getAllByRole('button', { name: '닫기' }).at(-1) as HTMLElement);
    // 값이 없으면 버튼도 없다. 보통 글(VARCHAR)에도 없다
    fireEvent.click(screen.getByRole('button', { name: '다음 행' }));
    expect(screen.queryByRole('button', { name: 'DOC 미리보기' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'NAME 미리보기' })).toBeNull();
  });

  it('DB 마다 다른 타입 이름으로도 긴 글을 알아본다', async () => {
    const { canPreview } = await import('@/pages/database/workspace/tools/ValuePreviewDialog');
    // 긴 글 타입 : 내용이 보통 글이어도 버튼이 있다
    for (const dbType of ['CLOB', 'NCLOB', 'TEXT', 'LONGTEXT', 'NTEXT', 'JSONB', 'xml', 'CHARACTER LARGE OBJECT', 'LONG VARCHAR', 'BLOB SUB_TYPE TEXT', 'String']) expect(canPreview({ dbType }, 'plain'), dbType).toBe(true);
    // 그 밖의 문자열 : 내용이 JSON / HTML 일 때만
    expect(canPreview({ dbType: 'VARCHAR' }, 'plain')).toBe(false);
    expect(canPreview({ dbType: 'VARCHAR' }, '[1,2]')).toBe(true);
    expect(canPreview({ dbType: 'NVARCHAR' }, '<p>a</p>')).toBe(true);
    // 이진 타입과 문자열이 아닌 값에는 없다
    expect(canPreview({ dbType: 'BLOB', lob: true }, '{"a":1}')).toBe(false);
    expect(canPreview({ dbType: 'CLOB' }, null)).toBe(false);
    expect(canPreview({ dbType: 'JSON' }, { a: 1 })).toBe(false);
  });

  it('XML 은 따로 구분해 들여쓴 모양으로 보여 준다. HTML 태그로 시작하면 HTML 이다', async () => {
    const { canPreview, formatXml, previewModes } = await import('@/pages/database/workspace/tools/ValuePreviewDialog');
    const xml = '<?xml version="1.0" encoding="UTF-8"?><order id="1" note="a > b"><item>pen</item><item/><empty></empty><memo><![CDATA[<b>x</b>]]></memo><!-- c --><deep><a><b>1</b></a></deep></order>';
    expect(formatXml(xml)).toBe([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<order id="1" note="a > b">',
      '  <item>pen</item>',
      '  <item/>',
      '  <empty></empty>',
      '  <memo>',
      '    <![CDATA[<b>x</b>]]>',
      '  </memo>',
      '  <!-- c -->',
      '  <deep>',
      '    <a>',
      '      <b>1</b>',
      '    </a>',
      '  </deep>',
      '</order>',
    ].join('\n'));
    // 이미 줄을 바꿔 쓴 XML 도 같은 모양이 된다
    expect(formatXml('<a>\n   <b>  1 </b>\n</a>')).toBe('<a>\n  <b>1</b>\n</a>');

    expect(previewModes(xml)).toEqual(['xml', 'text']);
    expect(previewModes('<root><a>1</a></root>')).toEqual(['xml', 'text']);
    // HTML 태그로 시작하면 짝이 맞아도 HTML, 짝이 맞지 않는 HTML 도 HTML
    expect(previewModes('<div><p>a</p></div>')).toEqual(['html', 'text']);
    expect(previewModes('<!DOCTYPE html><html><body>a</body></html>')).toEqual(['html', 'text']);
    expect(previewModes('<custom>a<br>b</custom>')).toEqual(['html', 'text']);
    expect(previewModes('{"a":1}')).toEqual(['json', 'text']);
    expect(previewModes('plain < text')).toEqual(['text']);

    // XML 이 아닌 것 : 짝이 맞지 않음, 뿌리가 둘, 뿌리 밖의 글, 따옴표 없는 속성, 태그 없는 글
    for (const bad of ['<a><b></a></b>', '<a/><b/>', '<a/>tail', '<a x=1/>', 'plain', '<a>', '<?xml version="1.0"?>']) expect(formatXml(bad), bad).toBeNull();

    // 팝업 : 처음에 XML(들여쓴 모양)로 열리고 원문으로 바꿀 수 있다
    const { ValuePreviewDialog } = await import('@/pages/database/workspace/tools/ValuePreviewDialog');
    render(<ValuePreviewDialog name="DOC" value="<root><a>1</a></root>" onClose={() => {}} />);
    expect(screen.getByTestId('value-preview').getAttribute('data-mode')).toBe('xml');
    expect(screen.getByTestId('code').textContent).toBe('<root>\n  <a>1</a>\n</root>');
    fireEvent.click(screen.getByRole('button', { name: '원문' }));
    expect(screen.getByTestId('code').textContent).toBe('<root><a>1</a></root>');
    fireEvent.click(screen.getByRole('button', { name: 'XML' }));
    expect(screen.getByTestId('value-preview').getAttribute('data-mode')).toBe('xml');

    // VARCHAR 여도 내용이 XML 이면 미리보기 버튼을 보여 준다
    expect(canPreview({ dbType: 'VARCHAR' }, '<?xml version="1.0"?><a/>')).toBe(true);
    expect(canPreview({ dbType: 'VARCHAR' }, 'a < b')).toBe(false);
  });

  it('값은 10줄 높이까지만 보이고(칸 안에서 스크롤), 5000자를 넘으면 앞부분만 보이고 전체는 미리보기에서 본다', () => {
    const long = 'x'.repeat(5200);
    render(<RowDetailDialog columns={[{ key: 'A', label: 'A', dbType: 'VARCHAR' }, { key: 'B', label: 'B', dbType: 'CLOB' }] as never} fields={[]} rows={[{ A: 'short', B: long }]} index={0} onClose={() => {}} />);
    const values = screen.getAllByTestId('row-detail-value');
    expect(values.map((item) => item.style.maxHeight)).toEqual(['12.5rem', '12.5rem']);
    expect(values[0].textContent).toBe('short');
    expect(values[1].textContent?.startsWith(`${'x'.repeat(5000)}… `)).toBe(true);
    expect(values[1].textContent).toContain('(전체 5200자 가운데 앞 5000자)');
    expect(values[1].textContent).toContain('나머지는 미리보기에서 봅니다.');
    // 미리보기에는 전체 값이 열린다
    fireEvent.click(screen.getByRole('button', { name: 'B 미리보기' }));
    expect(screen.getByTestId('code').textContent).toBe(long);
    // 짧은 일반 글자 값에는 미리보기 버튼이 없다
    expect(screen.queryByRole('button', { name: 'A 미리보기' })).toBeNull();
  });
});
