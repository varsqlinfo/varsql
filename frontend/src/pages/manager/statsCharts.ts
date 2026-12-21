import type { ChartOption } from '@/common/components/chart/EChart';
import type { ChartColors } from '@/common/components/chart/theme';
import { CHART_FONT, escapeHtml } from '@/common/components/chart/theme';
import { t } from '@/common/i18n';

/** 차트 한 막대 */
export interface BarDatum {
  key: string;
  label: string;
  value: number;
}

/** 고른 막대가 있으면 나머지는 흐리게 */
const DIM_OPACITY = 0.4;
/** 막대 두께 상한(px) */
const BAR_MAX = 24;

function tooltip(colors: ChartColors, unit: string): ChartOption['tooltip'] {
  return {
    trigger: 'item',
    backgroundColor: colors.tooltipBg,
    borderColor: colors.tooltipBorder,
    textStyle: { color: colors.ink, fontFamily: CHART_FONT, fontSize: 12 },
    formatter: (params: unknown) => {
      const { name, value } = params as { name: string; value: number };
      return `${escapeHtml(name)}<br/><b>${Number(value).toLocaleString()}</b>${escapeHtml(unit)}`;
    },
  };
}

function barData(data: BarDatum[], colors: ChartColors, selected: string | undefined, label: (datum: BarDatum) => boolean, position: 'top' | 'right') {
  return data.map((datum) => ({
    name: datum.label,
    value: datum.value,
    itemStyle: { color: colors.series, opacity: selected && selected !== datum.key ? DIM_OPACITY : 1 },
    // 값 글자는 데이터 색이 아니라 글자 색
    label: { show: label(datum), position, color: colors.ink, fontFamily: CHART_FONT, fontSize: 11, formatter: () => datum.value.toLocaleString() },
  }));
}

/** 날짜별 실행 수: 세로 막대. 고른 날짜의 막대에만 값을 적는다 */
export function dateColumnOption(data: BarDatum[], colors: ChartColors, selected?: string): ChartOption {
  return {
    animationDuration: 300,
    textStyle: { fontFamily: CHART_FONT },
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: tooltip(colors, t('건')),
    xAxis: {
      type: 'category',
      data: data.map((datum) => datum.label),
      axisLine: { lineStyle: { color: colors.axis } },
      axisTick: { show: false },
      // yyyy-MM-dd → MM-dd
      axisLabel: { color: colors.secondary, hideOverlap: true, formatter: (value: string) => (value.length === 10 ? value.slice(5) : value) },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: colors.secondary },
      splitLine: { lineStyle: { color: colors.grid, width: 1 } },
    },
    series: [{
      type: 'bar',
      barMaxWidth: BAR_MAX,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      data: barData(data, colors, selected, (datum) => datum.key === selected, 'top'),
    }],
  };
}

/** 순위 / 유형: 큰 값이 위로 오는 가로 막대. 막대 끝에 값 */
export function rankBarOption(data: BarDatum[], colors: ChartColors, selected?: string): ChartOption {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  return {
    animationDuration: 300,
    textStyle: { fontFamily: CHART_FONT },
    grid: { left: 8, right: 40, top: 4, bottom: 8, containLabel: true },
    tooltip: tooltip(colors, t('건')),
    xAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: colors.secondary },
      splitLine: { lineStyle: { color: colors.grid, width: 1 } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: sorted.map((datum) => datum.label),
      axisLine: { lineStyle: { color: colors.axis } },
      axisTick: { show: false },
      axisLabel: { color: colors.secondary, width: 110, overflow: 'truncate' },
    },
    series: [{
      type: 'bar',
      barMaxWidth: BAR_MAX,
      itemStyle: { borderRadius: [0, 4, 4, 0] },
      data: barData(sorted, colors, selected, () => true, 'right'),
    }],
  };
}

/** 가로 막대 차트 높이(막대 수에 맞춤) */
export function rankChartHeight(count: number): number {
  return Math.max(160, count * 30 + 40);
}

/** 기간의 모든 날짜를 0 으로 채운다(실행이 없던 날도 축에 보이게). 최대 366일 */
export function fillDays(from: string, to: string, bars: BarDatum[], addDays: (day: string, days: number) => string): BarDatum[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return bars;
  const byDay = new Map(bars.map((bar) => [bar.key, bar]));
  const result: BarDatum[] = [];
  for (let day = from, i = 0; day <= to && i < 366; day = addDays(day, 1), i++) {
    result.push(byDay.get(day) ?? { key: day, label: day, value: 0 });
  }
  // 기간 밖 자료(서버가 더 준 경우)는 버리지 않는다
  bars.forEach((bar) => {
    if (!result.some((item) => item.key === bar.key)) result.push(bar);
  });
  return result.sort((a, b) => a.key.localeCompare(b.key));
}
