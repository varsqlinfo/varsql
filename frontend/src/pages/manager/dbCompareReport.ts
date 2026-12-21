import type { CompareResult, DiffItem } from './dbCompare';
import type { XlsxCell, XlsxStyle } from '@/common/utils/xlsx';
import { t } from '@/common/i18n';
import { buildXlsx } from '@/common/utils/xlsx';

/**
 * DB 비교 결과 보고서(화면 / HTML / Excel / PDF 가 같이 쓰는 모양).
 * 상태 색은 상태 전용 색(동일=good, 다름=warning, 대상에 없음=critical, 원천에 없음=serious)이고
 * 색만으로 뜻을 전하지 않도록 늘 이름(라벨)을 함께 쓴다.
 */

export type ObjectStatus = 'different' | 'sourceOnly' | 'targetOnly' | 'same';

/** 보고서에 보이는 순서(볼 일이 많은 것부터) */
export const STATUS_ORDER: ObjectStatus[] = ['different', 'sourceOnly', 'targetOnly', 'same'];

export const STATUS_STYLE: Record<ObjectStatus, { label: string; desc: string; color: string; ink: string; soft: string; text: string }> = {
  different: { label: t('다름'), desc: t('양쪽에 있지만 내용이 다름'), color: '#fbb315', ink: '#0b0b0b', soft: '#fef3d6', text: '#8a5a00' },
  sourceOnly: { label: t('대상에 없음'), desc: t('원천에만 있음'), color: '#dc3c3d', ink: '#ffffff', soft: '#fbe2e2', text: '#a32526' },
  targetOnly: { label: t('원천에 없음'), desc: t('대상에만 있음'), color: '#f18a59', ink: '#ffffff', soft: '#fde6da', text: '#a2481d' },
  same: { label: t('동일'), desc: t('내용이 같음'), color: '#0aac23', ink: '#ffffff', soft: '#dcf3df', text: '#006c10' },
};

export interface ReportMeta {
  sourceLabel: string;
  sourceSchema: string;
  targetLabel: string;
  targetSchema: string;
  objectType: string;
  /** 객체 유형 표시 이름(Table, View …) */
  objectTypeName: string;
  ignoreCase: boolean;
  createdAt: Date;
}

/** 다른 점 표의 한 행 */
export interface DiffRow {
  /** 항목(테이블 설명, 데이터타입, 컬럼 …) */
  item: string;
  column: string;
  source: string;
  target: string;
  kind: 'changed' | 'missing' | 'extra';
}

export interface ReportObject {
  name: string;
  status: ObjectStatus;
  /** 한 줄 요약 */
  summary: string;
  rows: DiffRow[];
  /** 생성 스크립트가 다르면 양쪽 스크립트 */
  scripts?: { source: string; target: string };
}

export interface CompareReport {
  meta: ReportMeta;
  counts: Record<ObjectStatus, number>;
  sourceTotal: number;
  targetTotal: number;
  objects: ReportObject[];
}

/** 다른 점 → 표 행 */
export function diffRows(items: DiffItem[]): DiffRow[] {
  return items.flatMap<DiffRow>((item) => {
    switch (item.type) {
      case 'remarks': return [{ item: t('테이블 설명'), column: '', source: item.source, target: item.target, kind: 'changed' }];
      case 'columnCount': return [{ item: t('컬럼 수'), column: '', source: String(item.source), target: String(item.target), kind: 'changed' }];
      case 'column': return item.diffs.map((diff) => ({ item: diff.label, column: item.column, source: diff.source, target: diff.target, kind: 'changed' as const }));
      case 'columnMissing': return [{ item: t('컬럼'), column: item.column, source: t('있음'), target: t('없음'), kind: 'missing' }];
      case 'columnExtra': return [{ item: t('컬럼'), column: item.column, source: t('없음'), target: t('있음'), kind: 'extra' }];
      case 'script': return [{ item: 'DDL', column: '', source: t('내용 다름'), target: t('내용 다름'), kind: 'changed' }];
      default: return [{ item: item.key, column: '', source: item.source, target: item.target, kind: 'changed' }];
    }
  });
}

/** 다른 점 한 줄 요약 */
export function diffSummary(items: DiffItem[]): string {
  const parts: string[] = [];
  const count = (type: DiffItem['type']) => items.filter((item) => item.type === type).length;
  items.forEach((item) => {
    if (item.type === 'remarks') parts.push(t('설명 다름'));
    if (item.type === 'columnCount') parts.push(t('컬럼 수 {0} → {1}', item.source, item.target));
  });
  if (count('column') > 0) parts.push(t('컬럼 {0}개 속성 다름', count('column')));
  if (count('columnMissing') > 0) parts.push(t('대상에 없는 컬럼 {0}', count('columnMissing')));
  if (count('columnExtra') > 0) parts.push(t('원천에 없는 컬럼 {0}', count('columnExtra')));
  if (count('script') > 0) parts.push(t('DDL 다름'));
  items.forEach((item) => {
    if (item.type === 'property') parts.push(t('{0} 다름', item.key));
  });
  return parts.join(' · ');
}

const STATUS_SUMMARY: Record<Exclude<ObjectStatus, 'different'>, string> = {
  sourceOnly: t('대상 DB 에 없습니다'),
  targetOnly: t('원천 DB 에 없습니다'),
  same: t('같습니다'),
};

/** 비교 결과 → 보고서 */
export function buildReport(result: CompareResult, meta: ReportMeta): CompareReport {
  const objects: ReportObject[] = [];
  result.lines.forEach((line) => {
    if (line.kind === 'different') {
      const script = line.items.find((item) => item.type === 'script');
      objects.push({
        name: line.name,
        status: 'different',
        summary: diffSummary(line.items),
        rows: diffRows(line.items),
        scripts: script ? { source: script.source, target: script.target } : undefined,
      });
    } else {
      objects.push({ name: line.name, status: line.kind, summary: STATUS_SUMMARY[line.kind], rows: [] });
    }
  });
  result.same.forEach((name) => objects.push({ name, status: 'same', summary: STATUS_SUMMARY.same, rows: [] }));
  const order = (status: ObjectStatus) => STATUS_ORDER.indexOf(status);
  objects.sort((a, b) => order(a.status) - order(b.status) || a.name.localeCompare(b.name));
  const counts = { different: 0, sourceOnly: 0, targetOnly: 0, same: 0 } as Record<ObjectStatus, number>;
  objects.forEach((object) => {
    counts[object.status] += 1;
  });
  return { meta, counts, sourceTotal: result.sourceMap.size, targetTotal: result.targetMap.size, objects };
}

/** 원천 / 대상 이름(DB.스키마) */
export function sideName(label: string, schema: string): string {
  return schema ? `${label}.${schema}` : label;
}

export function formatDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 파일 이름(기존: {원천 스키마}-DB Compare Result) */
export function reportFileName(meta: ReportMeta, extension: string): string {
  const base = `${meta.sourceSchema || meta.sourceLabel}-DB Compare Result`.replace(/[\\/:*?"<>|]/g, '_');
  return `${base}.${extension}`;
}

/** 비율(소수 첫째 자리 %) */
export function percent(value: number, total: number): string {
  if (total <= 0) return '0%';
  const rate = (value / total) * 100;
  return `${rate >= 10 || Number.isInteger(rate) ? Math.round(rate) : rate.toFixed(1)}%`;
}

/* ---------------- HTML ---------------- */

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const HTML_STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#f9f9f9;color:#191919;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Malgun Gothic","Apple SD Gothic Neo",sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:32px 24px 48px}
header{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:20px}
h1{margin:0;font-size:24px;letter-spacing:-.01em}
h2{margin:32px 0 12px;font-size:17px}
.muted{color:#666}
.card{background:#fff;border:1px solid rgba(11,11,11,.10);border-radius:10px}
.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0;overflow:hidden}
.meta div{padding:12px 16px;border-right:1px solid #e7e7e7}
.meta div:last-child{border-right:0}
.meta dt{font-size:12px;color:#666}
.meta dd{margin:2px 0 0;font-weight:600;word-break:break-all}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:16px}
.tile{padding:14px 16px;border-top:4px solid #c2c2c2}
.tile .label{display:flex;align-items:center;gap:6px;font-size:13px;color:#666}
.tile .value{font-size:30px;font-weight:700;line-height:1.2;margin-top:4px}
.tile .sub{font-size:12px;color:#666}
.bar{display:flex;gap:2px;height:8px;margin:18px 0 8px}
.bar span{border-radius:999px;min-width:0}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:12px;color:#666}
.legend i,.dot{display:inline-block;width:10px;height:10px;border-radius:3px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid #e7e7e7;text-align:left;vertical-align:top}
th{background:#f4f4f5;font-weight:600;color:#3f3f46;position:sticky;top:0}
tr:last-child td{border-bottom:0}
td.num{width:48px;color:#666;text-align:right;font-variant-numeric:tabular-nums}
.name{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-weight:600}
.badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.obj{margin-top:12px;overflow:hidden}
.obj>.head{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #e7e7e7;background:#fcfcfc}
.obj>.head .summary{color:#666;font-size:12px}
.chg{background:#fef3d6}
.miss{background:#fbe2e2}
.extra{background:#fde6da}
details{padding:10px 14px;border-top:1px solid #e7e7e7}
summary{cursor:pointer;color:#2370cd;font-size:13px}
.scripts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
pre{margin:0;padding:10px;background:#f4f4f5;border-radius:6px;font-size:12px;white-space:pre-wrap;word-break:break-all;max-height:420px;overflow:auto}
.same{display:flex;flex-wrap:wrap;gap:6px;padding:12px 14px}
.same span{padding:2px 8px;border-radius:6px;background:#dcf3df;color:#006c10;font:12px ui-monospace,SFMono-Regular,Consolas,monospace}
footer{margin-top:32px;font-size:12px;color:#666;text-align:center}
@media print{body{background:#fff}.wrap{padding:0}th{position:static}.obj{break-inside:avoid}}
`;

function badge(status: ObjectStatus): string {
  const style = STATUS_STYLE[status];
  return `<span class="badge" style="background:${style.soft};color:${style.text}"><span class="dot" style="background:${style.color}"></span>${style.label}</span>`;
}

/** 보기 좋은 HTML 보고서 */
export function reportHtml(report: CompareReport): string {
  const { meta, counts, objects } = report;
  const total = objects.length;
  const title = t('DB 비교 결과 - {0} ↔ {1}', sideName(meta.sourceLabel, meta.sourceSchema), sideName(meta.targetLabel, meta.targetSchema));
  const tiles = [
    t('<div class="card tile"><div class="label">원천 객체</div><div class="value">{0}</div><div class="sub">{1}</div></div>', report.sourceTotal, escapeHtml(sideName(meta.sourceLabel, meta.sourceSchema))),
    t('<div class="card tile"><div class="label">대상 객체</div><div class="value">{0}</div><div class="sub">{1}</div></div>', report.targetTotal, escapeHtml(sideName(meta.targetLabel, meta.targetSchema))),
    ...STATUS_ORDER.map((status) => {
      const style = STATUS_STYLE[status];
      return `<div class="card tile" style="border-top-color:${style.color}"><div class="label"><span class="dot" style="background:${style.color}"></span>${style.label}</div><div class="value">${counts[status]}</div><div class="sub">${style.desc} · ${percent(counts[status], total)}</div></div>`;
    }),
  ].join('');
  const bar = STATUS_ORDER.filter((status) => counts[status] > 0)
    .map((status) => `<span title="${STATUS_STYLE[status].label} ${counts[status]} (${percent(counts[status], total)})" style="flex:${counts[status]} 1 0;background:${STATUS_STYLE[status].color}"></span>`)
    .join('');
  const legend = STATUS_ORDER.map((status) => `<span><i style="background:${STATUS_STYLE[status].color}"></i> ${STATUS_STYLE[status].label}</span>`).join('');
  const changed = objects.filter((object) => object.status !== 'same');
  const sameNames = objects.filter((object) => object.status === 'same').map((object) => object.name);
  const list = changed.map((object, i) => `<tr><td class="num">${i + 1}</td><td class="name">${escapeHtml(object.name)}</td><td>${badge(object.status)}</td><td>${escapeHtml(object.summary)}</td></tr>`).join('');
  const rowClass = { changed: 'chg', missing: 'miss', extra: 'extra' } as const;
  const details = objects.filter((object) => object.status === 'different').map((object) => {
    const rows = object.rows.map((row) => `<tr><td>${escapeHtml(row.item)}</td><td class="name">${escapeHtml(row.column)}</td><td class="${rowClass[row.kind]}">${escapeHtml(row.source)}</td><td class="${rowClass[row.kind]}">${escapeHtml(row.target)}</td></tr>`).join('');
    const scripts = object.scripts
      ? t('<details><summary>DDL 보기</summary><div class="scripts"><div><div class="muted">원천</div><pre>{0}</pre></div><div><div class="muted">대상</div><pre>{1}</pre></div></div></details>', escapeHtml(object.scripts.source), escapeHtml(object.scripts.target))
      : '';
    return t('<section class="card obj"><div class="head"><span class="name">{0}</span>{1}<span class="summary">{2}</span></div><table><thead><tr><th style="width:18%">항목</th><th style="width:22%">컬럼</th><th>원천</th><th>대상</th></tr></thead><tbody>{3}</tbody></table>{4}</section>', escapeHtml(object.name), badge(object.status), escapeHtml(object.summary), rows, scripts);
  }).join('');
  return [
    '<!DOCTYPE html>',
    '<html lang="ko">',
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${HTML_STYLE}</style></head>`,
    '<body><div class="wrap">',
    t('<header><div><h1>DB 비교 결과</h1><div class="muted">{0} ↔ {1}</div></div><div class="muted">{2}</div></header>', escapeHtml(sideName(meta.sourceLabel, meta.sourceSchema)), escapeHtml(sideName(meta.targetLabel, meta.targetSchema)), formatDate(meta.createdAt)),
    t('<dl class="card meta"><div><dt>원천</dt><dd>{0}</dd></div><div><dt>대상</dt><dd>{1}</dd></div><div><dt>객체 유형</dt><dd>{2}</dd></div><div><dt>대소문자</dt><dd>{3}</dd></div></dl>', escapeHtml(sideName(meta.sourceLabel, meta.sourceSchema)), escapeHtml(sideName(meta.targetLabel, meta.targetSchema)), escapeHtml(meta.objectTypeName), meta.ignoreCase ? t('무시') : t('구분')),
    `<div class="tiles">${tiles}</div>`,
    total > 0 ? `<div class="bar" role="img" aria-label="${STATUS_ORDER.map((status) => `${STATUS_STYLE[status].label} ${counts[status]}`).join(', ')}">${bar}</div><div class="legend">${legend}</div>` : '',
    t('<h2>차이가 있는 객체 <span class="muted">({0})</span></h2>', changed.length),
    changed.length > 0
      ? t('<div class="card" style="overflow:hidden"><table><thead><tr><th class="num">#</th><th>객체명</th><th>결과</th><th>다른 점</th></tr></thead><tbody>{0}</tbody></table></div>', list)
      : `<p class="muted">${total === 0 ? t('비교할 객체가 없습니다.') : t('다른 점이 없습니다. 모든 객체가 같습니다.')}</p>`,
    details ? t('<h2>상세 차이 <span class="muted">({0})</span></h2>{1}', counts.different, details) : '',
    sameNames.length > 0 ? t('<h2>동일한 객체 <span class="muted">({0})</span></h2><div class="card same">{1}</div>', sameNames.length, sameNames.map((name) => `<span>${escapeHtml(name)}</span>`).join('')) : '',
    t('<footer>VarSQL DB 비교 결과</footer>'),
    '</div></body></html>',
  ].join('\n');
}

/* ---------------- Excel ---------------- */

/** Excel 스타일 위치 */
const X = { title: 0, label: 1, value: 2, header: 3, cell: 4, name: 5, changed: 6, missing: 7, extra: 8, muted: 9, different: 10, sourceOnly: 11, targetOnly: 12, same: 13, number: 14 } as const;

const XLSX_STYLES: XlsxStyle[] = [
  { bold: true, size: 15 },
  { bold: true, fill: '#f4f4f5', border: true, color: '#3f3f46' },
  { border: true, wrap: true },
  { bold: true, fill: '#27272a', color: '#ffffff', border: true, valign: 'center' },
  { border: true, wrap: true },
  { border: true, bold: true },
  { border: true, wrap: true, fill: STATUS_STYLE.different.soft },
  { border: true, wrap: true, fill: STATUS_STYLE.sourceOnly.soft },
  { border: true, wrap: true, fill: STATUS_STYLE.targetOnly.soft },
  { color: '#666666' },
  ...STATUS_ORDER.map((status) => ({ border: true, bold: true, fill: STATUS_STYLE[status].soft, color: STATUS_STYLE[status].text, align: 'center' as const })),
  { border: true, align: 'right' },
];

const cell = (v: string | number, s: number): XlsxCell => ({ v, s });

/** Excel 보고서(요약 / 객체 목록 / 상세 차이 세 시트) */
export function reportXlsx(report: CompareReport): Uint8Array {
  const { meta, counts, objects } = report;
  const total = objects.length;
  const summary: XlsxCell[][] = [
    [cell(t('DB 비교 결과'), X.title)],
    [cell(formatDate(meta.createdAt), X.muted)],
    [],
    [cell(t('원천'), X.label), cell(sideName(meta.sourceLabel, meta.sourceSchema), X.value)],
    [cell(t('대상'), X.label), cell(sideName(meta.targetLabel, meta.targetSchema), X.value)],
    [cell(t('객체 유형'), X.label), cell(meta.objectTypeName, X.value)],
    [cell(t('대소문자'), X.label), cell(meta.ignoreCase ? t('무시') : t('구분'), X.value)],
    [],
    [cell(t('구분'), X.header), cell(t('수'), X.header), cell(t('비율'), X.header), cell(t('설명'), X.header)],
    [cell(t('원천 객체'), X.label), cell(report.sourceTotal, X.number), cell('', X.cell), cell(sideName(meta.sourceLabel, meta.sourceSchema), X.cell)],
    [cell(t('대상 객체'), X.label), cell(report.targetTotal, X.number), cell('', X.cell), cell(sideName(meta.targetLabel, meta.targetSchema), X.cell)],
    ...STATUS_ORDER.map((status) => [cell(STATUS_STYLE[status].label, X[status]), cell(counts[status], X.number), cell(percent(counts[status], total), X.number), cell(STATUS_STYLE[status].desc, X.cell)]),
  ];
  const list: XlsxCell[][] = [
    [cell('#', X.header), cell(t('객체명'), X.header), cell(t('결과'), X.header), cell(t('다른 점'), X.header)],
    ...objects.map((object, i) => [cell(i + 1, X.number), cell(object.name, X.name), cell(STATUS_STYLE[object.status].label, X[object.status]), cell(object.summary, X.cell)]),
  ];
  const kindStyle = { changed: X.changed, missing: X.missing, extra: X.extra } as const;
  const detail: XlsxCell[][] = [[cell(t('객체명'), X.header), cell(t('항목'), X.header), cell(t('컬럼'), X.header), cell(t('원천'), X.header), cell(t('대상'), X.header)]];
  objects.filter((object) => object.status === 'different').forEach((object) => {
    object.rows.forEach((row) => detail.push([cell(object.name, X.name), cell(row.item, X.cell), cell(row.column, X.cell), cell(row.source, kindStyle[row.kind]), cell(row.target, kindStyle[row.kind])]));
    if (object.scripts) detail.push([cell(object.name, X.name), cell(t('DDL 원천 / 대상'), X.cell), cell('', X.cell), cell(object.scripts.source, X.changed), cell(object.scripts.target, X.changed)]);
  });
  return buildXlsx([
    { name: t('요약'), rows: summary, cols: [16, 34, 10, 30], merges: ['A1:D1'] },
    { name: t('객체 목록'), rows: list, cols: [6, 36, 14, 60], freezeRows: 1, autoFilter: `A1:D${list.length}` },
    { name: t('상세 차이'), rows: detail, cols: [30, 16, 26, 40, 40], freezeRows: 1, autoFilter: `A1:E${detail.length}` },
  ], XLSX_STYLES);
}
