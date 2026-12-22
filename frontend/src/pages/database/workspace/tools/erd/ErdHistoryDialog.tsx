import type { ErdDiagram, ErdJson } from '@daracl/diagram';
import type { ErdHistory } from '../../apis/tools';
import type { ErdDiff } from './erdModel';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchErdHistories, fetchErdHistory } from '../../apis/tools';
import { erdMessages } from './erdMessages';
import { diffErd, parseErdDoc } from './erdModel';

/** 비교 대상: 지금 화면 / 저장된 최신 값 / 이력 번호 */
type Target = 'screen' | 'saved' | number;

interface Props {
  conuid: string;
  schema: string;
  open: boolean;
  onClose: () => void;
  /** 지금 화면의 ERD */
  current: () => ErdJson | null;
  /** 저장된 최신 값(VTERD). 없으면 null */
  saved: { version: number; json: ErdJson | null } | null;
  /** 고른 버전을 화면에 불러온다(저장은 사용자가 따로 한다) */
  onRestore: (json: ErdJson, version: number) => void;
}

const PREVIEW_REMOVED = '#fca5a5';
const PREVIEW_CHANGED = '#fcd34d';

/** 미리보기에 차이를 색으로 표시한다: 대상에 없는 테이블(삭제됨) / 바뀐 테이블 */
function markPreview(json: ErdJson, diff: ErdDiff): ErdJson {
  const changed = new Set(diff.changedTables.map((table) => table.name));
  const removed = new Set(diff.removedTables);
  return {
    ...json,
    tables: json.tables.map((table) => (removed.has(table.name) ? { ...table, headerColor: PREVIEW_REMOVED } : changed.has(table.name) ? { ...table, headerColor: PREVIEW_CHANGED } : table)),
  };
}

const FIELD_LABEL = { type: () => t('유형'), pk: () => 'PK', notNull: () => 'NOT NULL', comment: () => t('설명') };

function Section({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold">
        <span className={`mr-1.5 inline-block size-2 rounded-full ${tone}`} aria-hidden="true" />
        {title}
        {' '}
        (
        {items.length}
        )
      </h4>
      <ul className="ml-4 list-disc text-xs text-muted-foreground">
        {items.map((item) => <li key={item} className="break-all">{item}</li>)}
      </ul>
    </div>
  );
}

/** 비교 결과(기준 → 대상) */
export function ErdDiffView({ diff }: { diff: ErdDiff }) {
  if (diff.same) {
    return (
      <p className="text-xs text-muted-foreground">
        {diff.layoutChanges > 0 ? t('테이블 / 컬럼 / 관계는 같습니다. 배치만 {0} 곳 다릅니다.', diff.layoutChanges) : t('차이가 없습니다.')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-testid="erd-diff">
      <Section title={t('추가된 테이블')} items={diff.addedTables} tone="bg-green-400" />
      <Section title={t('삭제된 테이블')} items={diff.removedTables} tone="bg-red-400" />
      {diff.changedTables.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold">
            <span className="mr-1.5 inline-block size-2 rounded-full bg-amber-400" aria-hidden="true" />
            {t('바뀐 테이블')}
            {' '}
            (
            {diff.changedTables.length}
            )
          </h4>
          <ul className="ml-4 list-disc text-xs text-muted-foreground">
            {diff.changedTables.map((table) => (
              <li key={table.name} className="break-all">
                <span className="font-medium text-foreground">{table.name}</span>
                <ul className="ml-4 list-[circle]">
                  {table.remarks && <li>{t('설명: {0} → {1}', table.remarks.before || '-', table.remarks.after || '-')}</li>}
                  {table.addedColumns.length > 0 && <li>{t('추가된 컬럼: {0}', table.addedColumns.join(', '))}</li>}
                  {table.removedColumns.length > 0 && <li>{t('삭제된 컬럼: {0}', table.removedColumns.join(', '))}</li>}
                  {table.changedColumns.map((column) => (
                    <li key={column.name}>
                      {column.name}
                      {': '}
                      {column.fields.map((field) => `${FIELD_LABEL[field.field]()} ${field.before || '-'} → ${field.after || '-'}`).join(', ')}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Section title={t('추가된 관계')} items={diff.addedRelations} tone="bg-green-400" />
      <Section title={t('삭제된 관계')} items={diff.removedRelations} tone="bg-red-400" />
      <Section title={t('모양이 바뀐 관계')} items={diff.changedRelations} tone="bg-amber-400" />
      {diff.layoutChanges > 0 && <p className="text-xs text-muted-foreground">{t('그 밖에 배치가 {0} 곳 다릅니다.', diff.layoutChanges)}</p>}
    </div>
  );
}

/**
 * ERD 이력(VTERD_HISTORY): 버전을 고르면 그 버전의 그림과, 비교 대상(지금 화면 / 저장된 최신 값 / 다른 버전)과의 차이를 보여 준다.
 * 차이는 "고른 버전 → 비교 대상" 방향이다(그 버전 뒤로 무엇이 바뀌었는지).
 */
export function ErdHistoryDialog({ conuid, schema, open, onClose, current, saved, onRestore }: Props) {
  const [histories, setHistories] = useState<ErdHistory[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<Target>('screen');
  const [docs, setDocs] = useState<Record<number, ErdJson | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<ErdDiagram | null>(null);
  const [screenJson] = useState(() => current());

  // 이력 목록(더 보기로 이어 붙인다)
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchErdHistories(conuid, { page, pageSize: 30, searchValue: '' })
      .then((result) => {
        setHistories((prev) => (page === 1 ? result.list : [...prev, ...result.list]));
        setTotal(result.pagination?.totalCount ?? result.list.length);
        if (page === 1 && result.list.length > 0) setSelected((prev) => prev ?? result.list[0].histSeq);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [conuid, open, page]);

  // 고른 버전 / 비교할 버전의 ERD 값
  const need = useMemo(() => [selected, typeof target === 'number' ? target : null].filter((seq): seq is number => seq !== null && !(seq in docs)), [selected, target, docs]);
  useEffect(() => {
    if (need.length === 0) return;
    let cancelled = false;
    Promise.all(need.map((seq) => fetchErdHistory(conuid, seq).then((history) => [seq, parseErdDoc(history.erdVal).schemas[schema] ?? null] as const)))
      .then((loaded) => {
        if (!cancelled) setDocs((prev) => ({ ...prev, ...Object.fromEntries(loaded) }));
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [conuid, schema, need]);

  const selectedJson = selected !== null && selected in docs ? docs[selected] : undefined;
  const targetJson = target === 'screen' ? screenJson : target === 'saved' ? saved?.json ?? null : target in docs ? docs[target] : undefined;
  const diff = useMemo(() => (selectedJson === undefined || targetJson === undefined ? null : diffErd(selectedJson, targetJson)), [selectedJson, targetJson]);

  // 고른 버전의 그림(보기 전용). 비교 대상에 없는 테이블은 빨강, 바뀐 테이블은 노랑
  useEffect(() => {
    if (!open || !selectedJson || !diff) return undefined;
    let disposed = false;
    void import('@daracl/diagram').then(({ ErdDiagram: Erd }) => {
      if (disposed || !hostRef.current) return;
      const erd = new Erd(hostRef.current, { theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light', messages: erdMessages(), searchable: true });
      erd.loadJSON(markPreview(selectedJson, diff));
      previewRef.current = erd;
    }).catch((e: Error) => setError(e.message));
    return () => {
      disposed = true;
      previewRef.current?.destroy();
      previewRef.current = null;
    };
  }, [open, selectedJson, diff]);

  const version = (seq: number | null) => histories.find((item) => item.histSeq === seq)?.version;
  const targetLabel = target === 'screen' ? t('지금 화면') : target === 'saved' ? t('저장된 최신 버전(v{0})', saved?.version ?? '-') : `v${version(target) ?? '-'}`;

  return (
    <Dialog open={open} title={t('ERD 이력 비교')} onClose={onClose} className="h-[88vh] max-w-7xl">
      <div className="flex h-full min-h-[28rem] gap-3">
        <div className="flex w-64 shrink-0 flex-col gap-2">
          <h3 className="text-sm font-medium">{t('저장 이력')}</h3>
          {histories.length === 0 && !loading && <p className="text-xs text-muted-foreground">{t('이력이 없습니다. 저장할 때마다 바뀌기 전 내용이 이력으로 남습니다.')}</p>}
          <ul role="listbox" aria-label={t('저장 이력')} className="min-h-0 flex-1 overflow-auto rounded-md border">
            {histories.map((item) => (
              <li key={item.histSeq} role="option" aria-selected={selected === item.histSeq}>
                <button
                  type="button"
                  className={`flex w-full flex-col items-start gap-0.5 border-b px-2 py-1.5 text-left text-xs hover:bg-accent ${selected === item.histSeq ? 'bg-accent font-medium' : ''}`}
                  onClick={() => setSelected(item.histSeq)}
                >
                  <span>{`v${item.version}`}</span>
                  <span className="text-muted-foreground">{`${item.updDt ?? ''} · ${item.updName ?? item.updId ?? ''}`}</span>
                </button>
              </li>
            ))}
          </ul>
          {histories.length < total && <Button size="sm" variant="outline" disabled={loading} onClick={() => setPage((prev) => prev + 1)}>{t('더 보기')}</Button>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {error && <FormAlert type="error">{error}</FormAlert>}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs">
              {t('비교 대상')}
              <Select
                aria-label={t('비교 대상')}
                className="w-56"
                value={String(target)}
                onChange={(e) => setTarget(e.target.value === 'screen' || e.target.value === 'saved' ? e.target.value : Number(e.target.value))}
              >
                <option value="screen">{t('지금 화면')}</option>
                {saved && <option value="saved">{t('저장된 최신 버전(v{0})', saved.version)}</option>}
                {histories.filter((item) => item.histSeq !== selected).map((item) => <option key={item.histSeq} value={item.histSeq}>{`v${item.version} (${item.updDt ?? ''})`}</option>)}
              </Select>
            </label>
            {selected !== null && <span className="text-xs text-muted-foreground" role="status">{`v${version(selected) ?? '-'} → ${targetLabel}`}</span>}
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              disabled={!selectedJson}
              title={t('이 버전을 화면에 불러옵니다. 저장을 눌러야 반영됩니다.')}
              onClick={() => {
                if (selectedJson && selected !== null) onRestore(selectedJson, version(selected) ?? 0);
              }}
            >
              {t('이 버전을 화면에 불러오기')}
            </Button>
          </div>
          {selected !== null && selectedJson === null && <p className="text-xs text-muted-foreground">{t('이 버전에는 스키마 {0} 의 ERD 가 없습니다.', schema)}</p>}
          <div className="max-h-56 shrink-0 overflow-auto rounded-md border p-2" aria-label={t('차이')}>
            {diff ? <ErdDiffView diff={diff} /> : <p className="text-xs text-muted-foreground">{selected === null ? t('왼쪽에서 버전을 고르세요.') : t('불러오는 중…')}</p>}
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{t('고른 버전의 그림')}</span>
            <span>
              <span className="mr-1 inline-block size-2 rounded-full" style={{ background: PREVIEW_REMOVED }} aria-hidden="true" />
              {t('비교 대상에 없는 테이블')}
            </span>
            <span>
              <span className="mr-1 inline-block size-2 rounded-full" style={{ background: PREVIEW_CHANGED }} aria-hidden="true" />
              {t('바뀐 테이블')}
            </span>
          </div>
          <div ref={hostRef} data-testid="erd-history-canvas" className="min-h-0 flex-1 rounded-md border" />
        </div>
      </div>
    </Dialog>
  );
}
