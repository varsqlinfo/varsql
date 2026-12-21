/**
 * 차트 색(dataviz 기본 팔레트). 한 계열 차트는 1번 색(파랑)만 쓰고,
 * 어두운 화면은 같은 색상의 어두운 화면용 단계를 쓴다(자동 반전 아님).
 */
export interface ChartColors {
  series: string;
  ink: string;
  secondary: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
}

export const LIGHT_CHART: ChartColors = {
  series: '#257de0',
  ink: '#191919',
  secondary: '#666666',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  tooltipBg: '#ffffff',
  tooltipBorder: 'rgba(11,11,11,0.10)',
};

export const DARK_CHART: ChartColors = {
  series: '#338ced',
  ink: '#efefef',
  secondary: '#9c9c9c',
  grid: '#303030',
  axis: '#474747',
  tooltipBg: '#191919',
  tooltipBorder: 'rgba(255,255,255,0.10)',
};

export function chartColors(dark: boolean): ChartColors {
  return dark ? DARK_CHART : LIGHT_CHART;
}

export const CHART_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** 툴팁 HTML 에 넣는 값(DB 에서 온 이름 등)은 escape 한다 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[ch]!);
}
