import type { PlanNode, PlanResult } from '../apis';
import { ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

/**
 * 실행계획 보기. DB 마다 주는 형태가 달라 있는 것만 보여 준다.
 * - 트리(nodes): 작업 / 객체 / 비용 / 행 수. 비용이 가장 큰 단계와 테이블 전체 읽기를 표시한다
 * - 표(columns + rows): DB 가 준 표 그대로
 * - 원문(text): DB 가 준 글 그대로
 */

export type PlanViewMode = 'tree' | 'table' | 'text';

/** 화면에 그리는 줄 수 / 글 길이 제한. 아주 큰 계획이 화면을 멈추지 않게 한다 */
export const PLAN_MAX_ROWS = 1000;
export const PLAN_MAX_TEXT = 200_000;

function Truncated({ total }: { total: number }) {
  return <p className="m-2 text-xs text-muted-foreground" data-testid="plan-truncated">{t('계획이 커서 앞의 {0}줄만 보여 줍니다(전체 {1}줄).', PLAN_MAX_ROWS, total)}</p>;
}

/** 이 계획에서 볼 수 있는 보기 방식(순서대로 기본) */
export function planViewModes(plan: PlanResult): PlanViewMode[] {
  const modes: PlanViewMode[] = [];
  if ((plan.nodes?.length ?? 0) > 0) modes.push('tree');
  if ((plan.columns?.length ?? 0) > 0) modes.push('table');
  if (plan.text) modes.push('text');
  return modes;
}

export interface PlanRow {
  node: PlanNode;
  /** 트리 경로(펼침 상태의 키) */
  path: string;
  depth: number;
  hasChildren: boolean;
}

/** 트리를 화면 줄로 편다(접은 단계의 아래는 뺀다) */
export function flattenPlan(nodes: PlanNode[], collapsed: ReadonlySet<string> = new Set(), depth = 0, prefix = ''): PlanRow[] {
  return nodes.flatMap((node, index) => {
    const path = `${prefix}${index}`;
    const children = node.children ?? [];
    const row: PlanRow = { node, path, depth, hasChildren: children.length > 0 };
    return collapsed.has(path) ? [row] : [row, ...flattenPlan(children, collapsed, depth + 1, `${path}.`)];
  });
}

export interface PlanSummary {
  /** 단계 수 */
  count: number;
  /** 테이블 전체를 읽는 단계 수 */
  fullScans: number;
  /** 가장 큰 비용(비용을 주지 않는 DB 는 null) */
  maxCost: number | null;
  /** 자기 단계의 비용(하위 단계 비용을 뺀 값)이 가장 큰 단계의 경로 */
  heaviest: string | null;
}

/**
 * 계획 요약. 비용은 보통 하위 단계를 더한 누적값이라 맨 위 단계가 항상 가장 크다.
 * 그래서 "가장 무거운 단계" 는 누적 비용에서 자식들의 누적 비용을 뺀 값으로 고른다.
 */
export function summarizePlan(nodes: PlanNode[]): PlanSummary {
  const rows = flattenPlan(nodes);
  let maxCost: number | null = null;
  let heaviest: string | null = null;
  let heaviestCost = 0;
  rows.forEach((row) => {
    const cost = row.node.cost;
    if (cost == null) return;
    maxCost = maxCost == null ? cost : Math.max(maxCost, cost);
    const own = cost - (row.node.children ?? []).reduce((sum, child) => sum + (child.cost ?? 0), 0);
    if (own > heaviestCost) {
      heaviestCost = own;
      heaviest = row.path;
    }
  });
  return { count: rows.length, fullScans: rows.filter((row) => row.node.fullScan).length, maxCost, heaviest };
}

/** 숫자 표시(정수는 그대로, 소수는 둘째 자리까지) */
export function planNumber(value: number | null | undefined): string {
  if (value == null) return '';
  return Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function PlanTree({ plan }: { plan: PlanResult }) {
  const nodes = plan.nodes ?? [];
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const allRows = useMemo(() => flattenPlan(nodes, collapsed), [nodes, collapsed]);
  const rows = allRows.length > PLAN_MAX_ROWS ? allRows.slice(0, PLAN_MAX_ROWS) : allRows;
  const summary = useMemo(() => summarizePlan(nodes), [nodes]);
  const all = useMemo(() => flattenPlan(nodes), [nodes]);
  // 값이 하나도 없는 열은 숨긴다(DB 마다 주는 값이 다르다)
  const has = (pick: (node: PlanNode) => unknown) => all.some((row) => pick(row.node) != null && pick(row.node) !== '');
  const show = { object: has((node) => node.object), cost: has((node) => node.cost), rows: has((node) => node.rows), actualRows: has((node) => node.actualRows), actualTime: has((node) => node.actualTime), detail: has((node) => node.detail) };
  const toggle = (path: string) => setCollapsed((value) => {
    const next = new Set(value);
    if (!next.delete(path)) next.add(path);
    return next;
  });

  return (
    <>
      <table className="w-full border-collapse text-xs" data-testid="plan-tree">
        <thead className="sticky top-0 z-10 bg-muted text-left">
          <tr>
            <th className="border-b px-2 py-1 font-medium">{t('작업')}</th>
            {show.object && <th className="border-b px-2 py-1 font-medium">{t('객체')}</th>}
            {show.cost && <th className="w-36 border-b px-2 py-1 text-right font-medium">{t('비용')}</th>}
            {show.rows && <th className="border-b px-2 py-1 text-right font-medium">{t('예상 행')}</th>}
            {show.actualRows && <th className="border-b px-2 py-1 text-right font-medium">{t('실제 행')}</th>}
            {show.actualTime && <th className="border-b px-2 py-1 text-right font-medium">{t('시간(ms)')}</th>}
            {show.detail && <th className="border-b px-2 py-1 font-medium">{t('상세')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ node, path, depth, hasChildren }) => {
            const heaviest = summary.heaviest === path;
            const share = summary.maxCost && node.cost != null ? Math.max(0, Math.min(100, (node.cost / summary.maxCost) * 100)) : 0;
            return (
              <tr key={path} className={cn('border-b border-border/60 align-top hover:bg-accent/50', heaviest && 'bg-amber-500/10')} data-heaviest={heaviest || undefined} data-full-scan={node.fullScan || undefined}>
                <td className="px-2 py-1">
                  <div className="flex items-start gap-1" style={{ paddingLeft: depth * 16 }}>
                    {hasChildren
                      ? (
                          <button type="button" className="mt-0.5 shrink-0 rounded hover:bg-accent" onClick={() => toggle(path)} aria-label={collapsed.has(path) ? t('펼치기') : t('접기')} aria-expanded={!collapsed.has(path)}>
                            {collapsed.has(path) ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                          </button>
                        )
                      : <span className="inline-block w-3.5 shrink-0" />}
                    <span className="font-medium">{node.operation}</span>
                    {node.fullScan && (
                      <span className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded bg-destructive/10 px-1 text-destructive" title={t('테이블 전체를 읽습니다. 조건에 맞는 인덱스가 있는지 확인하세요.')}>
                        <TriangleAlert className="size-3" />
                        {t('전체 읽기')}
                      </span>
                    )}
                    {heaviest && <span className="ml-1 shrink-0 rounded bg-amber-500/20 px-1 text-amber-700 dark:text-amber-300" title={t('이 단계 자체의 비용이 가장 큽니다.')}>{t('비용 최대')}</span>}
                  </div>
                </td>
                {show.object && <td className="px-2 py-1 font-mono">{node.object}</td>}
                {show.cost && (
                  <td className="px-2 py-1 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="h-1.5 w-14 shrink-0 overflow-hidden rounded bg-muted" aria-hidden="true">
                        <span className={cn('block h-full', heaviest ? 'bg-amber-500' : 'bg-primary/60')} style={{ width: `${share}%` }} />
                      </span>
                      <span className="tabular-nums">{planNumber(node.cost)}</span>
                    </div>
                  </td>
                )}
                {show.rows && <td className="px-2 py-1 text-right tabular-nums">{planNumber(node.rows)}</td>}
                {show.actualRows && <td className="px-2 py-1 text-right tabular-nums">{planNumber(node.actualRows)}</td>}
                {show.actualTime && <td className="px-2 py-1 text-right tabular-nums">{planNumber(node.actualTime)}</td>}
                {show.detail && <td className="whitespace-pre-wrap break-all px-2 py-1 font-mono text-muted-foreground">{node.detail}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {allRows.length > rows.length && <Truncated total={allRows.length} />}
    </>
  );
}

function PlanTable({ plan }: { plan: PlanResult }) {
  const columns = plan.columns ?? [];
  const all = plan.rows ?? [];
  const rows = all.length > PLAN_MAX_ROWS ? all.slice(0, PLAN_MAX_ROWS) : all;
  return (
    <>
      <table className="border-collapse text-xs" data-testid="plan-table">
        <thead className="sticky top-0 bg-muted text-left">
          <tr>{columns.map((column) => <th key={column} className="whitespace-nowrap border-b px-2 py-1 font-medium">{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
          // 계획 줄은 순서가 식별자다
            <tr key={index} className="border-b border-border/60 align-top hover:bg-accent/50">
              {columns.map((column) => <td key={column} className="whitespace-pre px-2 py-1 font-mono">{row[column] == null ? '' : String(row[column])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {all.length > rows.length && <Truncated total={all.length} />}
    </>
  );
}

const MODE_LABELS: Record<PlanViewMode, string> = { tree: t('트리'), table: t('표'), text: t('원문') };

interface SqlPlanViewProps {
  plans: PlanResult[];
  loading: boolean;
  error: string | null;
  /** 실제 실행 계획(ANALYZE)을 지원하는 DB 인지 */
  analyzeSupported: boolean;
  /** 같은 SQL 로 다시 구한다 */
  onRerun: (analyze: boolean) => void;
}

/** 실행계획 탭 내용 */
export function SqlPlanView({ plans, loading, error, analyzeSupported, onRerun }: SqlPlanViewProps) {
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<PlanViewMode | null>(null);
  // 새 계획이 오면 첫 문장, 기본 보기로
  useEffect(() => {
    setActive(0);
    setMode(null);
  }, [plans]);

  if (loading) return <p className="m-2 text-xs text-muted-foreground">{t('실행계획을 구하는 중…')}</p>;
  if (error) return <pre className="m-2 whitespace-pre-wrap break-all text-xs text-destructive" data-testid="plan-error">{error}</pre>;
  const plan = plans[Math.min(active, plans.length - 1)];
  if (!plan) return <p className="m-2 text-xs text-muted-foreground">{t('SQL 편집기의 실행계획 버튼을 누르면 여기에 계획이 나옵니다.')}</p>;

  const modes = planViewModes(plan);
  const current = mode && modes.includes(mode) ? mode : modes[0];
  const summary = summarizePlan(plan.nodes ?? []);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="plan-view">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b px-1 py-0.5 text-xs">
        {plans.length > 1 && plans.map((item, index) => (
          <button key={index} type="button" className={cn('rounded px-2 py-0.5 hover:bg-accent', index === active && 'bg-accent font-medium')} title={item.sql} onClick={() => setActive(index)}>
            {t('문장 {0}', index + 1)}
          </button>
        ))}
        {plans.length > 1 && <span className="mx-1 h-4 w-px bg-border" />}
        <div role="tablist" aria-label={t('실행계획 보기 방식')} className="flex items-center gap-0.5">
          {modes.map((item) => (
            <button key={item} type="button" role="tab" aria-selected={current === item} className={cn('rounded px-2 py-0.5 hover:bg-accent', current === item && 'bg-primary text-primary-foreground hover:bg-primary')} onClick={() => setMode(item)}>
              {MODE_LABELS[item]}
            </button>
          ))}
        </div>
        <span className="mx-1 h-4 w-px bg-border" />
        <span className="rounded bg-muted px-1.5 py-0.5">{plan.analyze ? t('실제 실행 계획') : t('예상 계획')}</span>
        {summary.fullScans > 0 && (
          <span className="inline-flex items-center gap-1 rounded bg-destructive/10 px-1.5 py-0.5 text-destructive" data-testid="plan-full-scan">
            <TriangleAlert className="size-3" />
            {t('테이블 전체 읽기 {0}곳', summary.fullScans)}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button type="button" className="rounded px-2 py-0.5 hover:bg-accent" onClick={() => onRerun(false)}>{t('예상 계획 다시')}</button>
          {analyzeSupported && (
            <button type="button" className="rounded px-2 py-0.5 hover:bg-accent" title={t('SQL 을 실제로 실행해서 계획을 구합니다. 조회 문장만 됩니다.')} onClick={() => onRerun(true)}>
              {t('실제 실행 계획')}
            </button>
          )}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {current === 'tree' && <PlanTree plan={plan} />}
        {current === 'table' && <PlanTable plan={plan} />}
        {current === 'text' && <pre className="m-2 whitespace-pre font-mono text-xs" data-testid="plan-text">{(plan.text ?? '').length > PLAN_MAX_TEXT ? `${(plan.text ?? '').slice(0, PLAN_MAX_TEXT)}\n…` : plan.text}</pre>}
        {!current && <p className="m-2 text-xs text-muted-foreground">{t('DB 가 돌려준 실행계획이 없습니다.')}</p>}
      </div>
    </div>
  );
}
