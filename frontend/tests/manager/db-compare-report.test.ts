import { describe, expect, it } from 'vitest';
import { buildXlsx, columnLetter, crc32 } from '@/common/utils/xlsx';
import { compareObjectList } from '@/pages/manager/dbCompare';
import { createComparePdf } from '@/pages/manager/dbComparePdf';
import { buildReport, diffSummary, percent, reportFileName, reportHtml, reportXlsx } from '@/pages/manager/dbCompareReport';

const col = (name: string, typeAndLength = 'INTEGER') => ({ name, typeAndLength, nullable: 'Y', constraints: '', defaultVal: '', comment: '' });

/** 테스트(node)에서 글꼴 파일 읽기. 앱 tsconfig 에 node 타입이 없어 이름으로 불러온다 */
async function readFont(): Promise<Uint8Array> {
  const name = 'node:fs';
  const fs = (await import(/* @vite-ignore */ name)) as { readFileSync: (path: string) => Uint8Array };
  return new Uint8Array(fs.readFileSync('node_modules/@daracl/grid/dist/assets/NotoSansKR-Regular.ttf'));
}

const META = {
  sourceLabel: 'testdb',
  sourceSchema: 'PUBLIC',
  targetLabel: 'testdb2',
  targetSchema: 'PUBLIC',
  objectType: 'table',
  objectTypeName: 'Table',
  ignoreCase: true,
  createdAt: new Date(2026, 11, 20, 9, 5),
};

function sampleReport() {
  const result = compareObjectList(
    [
      { name: 'CUSTOMER', remarks: '고객', colList: [col('ID'), col('NAME', 'VARCHAR(10)'), col('ONLY_S')] },
      { name: 'SAME_T', colList: [col('ID')] },
      { name: 'SRC_ONLY', colList: [] },
    ],
    [
      { name: 'CUSTOMER', remarks: '고객 정보', colList: [col('ID'), col('NAME', 'VARCHAR(20)'), col('ONLY_T')] },
      { name: 'SAME_T', colList: [col('ID')] },
      { name: 'TGT_<ONLY>', colList: [] },
    ],
    'table',
    true,
  );
  return buildReport(result, META);
}

/** zip(STORE) 안 파일 내용(압축이 없어 그대로 읽는다) */
function zipEntries(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const files: Record<string, string> = {};
  let pos = 0;
  while (view.getUint32(pos, true) === 0x04034B50) {
    const size = view.getUint32(pos + 18, true);
    const nameLength = view.getUint16(pos + 26, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLength));
    const start = pos + 30 + nameLength;
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(view.getUint32(pos + 14, true));
    files[name] = decoder.decode(data);
    pos = start + size;
  }
  return files;
}

describe('DB 비교 보고서', () => {
  it('상태별 수, 순서(다름 → 대상에 없음 → 원천에 없음 → 동일), 요약과 차이 행', () => {
    const report = sampleReport();
    expect(report.counts).toEqual({ different: 1, sourceOnly: 1, targetOnly: 1, same: 1 });
    expect(report.sourceTotal).toBe(3);
    expect(report.objects.map((object) => [object.name, object.status])).toEqual([
      ['CUSTOMER', 'different'],
      ['SRC_ONLY', 'sourceOnly'],
      ['TGT_<ONLY>', 'targetOnly'],
      ['SAME_T', 'same'],
    ]);
    const customer = report.objects[0];
    expect(customer.summary).toBe('설명 다름 · 컬럼 1개 속성 다름 · 대상에 없는 컬럼 1 · 원천에 없는 컬럼 1');
    expect(customer.rows).toEqual([
      { item: '테이블 설명', column: '', source: '고객', target: '고객 정보', kind: 'changed' },
      { item: '데이터타입', column: 'NAME', source: 'VARCHAR(10)', target: 'VARCHAR(20)', kind: 'changed' },
      { item: '컬럼', column: 'ONLY_S', source: '있음', target: '없음', kind: 'missing' },
      { item: '컬럼', column: 'ONLY_T', source: '없음', target: '있음', kind: 'extra' },
    ]);
    expect(diffSummary([{ type: 'script', source: 'a', target: 'b' }, { type: 'property', key: 'remarks', source: 'x', target: 'y' }])).toBe('DDL 다름 · remarks 다름');
    expect(percent(1, 3)).toBe('33%');
    expect(percent(1, 12)).toBe('8.3%');
    expect(percent(0, 0)).toBe('0%');
    expect(reportFileName(META, 'pdf')).toBe('PUBLIC-DB Compare Result.pdf');
  });

  it('HTML: 요약 타일, 비율 막대, 목록, 상세 차이를 담고 값은 이스케이프한다', () => {
    const html = reportHtml(sampleReport());
    expect(html).toContain('<h1>DB 비교 결과</h1>');
    expect(html).toContain('testdb.PUBLIC ↔ testdb2.PUBLIC');
    expect(html).toContain('2026-12-20 09:05');
    expect(html).toContain('aria-label="다름 1, 대상에 없음 1, 원천에 없음 1, 동일 1"');
    expect(html).toContain('TGT_&lt;ONLY&gt;');
    expect(html).not.toContain('TGT_<ONLY>');
    expect(html).toContain('<h2>상세 차이');
    expect(html).toContain('VARCHAR(20)');
  });

  it('Excel: 시트 세 개와 스타일이 있는 올바른 zip', () => {
    const files = zipEntries(reportXlsx(sampleReport()));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml']));
    expect(files['xl/workbook.xml']).toContain('name="요약"');
    expect(files['xl/workbook.xml']).toContain('name="상세 차이"');
    expect(files['xl/worksheets/sheet2.xml']).toContain('TGT_&lt;ONLY&gt;');
    expect(files['xl/worksheets/sheet2.xml']).toContain('<autoFilter ref="A1:D5"/>');
    expect(files['xl/worksheets/sheet3.xml']).toContain('VARCHAR(20)');
    expect(files['xl/styles.xml']).toContain('FFFEF3D6');
  });

  it('xlsx 도우미: 열 이름, 숫자 / 빈 칸', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
    const files = zipEntries(buildXlsx([{ name: 'a/b', rows: [[1, null, 'x']] }]));
    expect(files['xl/workbook.xml']).toContain('name="a b"');
    expect(files['xl/worksheets/sheet1.xml']).toContain('<c r="A1"><v>1</v></c><c r="C1" t="inlineStr">');
  });

  it('PDF: pdfkit 으로 한글 글꼴을 넣어 여러 쪽을 만든다', async () => {
    const font = await readFont();
    const report = sampleReport();
    // 쪽이 넘어가도록 다른 객체를 많이 만든다
    const many = buildReport(compareObjectList(
      Array.from({ length: 60 }, (_v, i) => ({ name: `T${i}`, colList: [col('A', 'INT'), col('B')] })),
      Array.from({ length: 60 }, (_v, i) => ({ name: `T${i}`, colList: [col('A', 'BIGINT')] })),
      'table',
      true,
    ), META);
    for (const item of [report, many]) {
      const blob = await createComparePdf(item, font);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const head = new TextDecoder().decode(bytes.subarray(0, 5));
      expect(head).toBe('%PDF-');
      expect(blob.type).toBe('application/pdf');
      // 글꼴은 쓰는 글자만 넣어 크기가 작다
      expect(bytes.length).toBeLessThan(800_000);
    }
    const pages = new TextDecoder('latin1').decode(new Uint8Array(await (await createComparePdf(many, font)).arrayBuffer())).match(/\/Type \/Page\b/g) ?? [];
    expect(pages.length).toBeGreaterThan(2);
  }, 30_000);
});
