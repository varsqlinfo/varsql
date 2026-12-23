import type { CompareReport, DiffRow, ObjectStatus } from './dbCompareReport';
import fontUrl from '@daracl/grid/dist/assets/NotoSansKR-Regular.ttf?url';
import PDFDocument from 'pdfkit';
import { t } from '@/common/i18n';
import { rawRequest } from '@/http/axios';
import { formatDate, percent, sideName, STATUS_ORDER, STATUS_STYLE } from './dbCompareReport';

/**
 * DB 비교 결과 PDF(pdfkit). 첫 장에서 결과를 한눈에 보도록
 * 정보 → 요약 숫자 → 비율 막대 → 객체 목록 → 상세 차이 순서로 그린다.
 * 한글은 @daracl/grid 에 들어 있는 NotoSansKR 글꼴을 문서 기본 글꼴로 쓴다.
 */

const INK = '#191919';
const MUTED = '#666666';
const LINE = '#e7e7e7';
const HEAD_FILL = '#f4f4f5';
const MARGIN = 36;
const FOOTER = 22;

let fontCache: Promise<ArrayBuffer> | null = null;

/** PDF 한글 글꼴(한 번만 받는다) */
export function loadPdfFont(): Promise<ArrayBuffer> {
  // 글꼴은 화면과 함께 배포되는 파일이다(@daracl/core Ajax 로 받는다)
  fontCache ??= rawRequest<ArrayBuffer>({ url: fontUrl, method: 'get', baseURL: '', responseType: 'arraybuffer', validateStatus: () => true }).then((response) => {
    if (response.status < 200 || response.status >= 300) throw new Error(t('PDF 글꼴을 불러오지 못했습니다({0})', response.status));
    return response.data;
  }).catch((error: unknown) => {
    fontCache = null;
    throw error;
  });
  return fontCache;
}

interface Column {
  label: string;
  width: number;
}

type Doc = InstanceType<typeof PDFDocument>;

class Writer {
  readonly doc: Doc;
  readonly left = MARGIN;
  readonly width: number;
  y = MARGIN;

  constructor(doc: Doc) {
    this.doc = doc;
    this.width = doc.page.width - MARGIN * 2;
  }

  get bottom(): number {
    return this.doc.page.height - MARGIN - FOOTER;
  }

  /** 남은 높이가 모자라면 새 쪽 */
  ensure(height: number): boolean {
    if (this.y + height <= this.bottom) return false;
    this.doc.addPage();
    this.y = MARGIN;
    return true;
  }

  text(value: string, x: number, y: number, width: number, size: number, color = INK, align: 'left' | 'center' | 'right' = 'left') {
    this.doc.fontSize(size).fillColor(color).text(value, x, y, { width, align, lineBreak: true });
  }

  /** 한 줄로 자르기 */
  line(value: string, x: number, y: number, width: number, size: number, color = INK, align: 'left' | 'center' | 'right' = 'left') {
    this.doc.fontSize(size).fillColor(color).text(value, x, y, { width, align, lineBreak: false, ellipsis: true, height: size * 1.5 });
  }

  measure(value: string, width: number, size: number): number {
    return this.doc.fontSize(size).heightOfString(value || ' ', { width });
  }

  heading(title: string, sub?: string) {
    this.ensure(48);
    this.y += 14;
    this.line(title, this.left, this.y, this.width, 13);
    if (sub) {
      const titleWidth = this.doc.fontSize(13).widthOfString(title);
      this.line(sub, this.left + titleWidth + 6, this.y + 3, 200, 9, MUTED);
    }
    this.y += 24;
  }

  /** 표 머리글 */
  tableHeader(columns: Column[]) {
    const height = 20;
    this.doc.rect(this.left, this.y, this.width, height).fill(HEAD_FILL);
    let x = this.left;
    columns.forEach((column) => {
      this.line(column.label, x + 6, this.y + 5, column.width - 12, 8.5, '#3f3f46');
      x += column.width;
    });
    this.y += height;
  }

  /** 아래 가는 선 */
  rule(y: number) {
    this.doc.moveTo(this.left, y).lineTo(this.left + this.width, y).lineWidth(0.6).strokeColor(LINE).stroke();
  }
}

/** 상태 알약(색 점 + 이름) */
function pill(w: Writer, status: ObjectStatus, x: number, y: number) {
  const style = STATUS_STYLE[status];
  const width = w.doc.fontSize(8).widthOfString(style.label) + 20;
  w.doc.roundedRect(x, y, width, 15, 7.5).fill(style.soft);
  w.doc.circle(x + 7.5, y + 7.5, 3).fill(style.color);
  w.line(style.label, x + 13, y + 2.5, width - 14, 8, style.text);
}

function drawHeader(w: Writer, report: CompareReport) {
  const { meta } = report;
  w.line(t('DB 비교 결과'), w.left, w.y, w.width - 160, 20);
  w.line(formatDate(meta.createdAt), w.left + w.width - 160, w.y + 8, 160, 9, MUTED, 'right');
  w.y += 30;
  w.line(`${sideName(meta.sourceLabel, meta.sourceSchema)}  ↔  ${sideName(meta.targetLabel, meta.targetSchema)}`, w.left, w.y, w.width, 10.5, MUTED);
  w.y += 22;

  // 정보 상자
  const items: [string, string][] = [
    [t('원천'), sideName(meta.sourceLabel, meta.sourceSchema)],
    [t('대상'), sideName(meta.targetLabel, meta.targetSchema)],
    [t('객체 유형'), meta.objectTypeName],
    [t('대소문자'), meta.ignoreCase ? t('무시') : t('구분')],
  ];
  const boxHeight = 40;
  const cellWidth = w.width / items.length;
  w.doc.roundedRect(w.left, w.y, w.width, boxHeight, 6).lineWidth(0.8).strokeColor(LINE).stroke();
  items.forEach(([label, value], i) => {
    const x = w.left + cellWidth * i;
    if (i > 0) w.doc.moveTo(x, w.y + 6).lineTo(x, w.y + boxHeight - 6).lineWidth(0.6).strokeColor(LINE).stroke();
    w.line(label, x + 12, w.y + 7, cellWidth - 24, 8, MUTED);
    w.line(value, x + 12, w.y + 19, cellWidth - 24, 10.5);
  });
  w.y += boxHeight + 14;
}

function drawTiles(w: Writer, report: CompareReport) {
  const total = report.objects.length;
  const tiles: { label: string; value: number; sub: string; color?: string }[] = [
    { label: t('원천 객체'), value: report.sourceTotal, sub: sideName(report.meta.sourceLabel, report.meta.sourceSchema) },
    { label: t('대상 객체'), value: report.targetTotal, sub: sideName(report.meta.targetLabel, report.meta.targetSchema) },
    ...STATUS_ORDER.map((status) => ({ label: STATUS_STYLE[status].label, value: report.counts[status], sub: `${STATUS_STYLE[status].desc} · ${percent(report.counts[status], total)}`, color: STATUS_STYLE[status].color })),
  ];
  const gap = 8;
  const tileWidth = (w.width - gap * (tiles.length - 1)) / tiles.length;
  const height = 62;
  tiles.forEach((tile, i) => {
    const x = w.left + (tileWidth + gap) * i;
    w.doc.roundedRect(x, w.y, tileWidth, height, 6).lineWidth(0.8).strokeColor(LINE).stroke();
    if (tile.color) {
      w.doc.save();
      w.doc.roundedRect(x, w.y, tileWidth, 4, 2).fill(tile.color);
      w.doc.restore();
      w.doc.circle(x + 14, w.y + 16, 3.2).fill(tile.color);
    }
    w.line(tile.label, x + (tile.color ? 21 : 10), w.y + 11, tileWidth - 30, 8.5, MUTED);
    w.line(String(tile.value), x + 10, w.y + 23, tileWidth - 20, 20);
    w.line(tile.sub, x + 10, w.y + 48, tileWidth - 20, 7, MUTED);
  });
  w.y += height + 16;
}

/** 비율 막대(하나의 전체를 상태별로 나눈 막대, 높이 28, 블록 사이 2 간격) */
function drawShareBar(w: Writer, report: CompareReport) {
  const total = report.objects.length;
  if (total === 0) return;
  w.line(t('결과 비율'), w.left, w.y, w.width, 9, MUTED);
  w.y += 15;
  const parts = STATUS_ORDER.filter((status) => report.counts[status] > 0);
  const gap = 2;
  const usable = w.width - gap * (parts.length - 1);
  let x = w.left;
  parts.forEach((status) => {
    const style = STATUS_STYLE[status];
    const width = (usable * report.counts[status]) / total;
    w.doc.roundedRect(x, w.y, width, 28, 4).fill(style.color);
    const label = percent(report.counts[status], total);
    if (w.doc.fontSize(9).widthOfString(label) + 12 <= width) w.line(label, x + 6, w.y + 9, width - 8, 9, style.ink);
    x += width + gap;
  });
  w.y += 36;
  // 범례: 막대 순서대로 이름과 수
  x = w.left;
  STATUS_ORDER.forEach((status) => {
    const style = STATUS_STYLE[status];
    const label = `${style.label} ${report.counts[status]}`;
    w.doc.roundedRect(x, w.y + 1, 9, 9, 2).fill(style.color);
    w.line(label, x + 13, w.y, 140, 9, INK);
    x += w.doc.fontSize(9).widthOfString(label) + 30;
  });
  w.y += 18;
}

function drawObjectList(w: Writer, report: CompareReport) {
  // 같은 객체는 이름만 모아 아래에 따로(목록은 볼 일이 있는 것만)
  const objects = report.objects.filter((object) => object.status !== 'same');
  w.heading(t('차이가 있는 객체'), `(${objects.length})`);
  if (objects.length === 0) {
    w.line(report.objects.length === 0 ? t('비교할 객체가 없습니다.') : t('다른 점이 없습니다. 모든 객체가 같습니다.'), w.left, w.y, w.width, 10, MUTED);
    w.y += 18;
    return;
  }
  const columns: Column[] = [
    { label: '#', width: 34 },
    { label: t('객체명'), width: 240 },
    { label: t('결과'), width: 96 },
    { label: t('다른 점'), width: w.width - 370 },
  ];
  w.tableHeader(columns);
  objects.forEach((object, i) => {
    const summaryHeight = w.measure(object.summary, columns[3].width - 12, 8.5);
    const nameHeight = w.measure(object.name, columns[1].width - 12, 9);
    const height = Math.max(22, summaryHeight + 12, nameHeight + 12);
    if (w.ensure(height)) w.tableHeader(columns);
    let x = w.left;
    w.line(String(i + 1), x + 4, w.y + 6, columns[0].width - 10, 8.5, MUTED, 'right');
    x += columns[0].width;
    w.text(object.name, x + 6, w.y + 6, columns[1].width - 12, 9);
    x += columns[1].width;
    pill(w, object.status, x + 6, w.y + 4);
    x += columns[2].width;
    w.text(object.summary, x + 6, w.y + 6, columns[3].width - 12, 8.5, object.status === 'same' ? MUTED : INK);
    w.y += height;
    w.rule(w.y);
  });
}

/** 동일한 객체 이름 묶음 */
function drawSameNames(w: Writer, report: CompareReport) {
  const names = report.objects.filter((object) => object.status === 'same').map((object) => object.name);
  if (names.length === 0) return;
  w.ensure(38 + 40);
  w.heading(t('동일한 객체'), `(${names.length})`);
  const value = names.join(',  ');
  const height = w.measure(value, w.width - 24, 8.5) + 16;
  if (height <= w.bottom - w.y || height > w.bottom - MARGIN) {
    // 한 쪽에 들어가거나, 한 쪽보다 길면 그대로 이어 쓴다
    if (height <= w.bottom - w.y) w.doc.roundedRect(w.left, w.y, w.width, height, 6).fill(STATUS_STYLE.same.soft);
    w.text(value, w.left + 12, w.y + 8, w.width - 24, 8.5, STATUS_STYLE.same.text);
    w.y = w.doc.y + 12;
    return;
  }
  w.ensure(height);
  w.doc.roundedRect(w.left, w.y, w.width, height, 6).fill(STATUS_STYLE.same.soft);
  w.text(value, w.left + 12, w.y + 8, w.width - 24, 8.5, STATUS_STYLE.same.text);
  w.y += height + 12;
}

const KIND_FILL: Record<DiffRow['kind'], string> = {
  changed: STATUS_STYLE.different.soft,
  missing: STATUS_STYLE.sourceOnly.soft,
  extra: STATUS_STYLE.targetOnly.soft,
};

function drawDetails(w: Writer, report: CompareReport) {
  const different = report.objects.filter((object) => object.status === 'different');
  if (different.length === 0) return;
  // 제목만 쪽 끝에 남지 않도록 첫 객체 머리말까지 들어갈 자리를 본다
  w.ensure(38 + 26 + 20 + 22);
  w.heading(t('상세 차이'), `(${different.length})`);
  const valueWidth = (w.width - 280) / 2;
  const columns: Column[] = [
    { label: t('항목'), width: 110 },
    { label: t('컬럼'), width: 170 },
    { label: t('원천'), width: valueWidth },
    { label: t('대상'), width: valueWidth },
  ];
  different.forEach((object) => {
    // 객체 머리말 + 표 머리글 + 첫 행은 같은 쪽에
    w.ensure(26 + 20 + 22);
    w.doc.roundedRect(w.left, w.y, w.width, 24, 4).fill(STATUS_STYLE.different.soft);
    w.line(object.name, w.left + 10, w.y + 6, 300, 10);
    const nameWidth = Math.min(300, w.doc.fontSize(10).widthOfString(object.name));
    w.line(object.summary, w.left + 22 + nameWidth, w.y + 7.5, w.width - nameWidth - 32, 8.5, STATUS_STYLE.different.text);
    w.y += 26;
    w.tableHeader(columns);
    object.rows.forEach((row) => {
      const height = Math.max(20, ...[row.item, row.column, row.source, row.target].map((value, i) => w.measure(value, columns[i].width - 12, 8.5) + 10));
      if (w.ensure(height)) w.tableHeader(columns);
      let x = w.left;
      [row.item, row.column, row.source, row.target].forEach((value, i) => {
        if (i >= 2) w.doc.rect(x + 1, w.y + 1, columns[i].width - 2, height - 2).fill(KIND_FILL[row.kind]);
        w.text(value, x + 6, w.y + 5, columns[i].width - 12, 8.5, i === 0 ? MUTED : INK);
        x += columns[i].width;
      });
      w.y += height;
      w.rule(w.y);
    });
    w.y += 12;
  });
}

/** 쪽 번호(모든 쪽 아래) */
function drawFooters(doc: Doc) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    // 아래 여백 안에 쓰면 쪽이 늘어나므로 잠시 여백을 없앤다
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - MARGIN + 6;
    doc.fontSize(7.5).fillColor(MUTED).text(t('VarSQL DB 비교 결과'), MARGIN, y, { width: 300, lineBreak: false });
    doc.fontSize(7.5).fillColor(MUTED).text(`${i + 1} / ${range.count}`, doc.page.width - MARGIN - 100, y, { width: 100, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
}

/** 보고서 → PDF Blob */
export function createComparePdf(report: CompareReport, font: ArrayBuffer | Uint8Array): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: MARGIN,
        bufferPages: true,
        font,
        info: { Title: t('DB 비교 결과'), Creator: 'VarSQL' },
      });
      const chunks: Uint8Array[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(new Blob(chunks as BlobPart[], { type: 'application/pdf' })));
      doc.on('error', reject);
      const w = new Writer(doc);
      drawHeader(w, report);
      drawTiles(w, report);
      drawShareBar(w, report);
      drawObjectList(w, report);
      drawDetails(w, report);
      drawSameNames(w, report);
      drawFooters(doc);
      doc.end();
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
