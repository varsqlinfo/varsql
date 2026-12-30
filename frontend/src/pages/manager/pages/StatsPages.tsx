import type { GridFieldOption } from '@daracl/grid-react';
import type { ReactNode } from 'react';
import type { ExecutingRequest, SqlLog, SqlStat } from '../apis';
import type { BarDatum } from '../statsCharts';
import type { GridButton } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { ChartColumn, Search, Table2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { EChart } from '@/common/components/chart/EChart';
import { chartColors } from '@/common/components/chart/theme';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { formatDateTime } from '@/common/utils/format';
import { FormAlert } from '@/layouts/AuthLayout';
import { cancelExecuting, fetchDateStats, fetchDayStats, fetchExecuting, fetchSqlLogs, fetchStatsPeriod, fetchUserRank } from '../apis';
import { DatabaseSelect, useDatabaseOptions } from '../components';
import { addDays, statDay, validPeriod } from '../logic';
import { dateColumnOption, fillDays, rankBarOption, rankChartHeight } from '../statsCharts';

const DATE_TABLE = [{ name: 'label', label: t('날짜'), width: 140 }, { name: 'value', label: t('실행 수'), width: 100, align: 'right' as const }];
const TYPE_TABLE = [{ name: 'label', label: t('명령 유형'), width: 140 }, { name: 'value', label: t('실행 수'), width: 100, align: 'right' as const }];
const USER_TABLE = [{ name: 'label', label: t('사용자'), width: 140 }, { name: 'value', label: t('실행 수'), width: 100, align: 'right' as const }];

/** 차트 카드: 차트와 표 보기(값 전체를 글자로 읽을 수 있게)를 바꿔 본다 */
function ChartCard({ title, summary, bars, tableFields, empty, onSelect, children }: {
  title: string;
  summary?: string;
  bars: BarDatum[];
  tableFields: GridFieldOption[];
  empty: string;
  onSelect?: (datum: BarDatum) => void;
  children: ReactNode;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2 rounded-md border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {summary && <span className="text-xs text-muted-foreground">{summary}</span>}
        {bars.length > 0 && (
          <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" aria-pressed={view === 'table'} onClick={() => setView((value) => (value === 'chart' ? 'table' : 'chart'))}>
            {view === 'chart' ? <Table2 /> : <ChartColumn />}
            {view === 'chart' ? t('표로 보기') : t('차트로 보기')}
          </Button>
        )}
      </div>
      {bars.length === 0
        ? <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">{empty}</p>
        : view === 'chart'
          ? children
          : <ListGrid<BarDatum> label={t('{0} 표', title)} fields={tableFields} items={bars} rowIdField="key" rowHeight={ADMIN_ROW_HEIGHT} height={260} onRowClick={onSelect} rowClickFields={['label']} />}
    </section>
  );
}

const RANGES = [
  { value: '7', label: t('1주') },
  { value: '30', label: t('1개월') },
  { value: '90', label: t('분기') },
  { value: '365', label: t('1년') },
];

/** SQL 통계(기존 log/sqlLogStat.jsp): 날짜별 → 명령 유형별 → 사용자 순위 */
export function SqlStatsPage() {
  const { databases } = useDatabaseOptions();
  const [vconnid, setVconnid] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dates, setDates] = useState<SqlStat[]>([]);
  const [day, setDay] = useState('');
  const [types, setTypes] = useState<SqlStat[]>([]);
  const [commandType, setCommandType] = useState('');
  const [ranks, setRanks] = useState<SqlStat[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState({ from: '', to: '' });

  useEffect(() => {
    fetchStatsPeriod().then((period) => {
      setFrom(period.startDate);
      setTo(period.currentDate);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!vconnid && databases.length > 0) setVconnid(databases[0].vconnid);
  }, [databases, vconnid]);

  const selectType = useCallback(async (db: string, target: string, type: string) => {
    setCommandType(type);
    setRanks(target ? await fetchUserRank(db, target, type) : []);
  }, []);

  const selectDay = useCallback(async (db: string, target: string) => {
    setDay(target);
    setTypes(target ? await fetchDayStats(db, target) : []);
    await selectType(db, target, '');
  }, [selectType]);

  const search = useCallback(async () => {
    if (!vconnid) return;
    const invalid = validPeriod(from, to);
    setError(invalid);
    if (invalid) return;
    setLoading(true);
    try {
      const list = await fetchDateStats(vconnid, from, to);
      setSearched({ from, to });
      setDates(list);
      await selectDay(vconnid, list.length > 0 ? statDay(list[list.length - 1]) : '');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [vconnid, from, to, selectDay]);

  // DB 나 기본 기간이 정해지면 바로 조회
  const searchRef = useRef(search);
  searchRef.current = search;
  const ready = Boolean(vconnid && from && to);
  useEffect(() => {
    if (ready) void searchRef.current();
  }, [vconnid, ready]);

  const colors = chartColors(useDarkMode());
  // 조회한 기간으로 날짜를 채운다(조회 후 기간 입력만 바꿔도 다시 그리지 않게 조회 기간을 기억)
  const dateBars = useMemo<BarDatum[]>(() => fillDays(searched.from, searched.to, dates.map((stat) => ({ key: statDay(stat), label: statDay(stat), value: Number(stat.yCol ?? 0) })), addDays), [dates, searched]);
  const typeBars = useMemo<BarDatum[]>(() => types.map((stat) => ({ key: stat.xCol ?? '', label: stat.xCol || t('(없음)'), value: Number(stat.yCol ?? 0) })), [types]);
  const rankBars = useMemo<BarDatum[]>(() => ranks.map((stat, index) => ({ key: `${stat.xCol}-${index}`, label: stat.xCol || '-', value: Number(stat.yCol ?? 0) })), [ranks]);
  const total = dateBars.reduce((sum, bar) => sum + bar.value, 0);
  const dateOption = useMemo(() => dateColumnOption(dateBars, colors, day), [dateBars, colors, day]);
  const typeOption = useMemo(() => rankBarOption(typeBars, colors, commandType || undefined), [typeBars, colors, commandType]);
  const rankOption = useMemo(() => rankBarOption(rankBars, colors), [rankBars, colors]);

  return (
    <section>
      <PageHeader title={t('SQL 통계')} description={t('DB 별로 날짜마다 실행한 SQL 수, 하루의 명령 유형, 사용자 순위를 봅니다.')} />
      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <DatabaseSelect id="stat-db" databases={databases} value={vconnid} onChange={setVconnid} />
        <label className="flex items-center gap-1.5 text-sm">
          <span className="font-medium">{t('기간')}</span>
          <Input type="date" aria-label={t('시작일')} value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </label>
        <span aria-hidden="true">~</span>
        <Input type="date" aria-label={t('종료일')} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        <Select aria-label={t('빠른 기간')} value="" onChange={(e) => e.target.value && setFrom(addDays(to, -Number(e.target.value)))} className="w-28">
          <option value="">{t('기간 선택')}</option>
          {RANGES.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
        </Select>
        <Button type="submit" size="sm" disabled={!vconnid || loading}>
          <Search />
          {t('조회')}
        </Button>
      </form>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div className="flex flex-col gap-5">
        <ChartCard
          title={t('날짜별 실행 수')}
          summary={dateBars.length > 0 ? t('{0} ~ {1} · 합계 {2}건 · 막대를 누르면 그날의 명령 유형과 사용자 순위를 봅니다', searched.from, searched.to, total.toLocaleString()) : undefined}
          bars={dateBars}
          tableFields={DATE_TABLE}
          empty={t('기간 안에 실행한 SQL 이 없습니다.')}
          onSelect={(datum) => void selectDay(vconnid, datum.key)}
        >
          <EChart
            aria-label={t('날짜별 실행 수 막대 차트. {0}일, 합계 {1}건{2}', dateBars.length, total, day ? t(', 선택한 날짜 {0}', day) : '')}
            option={dateOption}
            height={260}
            onClick={({ dataIndex }) => dateBars[dataIndex] && void selectDay(vconnid, dateBars[dataIndex].key)}
          />
        </ChartCard>
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard
            title={day ? t('{0} 명령 유형', day) : t('명령 유형')}
            summary={typeBars.length > 0 ? t('막대를 누르면 그 유형의 사용자 순위를 봅니다') : undefined}
            bars={typeBars}
            tableFields={TYPE_TABLE}
            empty={t('날짜를 고르세요.')}
            onSelect={(datum) => void selectType(vconnid, day, datum.key === commandType ? '' : datum.key)}
          >
            <EChart
              aria-label={t('{0} 명령 유형별 실행 수 가로 막대 차트. {1}', day, typeBars.map((bar) => t('{0} {1}건', bar.label, bar.value)).join(', '))}
              option={typeOption}
              height={rankChartHeight(typeBars.length)}
              onClick={({ name }) => {
                const datum = typeBars.find((bar) => bar.label === name);
                if (datum) void selectType(vconnid, day, datum.key === commandType ? '' : datum.key);
              }}
            />
          </ChartCard>
          <ChartCard title={t('사용자 순위{0}', commandType ? ` · ${commandType}` : '')} bars={rankBars} tableFields={USER_TABLE} empty={t('자료가 없습니다.')}>
            <EChart
              aria-label={t('사용자별 실행 수 가로 막대 차트. {0}', rankBars.map((bar) => t('{0} {1}건', bar.label, bar.value)).join(', '))}
              option={rankOption}
              height={rankChartHeight(rankBars.length)}
            />
          </ChartCard>
        </div>
      </div>
    </section>
  );
}

const LOG_FIELDS = [
  { name: 'logSql', label: 'SQL', width: 260 },
  { name: 'uid', label: t('아이디'), width: 80 },
  { name: 'startText', label: t('시작'), width: 130 },
  { name: 'delayTime', label: 'ms', width: 56, align: 'right' as const },
  { name: 'resultText', label: t('결과'), width: 48, align: 'center' as const, cellClassName: statusCell({ 성공: 'good', 실패: 'critical' }) },
];

type GridLog = SqlLog & { uid: string; startText: string; resultText: string };

/** SQL 로그(기존 log/sqlLogHistory.jsp): 왼쪽 목록, 오른쪽 상세 */
export function SqlLogsPage() {
  const { databases } = useDatabaseOptions();
  const [vconnid, setVconnid] = useState('');
  const [detail, setDetail] = useState<SqlLog | null>(null);

  useEffect(() => {
    if (!vconnid && databases.length > 0) setVconnid(databases[0].vconnid);
  }, [databases, vconnid]);

  // DB 를 바꾸면 상세를 비운다
  useEffect(() => setDetail(null), [vconnid]);

  const load = async (query: PageQuery) => {
    if (!vconnid) return { list: [], pagination: null };
    const result = await fetchSqlLogs(vconnid, query);
    return { ...result, list: result.list.map((item) => ({ ...item, uid: item.regInfo?.uid ?? '', startText: formatDateTime(item.startTime), resultText: item.errorLog ? t('실패') : t('성공') })) };
  };

  return (
    <section>
      <PageHeader title={t('SQL 로그')} description={t('사용자가 실행한 SQL 이력입니다. 줄을 고르면 오른쪽에 SQL 전체와 오류를 보여 줍니다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ListGrid<GridLog>
          label={t('SQL 로그')}
          fields={LOG_FIELDS}
          load={load}
          deps={[vconnid]}
          dropdowns={[{ name: 'vconnid', label: 'DB', width: 160, options: databases.map((db) => ({ label: db.vname, value: db.vconnid })), value: vconnid, onChange: setVconnid }]}
          searchPlaceholder={t('SQL / 아이디 / IP')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          pageSizes={[ADMIN_PAGE_SIZE, 50, 100]}
          rowIdField="historyId"
          height={adminGridHeight({ scrollX: true })}
          onRowClick={setDetail}
          rowClickFields={['logSql']}
        />
        <section aria-label={t('SQL 로그 상세')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          {detail
            ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{t('SQL 로그 상세')}</h2>
                    <span className={cn('rounded px-1.5 py-0.5 text-xs', detail.errorLog ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground')}>{detail.errorLog ? t('실패') : t('성공')}</span>
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">{t('사용자')}</dt>
                    <dd>{[detail.regInfo?.uname, detail.regInfo?.uid && `(${detail.regInfo.uid})`].filter(Boolean).join(' ') || '-'}</dd>
                    <dt className="text-muted-foreground">IP</dt>
                    <dd>{detail.usrIp || '-'}</dd>
                    <dt className="text-muted-foreground">{t('시작 / 종료')}</dt>
                    <dd className="tabular-nums">{`${formatDateTime(detail.startTime)} ~ ${formatDateTime(detail.endTime)}`}</dd>
                    <dt className="text-muted-foreground">{t('실행 시간')}</dt>
                    <dd className="tabular-nums">{`${detail.delayTime.toLocaleString()}ms`}</dd>
                  </dl>
                  <LazyCodeViewer label={t('실행한 SQL')} value={detail.logSql ?? ''} language="sql" className="h-80 rounded border" />
                  {detail.errorLog && (
                    <div className="flex flex-col gap-1">
                      <h3 className="text-sm font-medium text-destructive">{t('오류')}</h3>
                      <pre className="max-h-60 overflow-auto rounded bg-destructive/10 p-3 text-xs whitespace-pre-wrap text-destructive">{detail.errorLog}</pre>
                    </div>
                  )}
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('왼쪽 목록에서 로그를 고르세요.')}</p>}
        </section>
      </div>
    </section>
  );
}

const REFRESH_SECONDS = [5, 10, 15, 20, 30, 60];

const EXECUTING_FIELDS = [
  { name: 'reqUid', label: t('요청'), width: 140 },
  { name: 'threadId', label: 'Thread', width: 70 },
  { name: 'ip', label: 'IP', width: 110 },
  { name: 'startText', label: t('시작'), width: 140 },
  { name: 'sqlText', label: 'SQL', width: 360 },
  { name: 'cancel', label: t('취소'), width: 60, renderer: { type: 'button' } },
];

/** 실행 중인 SQL(기존 log/sqlExecuteStat.jsp): 자동 새로 고침과 취소 */
export function ExecutingPage() {
  const [items, setItems] = useState<ExecutingRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(5);
  const [running, setRunning] = useState(true);
  const [remain, setRemain] = useState(5);

  const load = useCallback(async () => {
    try {
      setItems(await fetchExecuting());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!running) return undefined;
    setRemain(seconds);
    const timer = window.setInterval(() => {
      setRemain((value) => {
        if (value <= 1) {
          void load();
          return seconds;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, seconds, load]);

  const cancel = async (reqUid: string) => {
    const all = reqUid === 'all';
    if (all && items.length === 0) {
      toast.info(t('실행 중인 SQL 이 없습니다.'));
      return;
    }
    if (!await confirmDialog({ title: t('실행 취소'), message: all ? t('실행 중인 SQL 을 모두 취소할까요?') : t('이 SQL 실행을 취소할까요?'), confirmLabel: t('취소 실행'), destructive: true })) return;
    try {
      await cancelExecuting(reqUid);
      toast.success(t('취소를 요청했습니다.'));
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  // 1초마다 다시 그려지므로 grid 값은 목록이 바뀔 때만 새로 만든다
  const gridItems = useMemo(() => items.map((item) => ({
    ...item,
    startText: formatDateTime(item.startTime as string),
    sqlText: (item.executeStatements ?? []).map((stmt) => stmt.sql).filter(Boolean).join(' ; '),
    cancel: t('취소'),
  })), [items]);

  const buttons: GridButton[] = [
    { name: 'toggle', label: running ? t('멈춤') : t('시작'), icon: running ? 'pause' : 'start', onClick: () => setRunning((value) => !value) },
    { name: 'refresh', label: t('새로 고침'), icon: 'refresh', onClick: () => void load() },
    { name: 'cancelAll', label: t('모두 취소'), icon: 'terminate', className: 'dg-danger', onClick: () => void cancel('all') },
  ];

  return (
    <section>
      <PageHeader title={t('실행 중인 SQL')} description={t('지금 실행 중인 SQL 을 보고 취소합니다.')} actions={<span className="text-xs text-muted-foreground" aria-live="off">{running ? t('{0}초 뒤 새로 고침', remain) : t('자동 새로 고침 멈춤')}</span>} />
      {error && <FormAlert type="error">{error}</FormAlert>}
      <ListGrid
        label={t('실행 중인 SQL')}
        fields={EXECUTING_FIELDS}
        items={gridItems}
        dropdowns={[{ name: 'seconds', label: t('간격'), width: 90, options: REFRESH_SECONDS.map((value) => ({ label: t('{0}초', value), value: String(value) })), value: String(seconds), onChange: (value) => setSeconds(Number(value)) }]}
        buttons={buttons}
        rowHeight={ADMIN_ROW_HEIGHT}
        rowIdField="reqUid"
        onCellButton={(_name, item: ExecutingRequest) => void cancel(item.reqUid)}
      />
    </section>
  );
}
