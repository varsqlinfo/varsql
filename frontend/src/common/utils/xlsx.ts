/**
 * 외부 라이브러리 없이 xlsx(Office Open XML) 파일을 만든다.
 * - 글자는 inline string, 숫자는 숫자 칸
 * - 스타일: 굵게 / 글자 크기 / 글자색 / 배경색 / 테두리 / 줄바꿈 / 정렬
 * - 시트별 열 너비, 머리글 고정, 자동 필터, 셀 병합
 * zip 은 압축 없이(STORE) 묶는다.
 */

export interface XlsxStyle {
  bold?: boolean;
  /** 글자 크기(pt). 기본 10 */
  size?: number;
  /** 글자색 #rrggbb */
  color?: string;
  /** 배경색 #rrggbb */
  fill?: string;
  /** 얇은 테두리 */
  border?: boolean;
  wrap?: boolean;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'center';
}

export type XlsxValue = string | number | null | undefined;

export interface XlsxCell {
  v: XlsxValue;
  /** styles 배열의 위치 */
  s?: number;
}

export interface XlsxSheet {
  name: string;
  rows: (XlsxCell | XlsxValue)[][];
  /** 열 너비(글자 수) */
  cols?: number[];
  /** 위에서 고정할 행 수 */
  freezeRows?: number;
  /** 자동 필터 범위(A3:D10) */
  autoFilter?: string;
  /** 병합 범위(A1:D1) */
  merges?: string[];
  /** 행 높이(pt). 행 번호(0부터) → 높이 */
  heights?: Record<number, number>;
}

/** 엑셀 셀 이름에 쓰는 열 문자(0 → A) */
export function columnLetter(index: number): string {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** 엑셀 셀 글자 한도(32767자) */
const MAX_CELL = 32767;

function xml(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function argb(color: string): string {
  return `FF${color.replace('#', '').toUpperCase()}`;
}

/** 시트 이름: 31자, 쓸 수 없는 글자 빼기 */
function sheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet';
}

function stylesXml(styles: XlsxStyle[]): string {
  const fonts: string[] = ['<font><sz val="10"/><name val="맑은 고딕"/><family val="2"/></font>'];
  const fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders: string[] = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const thin = '<border><left style="thin"><color rgb="FFD4D4D8"/></left><right style="thin"><color rgb="FFD4D4D8"/></right><top style="thin"><color rgb="FFD4D4D8"/></top><bottom style="thin"><color rgb="FFD4D4D8"/></bottom><diagonal/></border>';
  borders.push(thin);
  const xfs: string[] = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  styles.forEach((style) => {
    const font = `<font>${style.bold ? '<b/>' : ''}<sz val="${style.size ?? 10}"/>${style.color ? `<color rgb="${argb(style.color)}"/>` : ''}<name val="맑은 고딕"/><family val="2"/></font>`;
    let fontId = fonts.indexOf(font);
    if (fontId < 0) fontId = fonts.push(font) - 1;
    let fillId = 0;
    if (style.fill) {
      const fill = `<fill><patternFill patternType="solid"><fgColor rgb="${argb(style.fill)}"/><bgColor indexed="64"/></patternFill></fill>`;
      fillId = fills.indexOf(fill);
      if (fillId < 0) fillId = fills.push(fill) - 1;
    }
    const borderId = style.border ? 1 : 0;
    const alignment = style.wrap || style.align || style.valign
      ? `<alignment${style.align ? ` horizontal="${style.align}"` : ''} vertical="${style.valign ?? 'top'}"${style.wrap ? ' wrapText="1"' : ''}/>`
      : '';
    xfs.push(`<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyFont="1"${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${alignment ? ' applyAlignment="1"' : ''}>${alignment}</xf>`);
  });
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>`,
    `<fills count="${fills.length}">${fills.join('')}</fills>`,
    `<borders count="${borders.length}">${borders.join('')}</borders>`,
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`,
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('');
}

function sheetXml(sheet: XlsxSheet): string {
  const rows = sheet.rows.map((row, r) => {
    const cells = row.map((raw, c) => {
      const cell: XlsxCell = raw !== null && typeof raw === 'object' ? raw : { v: raw };
      const ref = `${columnLetter(c)}${r + 1}`;
      // 스타일 0 은 기본, 나머지는 styles 위치 + 1
      const style = cell.s === undefined ? '' : ` s="${cell.s + 1}"`;
      if (cell.v === null || cell.v === undefined || cell.v === '') return style ? `<c r="${ref}"${style}/>` : '';
      if (typeof cell.v === 'number' && Number.isFinite(cell.v)) return `<c r="${ref}"${style}><v>${cell.v}</v></c>`;
      const value = String(cell.v).slice(0, MAX_CELL);
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('');
    const height = sheet.heights?.[r];
    return `<row r="${r + 1}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells}</row>`;
  }).join('');
  const freeze = sheet.freezeRows
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const cols = sheet.cols?.length
    ? `<cols>${sheet.cols.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const merges = sheet.merges?.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>` : '';
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    freeze,
    '<sheetFormatPr defaultRowHeight="16"/>',
    cols,
    `<sheetData>${rows}</sheetData>`,
    sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : '',
    merges,
    '</worksheet>',
  ].join('');
}

/* ---------- zip(STORE) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/** 파일들을 압축 없이 zip 으로 묶는다 */
export function zipStore(files: Record<string, string | Uint8Array>): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  Object.entries(files).forEach(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 이름
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  });
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, end];
  const out = new Uint8Array(parts.reduce((sum, item) => sum + item.length, 0));
  let pos = 0;
  parts.forEach((part) => {
    out.set(part, pos);
    pos += part.length;
  });
  return out;
}

/** 시트들로 xlsx 바이트를 만든다 */
export function buildXlsx(sheets: XlsxSheet[], styles: XlsxStyle[] = []): Uint8Array {
  const names = sheets.map((sheet) => sheetName(sheet.name));
  const files: Record<string, string> = {
    '[Content_Types].xml': [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
      ...sheets.map((_sheet, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`),
      '</Types>',
    ].join(''),
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>',
      ...names.map((name, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`),
      '</sheets>',
      // 자동 필터 범위 이름(엑셀이 필터를 알아본다)
      sheets.some((sheet) => sheet.autoFilter)
        ? `<definedNames>${sheets.map((sheet, i) => (sheet.autoFilter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(names[i])}'!${sheet.autoFilter.split(':').map((ref) => ref.replace(/([A-Z]+)(\d+)/, '$$$1$$$2')).join(':')}</definedName>` : '')).join('')}</definedNames>`
        : '',
      '</workbook>',
    ].join(''),
    'xl/_rels/workbook.xml.rels': [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      ...sheets.map((_sheet, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`),
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
      '</Relationships>',
    ].join(''),
    'xl/styles.xml': stylesXml(styles),
  };
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet);
  });
  return zipStore(files);
}
