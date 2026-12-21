import { describe, expect, it } from 'vitest';
import { DARK_CHART, escapeHtml, LIGHT_CHART } from '@/common/components/chart/theme';
import { cronFieldValidator } from '@/pages/manager/CronBuilderDialog';
import { addDays } from '@/pages/manager/logic';
import { dateColumnOption, fillDays, rankBarOption, rankChartHeight } from '@/pages/manager/statsCharts';

type Item = { name: string; value: number; itemStyle: { color: string; opacity: number }; label: { show: boolean; color: string } };
const items = (option: ReturnType<typeof dateColumnOption>) => (option.series as { data: Item[] }[])[0].data;

describe('SQL 통계 차트 옵션(ECharts)', () => {
  const days = [
    { key: '2026-12-18', label: '2026-12-18', value: 3 },
    { key: '2026-12-19', label: '2026-12-19', value: 10 },
  ];

  it('날짜 막대: 한 색, 고른 날짜만 값 표시, 나머지는 흐리게', () => {
    const data = items(dateColumnOption(days, LIGHT_CHART, '2026-12-19'));
    expect(data.map((item) => item.itemStyle.color)).toEqual([LIGHT_CHART.series, LIGHT_CHART.series]);
    expect(data.map((item) => item.itemStyle.opacity)).toEqual([0.4, 1]);
    expect(data.map((item) => item.label.show)).toEqual([false, true]);
    // 값 글자는 데이터 색이 아니라 글자 색
    expect(data[1].label.color).toBe(LIGHT_CHART.ink);
  });

  it('고른 날짜가 없으면 모두 진하게, 어두운 화면은 어두운 단계 색', () => {
    const data = items(dateColumnOption(days, DARK_CHART));
    expect(data.every((item) => item.itemStyle.opacity === 1 && item.itemStyle.color === DARK_CHART.series)).toBe(true);
  });

  it('순위 막대: 큰 값이 위, 막대 끝에 값', () => {
    const option = rankBarOption([{ key: 'a', label: 'SELECT', value: 2 }, { key: 'b', label: 'INSERT', value: 9 }], LIGHT_CHART);
    expect((option.yAxis as { data: string[]; inverse: boolean }).data).toEqual(['INSERT', 'SELECT']);
    expect((option.yAxis as { inverse: boolean }).inverse).toBe(true);
    expect(items(option).every((item) => item.label.show)).toBe(true);
    expect(rankChartHeight(1)).toBe(160);
    expect(rankChartHeight(10)).toBe(340);
  });

  it('기간의 빈 날짜는 0 으로 채운다', () => {
    const filled = fillDays('2026-12-18', '2026-12-21', [{ key: '2026-12-19', label: '2026-12-19', value: 5 }], addDays);
    expect(filled.map((bar) => [bar.key, bar.value])).toEqual([['2026-12-18', 0], ['2026-12-19', 5], ['2026-12-20', 0], ['2026-12-21', 0]]);
    expect(fillDays('', '2026-12-21', [], addDays)).toEqual([]);
  });

  it('툴팁 값은 HTML escape', () => {
    expect(escapeHtml('<b>x</b>&"\'')).toBe('&lt;b&gt;x&lt;/b&gt;&amp;&quot;&#39;');
  });
});

describe('실행 주기(Quartz cron) 검사', () => {
  it('Quartz 형식이면 통과', () => {
    expect(cronFieldValidator(null, '0 0 3 * * ?')).toBe(true);
    expect(cronFieldValidator(null, '0 30 9 ? * MON-FRI')).toBe(true);
  });

  it('칸 수가 틀리거나 일 / 요일을 함께 지정하면 오류', () => {
    expect(cronFieldValidator(null, '0 0 3 * *')).toHaveProperty('message');
    expect(cronFieldValidator(null, '0 0 3 * * MON')).toHaveProperty('message');
  });
});
