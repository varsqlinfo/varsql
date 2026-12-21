import type { BarSeriesOption } from 'echarts/charts';
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components';
import type { ComposeOption, ECharts } from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { cn } from '@/common/utils/cn';

// 쓰는 것만 등록(번들 크기)
use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

export type ChartOption = ComposeOption<BarSeriesOption | GridComponentOption | TooltipComponentOption>;

export interface ChartClick {
  name: string;
  dataIndex: number;
  value: unknown;
}

interface EChartProps {
  option: ChartOption;
  /** 막대 등을 눌렀을 때 */
  onClick?: (params: ChartClick) => void;
  height: number;
  /** 스크린 리더용 요약(표 보기로 값 전체를 제공한다) */
  'aria-label': string;
  className?: string;
}

/** Apache ECharts React 래퍼. 크기가 바뀌면 다시 맞춘다 */
export function EChart({ option, onClick, height, 'aria-label': ariaLabel, className }: EChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ECharts | null>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const chart = init(host, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    chart.on('click', (params) => clickRef.current?.({ name: String(params.name ?? ''), dataIndex: params.dataIndex ?? -1, value: params.value }));
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(host);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={hostRef} role="img" aria-label={ariaLabel} className={cn('w-full', onClick && 'cursor-pointer', className)} style={{ height }} />;
}
