import type { ErdDiagram, ErdJson } from '@daracl/diagram';
import type { ErdSaveInfo } from '../apis/tools';
import type { ErdDoc } from './erd/erdModel';
import { Download, ExternalLink, History, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { choiceDialog, confirmDialog } from '@/common/components/ConfirmDialog';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { openWindow } from '@/common/utils/popup';
import { ApiError, ResultCode } from '@/http/api-result';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchErdInfo, fetchErdRelations, fetchSavedErd, fetchTablesWithColumns, saveErd } from '../apis/tools';
import { ErdHistoryDialog } from './erd/ErdHistoryDialog';
import { erdMessages } from './erd/erdMessages';
import { mergeMissingTables, parseErdDoc, withSchema } from './erd/erdModel';
import '@daracl/diagram/style.css';

/** ERD 새 창 주소. schema 가 있으면 그 스키마를 연다 */
export function erdWindowUrl(conuid: string, schema?: string): string {
  const params = new URLSearchParams({ conuid });
  if (schema) params.set('schema', schema);
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/database/erd?${params.toString()}`;
}

/** ERD 새 창 열기 */
export function openErdWindow(conuid: string, schema?: string) {
  openWindow(erdWindowUrl(conuid, schema), { width: 1600 });
}

interface ErdViewProps {
  conuid: string;
  /** 처음 보여 줄 스키마(없으면 현재 스키마) */
  initialSchema?: string;
  /** 새창 보기 버튼(새 창 화면에서는 숨긴다) */
  newWindow?: boolean;
  /** 저장하지 않은 수정이 생기거나 없어질 때 */
  onDirtyChange?: (dirty: boolean) => void;
}

/** 지금 그림이 어디서 왔는지: 저장한 값(VTERD) / DB 메타 정보 */
type Source = 'saved' | 'db';

/**
 * ERD 화면(대화상자와 새 창이 같이 쓴다). 그림은 @daracl/diagram(D3) 이 맡는다.
 * - 저장한 ERD(VTERD)가 있으면 그것을, 없으면 DB 의 테이블 / 관계(FK)를 그린다.
 * - 수정 모드: 테이블 / 컬럼 / 관계선 편집, 크기 바꾸기. 저장하면 VTERD 에 들어가고 바뀌기 전 값은 이력(VTERD_HISTORY)으로 남는다.
 * - VTERD 는 접속 db 하나에 한 줄이라 스키마별 ERD 를 한 값에 묶어 저장한다(erd/erdModel.ts).
 * - 테이블 / 컬럼 찾기는 다이어그램의 찾기(도구 모음 입력란, Ctrl+F)를 쓴다.
 * - FK 가 없는 DB 는 "이름으로 관계 추정"으로 컬럼 이름이 같은 PK 를 관계로 본다(DB 에서 읽을 때만).
 */
export function ErdView({ conuid, initialSchema, newWindow = true, onDirtyChange }: ErdViewProps) {
  const [schemas, setSchemas] = useState<string[]>([]);
  const [schema, setSchema] = useState('');
  const [doc, setDoc] = useState<ErdDoc | null>(null);
  const [saved, setSaved] = useState<ErdSaveInfo | null>(null);
  const [source, setSource] = useState<Source>('db');
  const [infer, setInfer] = useState(false);
  const [editable, setEditable] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tableNames, setTableNames] = useState<string[]>([]);
  const [relationCount, setRelationCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  /** 모두 접힌 상태인지(접기 / 펴기 버튼 하나로 오간다) */
  const [allCollapsed, setAllCollapsed] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const erdRef = useRef<ErdDiagram | null>(null);
  /** 그리는 동안(setTables / loadJSON)의 change 는 수정으로 치지 않는다 */
  const drawing = useRef(false);
  /** 그리기 요청 순번(늦게 온 이전 스키마의 응답을 버린다) */
  const drawSeq = useRef(0);
  /** 마지막으로 본 테이블 위치(이동 여부 판단) */
  const lastPositions = useRef('');
  const dark = useDarkMode();

  // 부모가 매번 새 함수를 넘겨도 다이어그램을 다시 만들지 않게 ref 로 둔다
  const dirtyListener = useRef(onDirtyChange);
  dirtyListener.current = onDirtyChange;
  const markDirty = useCallback((value: boolean) => {
    setDirty(value);
    dirtyListener.current?.(value);
  }, []);

  /** 그림에서 테이블 이름 / 관계 수를 다시 읽는다 */
  const syncCounts = useCallback(() => {
    const erd = erdRef.current;
    if (!erd) return;
    const tables = erd.getTables();
    setTableNames(tables.map((table) => table.name));
    // 테이블을 하나씩 접거나 펴도 버튼 글자가 맞게 따라간다
    setAllCollapsed(tables.length > 0 && erd.getCollapsed().length >= tables.length);
    setRelationCount(erd.getRelations().length);
  }, []);

  // 스키마 목록
  useEffect(() => {
    fetchErdInfo(conuid)
      .then((info) => {
        const wanted = (info.schemaList ?? []).find((name) => name === initialSchema);
        const selected = wanted || info.currentSchemaName || info.schemaList?.[0] || '';
        // 스키마 목록을 주지 않는 DB(H2 등)도 지금 스키마는 선택 상자에 보이게 한다
        setSchemas(selected && !(info.schemaList ?? []).includes(selected) ? [selected, ...(info.schemaList ?? [])] : info.schemaList ?? []);
        setSchema(selected);
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, initialSchema]);

  // 저장한 ERD
  useEffect(() => {
    setDoc(null);
    fetchSavedErd(conuid)
      .then((value) => {
        setSaved(value);
        setDoc(parseErdDoc(value?.erdVal));
      })
      .catch((e: Error) => {
        setError(e.message);
        setDoc(parseErdDoc(null));
      });
  }, [conuid]);

  // 다이어그램 만들기(처음 열 때만 모듈을 불러온다)
  useEffect(() => {
    let disposed = false;
    void import('@daracl/diagram').then(({ ErdDiagram: Erd }) => {
      if (disposed || !hostRef.current) return;
      const erd = new Erd(hostRef.current, {
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        messages: erdMessages(),
        // 테이블 / 컬럼 찾기는 다이어그램의 찾기(도구 모음 입력란, Ctrl+F)를 쓴다
        searchable: true,
      });
      const changed = () => {
        if (drawing.current) return;
        lastPositions.current = JSON.stringify(erd.toJSON().positions);
        markDirty(true);
        syncCounts();
      };
      erd.on('change', changed);
      // 테이블 이동은 change 로 오지 않고, nodeMoveEnd 는 클릭만 해도 온다: 위치가 정말 달라졌을 때만 수정으로 본다
      erd.on('nodeMoveEnd', () => {
        if (drawing.current) return;
        const positions = JSON.stringify(erd.toJSON().positions);
        if (positions === lastPositions.current) return;
        lastPositions.current = positions;
        markDirty(true);
      });
      erdRef.current = erd;
      setReady(true);
    }).catch((e: Error) => setError(e.message));
    return () => {
      disposed = true;
      erdRef.current?.destroy();
      erdRef.current = null;
      setReady(false);
    };
  }, [markDirty, syncCounts]);

  /** 그리기 공통: 그리는 동안의 change 를 막고, 끝나면 개수 / 수정 이력을 맞춘다 */
  const draw = useCallback((action: (erd: ErdDiagram) => void, nextSource: Source, nextDirty: boolean) => {
    const erd = erdRef.current;
    if (!erd) return;
    drawing.current = true;
    try {
      action(erd);
      erd.clearHistory();
      lastPositions.current = JSON.stringify(erd.toJSON().positions);
    } finally {
      drawing.current = false;
    }
    setSource(nextSource);
    markDirty(nextDirty);
    syncCounts();
  }, [markDirty, syncCounts]);

  /**
   * DB 의 테이블 / 관계를 읽어 그린다.
   * keepLayout 이면 지금 그림의 위치 / 접힘을 이름이 같은 테이블에 그대로 쓴다(다시 불러오기).
   */
  const drawFromDb = useCallback((targetSchema: string, inferRelations: boolean, keepLayout: boolean, nextDirty: boolean) => {
    const seq = drawSeq.current += 1;
    setLoading(true);
    setError(null);
    Promise.all([fetchTablesWithColumns(conuid, targetSchema), fetchErdRelations(conuid, targetSchema)])
      .then(([tables, relations]) => {
        if (seq !== drawSeq.current) return;
        draw((erd) => {
          const layout = keepLayout ? erd.toJSON() : null;
          erd.setTables(tables as never, relations, { inferRelations, ...(layout ? { positions: layout.positions, collapsed: layout.collapsed } : {}) });
        }, 'db', nextDirty);
      })
      .catch((e: Error) => {
        if (seq === drawSeq.current) setError(e.message);
      })
      .finally(() => {
        if (seq === drawSeq.current) setLoading(false);
      });
  }, [conuid, draw]);

  // 스키마를 고르면: 저장한 값이 있으면 그것을, 없으면 DB 에서
  useEffect(() => {
    if (!ready || !schema || !doc) return;
    const json = doc.schemas[schema];
    if (json) {
      drawSeq.current += 1;
      setLoading(false);
      draw((erd) => erd.loadJSON(json), 'saved', false);
    } else {
      drawFromDb(schema, infer, false, false);
    }
    // 저장 뒤(doc 변경)나 추정 옵션 변경에는 다시 그리지 않는다(그건 아래 핸들러가 다룬다): 그리기는 스키마를 고를 때만
  }, [ready, schema, doc === null]);

  useEffect(() => {
    if (ready) erdRef.current?.setTheme(dark ? 'dark' : 'light');
  }, [ready, dark]);

  // 새 창에서 저장하지 않고 닫으려 할 때
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const confirmDiscard = async (message: string) => !dirty || confirmDialog({ title: t('저장하지 않은 수정'), message, confirmLabel: t('계속'), destructive: true });

  const changeSchema = async (next: string) => {
    if (next === schema) return;
    if (!await confirmDiscard(t('저장하지 않은 수정이 있습니다. 스키마를 바꾸면 사라집니다. 계속할까요?'))) return;
    setSchema(next);
  };

  const toggleInfer = (value: boolean) => {
    setInfer(value);
    if (source === 'db' && schema) drawFromDb(schema, value, true, dirty);
  };

  const toggleEditable = (value: boolean) => {
    setEditable(value);
    erdRef.current?.setEditable(value);
    erdRef.current?.setResizable(value);
  };

  /** DB 에서 다시 불러오기: 테이블 / 컬럼 / 관계는 DB 값으로, 위치는 지금 그림대로 */
  const reloadFromDb = async () => {
    if (!schema) return;
    if (source === 'saved' || dirty) {
      const choice = await choiceDialog({
        title: t('DB 에서 다시 불러오기'),
        message: t('테이블 / 컬럼 / 관계를 DB 의 지금 내용으로 바꿉니다(위치는 그대로). 직접 고친 내용은 사라집니다.\n"없는 테이블만 넣기"는 지금 ERD 는 그대로 두고 ERD 에 없는 테이블만 더합니다.'),
        confirmLabel: t('다시 불러오기'),
        secondaryLabel: t('없는 테이블만 넣기'),
      });
      if (choice === 'cancel') return;
      if (choice === 'secondary') {
        addMissingFromDb(schema);
        return;
      }
    }
    drawFromDb(schema, infer, true, saved !== null);
  };

  /** 없는 테이블만 넣기: 지금 ERD 는 그대로 두고, DB 에는 있는데 ERD 에 없는 테이블(과 그 테이블의 FK)만 더한다 */
  const addMissingFromDb = (targetSchema: string) => {
    const seq = drawSeq.current += 1;
    setLoading(true);
    setError(null);
    Promise.all([fetchTablesWithColumns(conuid, targetSchema), fetchErdRelations(conuid, targetSchema)])
      .then(([tables, relations]) => {
        const erd = erdRef.current;
        if (seq !== drawSeq.current || !erd) return;
        const current = erd.toJSON();
        const merged = mergeMissingTables(current, tables as never, relations);
        if (merged.added.length === 0) {
          toast.info(t('ERD 에 없는 테이블이 없습니다.'));
          return;
        }
        draw(() => erd.setTables(merged.tables, merged.relations, { inferRelations: false, positions: merged.positions, collapsed: current.collapsed, fit: false }), source, true);
        erd.focusTable(merged.added[0]);
        toast.success(t('테이블 {0} 개를 더했습니다.', merged.added.length));
      })
      .catch((e: Error) => {
        if (seq === drawSeq.current) setError(e.message);
      })
      .finally(() => {
        if (seq === drawSeq.current) setLoading(false);
      });
  };

  /** 저장: 지금 스키마의 ERD 만 바꿔 넣는다. 그 사이 다른 사람이 저장했으면 물어보고 최신 값 위에 넣는다 */
  const save = async () => {
    const erd = erdRef.current;
    if (!erd || !doc || !schema) return;
    const json = erd.toJSON();
    setSaving(true);
    try {
      let nextDoc = withSchema(doc, schema, json);
      let version: number;
      try {
        version = await saveErd(conuid, JSON.stringify(nextDoc), saved?.version ?? 0);
      } catch (e) {
        if (!(e instanceof ApiError) || e.resultCode !== ResultCode.DUPLICATES) throw e;
        if (!await confirmDialog({ title: t('다른 사용자가 먼저 저장했습니다'), message: t('읽어 온 뒤로 다른 사용자가 ERD 를 저장했습니다. 그 내용 위에 지금 스키마({0})를 저장할까요? 덮어쓴 내용은 이력에 남습니다.', schema), confirmLabel: t('저장') })) return;
        const latest = await fetchSavedErd(conuid);
        nextDoc = withSchema(parseErdDoc(latest?.erdVal), schema, json);
        version = await saveErd(conuid, JSON.stringify(nextDoc), latest?.version ?? 0);
      }
      setDoc(nextDoc);
      setSource('saved');
      markDirty(false);
      erd.clearHistory();
      setSaved((await fetchSavedErd(conuid).catch(() => null)) ?? { version });
      toast.success(t('저장했습니다. (버전 {0})', version));
    } catch (e) {
      toast.error((e as Error).message || t('저장하지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  };

  /** 이력의 버전을 화면에 불러온다(저장은 따로) */
  const restore = (json: ErdJson, version: number) => {
    draw((erd) => erd.loadJSON(json), 'saved', true);
    setHistoryOpen(false);
    toast.info(t('버전 {0} 을 화면에 불러왔습니다. 저장을 눌러야 반영됩니다.', version));
  };

  /** 모두 접기 / 모두 펴기(버튼 하나) */
  const toggleCollapsed = () => {
    const next = !allCollapsed;
    erdRef.current?.setAllCollapsed(next);
    setAllCollapsed(next);
  };

  /** 이미지 내려받기: 화면 배율과 상관없이 전체 그림 */
  const download = (extension: 'png' | 'svg') => {
    const erd = erdRef.current;
    if (!erd) return;
    erd.download(`erd-${schema || 'schema'}.${extension}`).catch(() => toast.error(t('이미지를 만들지 못했습니다.')));
  };

  const drawn = ready && tableNames.length > 0;
  const savedText = saved
    ? t('저장 버전 {0} · {1} · {2}', saved.version, saved.updName ?? saved.updId ?? '', saved.updDt ?? '')
    : t('저장한 ERD 없음');

  return (
    <div className="flex h-full min-h-[30rem] flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs">
          {t('스키마')}
          <Select aria-label={t('스키마')} value={schema} onChange={(e) => void changeSchema(e.target.value)} className="w-48">
            {schemas.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </label>
        <label
          className="flex items-center gap-1.5 text-xs"
          title={source === 'saved' ? t('저장한 ERD 를 보는 중에는 쓰지 않습니다. DB 에서 다시 불러오면 적용됩니다.') : t('FK 가 없는 DB 용: 다른 테이블의 PK 와 이름이 같은 컬럼을 관계로 봅니다.')}
        >
          <input type="checkbox" checked={infer} disabled={source === 'saved'} onChange={(e) => toggleInfer(e.target.checked)} />
          {t('이름으로 관계 추정')}
        </label>
        <Button size="sm" variant="ghost" aria-pressed={allCollapsed} onClick={toggleCollapsed}>{allCollapsed ? t('모두 펴기') : t('모두 접기')}</Button>
        <Button size="sm" variant="outline" disabled={!drawn} onClick={() => download('png')} title={t('전체 ERD 를 PNG 이미지로 내려받습니다.')}>
          <Download />
          {t('이미지 다운로드')}
        </Button>
        <Button size="sm" variant="ghost" disabled={!drawn} onClick={() => download('svg')} title={t('전체 ERD 를 SVG 로 내려받습니다.')}>SVG</Button>
        {newWindow && (
          <Button size="sm" variant="outline" onClick={() => openErdWindow(conuid, schema)}>
            <ExternalLink />
            {t('새창보기')}
          </Button>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <span className="ml-auto text-xs text-muted-foreground" role="status">
          {loading ? t('불러오는 중…') : ready ? t('테이블 {0} 개, 관계 {1} 개', tableNames.length, relationCount) : ''}
          {!loading && ready && ` · ${source === 'saved' ? savedText : t('DB 에서 읽은 내용')}`}
          {dirty && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">{t('수정됨(저장 안 함)')}</span>}
        </span>
        <label className="flex items-center gap-1.5 text-xs" title={t('테이블 / 컬럼 / 관계선을 고치고 테이블 크기를 바꿉니다.')}>
          <input type="checkbox" checked={editable} disabled={!ready} onChange={(e) => toggleEditable(e.target.checked)} />
          {t('수정 모드')}
        </label>
        <Button size="sm" disabled={!ready || !doc || !schema || saving || (!dirty && source === 'saved')} onClick={() => void save()} title={t('지금 스키마의 ERD 를 저장합니다. 바뀌기 전 내용은 이력에 남습니다.')}>
          <Save />
          {t('저장')}
        </Button>
        <Button size="sm" variant="outline" disabled={!ready || !schema || loading} onClick={() => void reloadFromDb()} title={t('테이블 / 컬럼 / 관계를 DB 의 지금 내용으로 다시 읽습니다. 위치는 그대로 둡니다.')}>
          <RefreshCw />
          {t('DB 에서 다시 불러오기')}
        </Button>
        <Button size="sm" variant="outline" disabled={!ready || !doc || !schema} onClick={() => setHistoryOpen(true)} title={t('저장 이력을 보고 버전끼리 비교합니다.')}>
          <History />
          {t('이력 비교')}
        </Button>
      </div>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div ref={hostRef} data-testid="erd-canvas" className="min-h-0 flex-1 rounded-md border" />
      {historyOpen && doc && (
        <ErdHistoryDialog
          conuid={conuid}
          schema={schema}
          open
          onClose={() => setHistoryOpen(false)}
          current={() => erdRef.current?.toJSON() ?? null}
          saved={saved ? { version: saved.version, json: doc.schemas[schema] ?? null } : null}
          onRestore={restore}
        />
      )}
    </div>
  );
}

/** ERD 보기(도구 > 유틸리티) */
export function ErdDialog({ conuid, open, onClose }: { conuid: string; open: boolean; onClose: () => void }) {
  const dirty = useRef(false);
  const close = async () => {
    if (dirty.current && !await confirmDialog({ title: t('저장하지 않은 수정'), message: t('저장하지 않은 수정이 있습니다. 닫으면 사라집니다. 닫을까요?'), confirmLabel: t('닫기'), destructive: true })) return;
    dirty.current = false;
    onClose();
  };
  return (
    <Dialog open={open} title={t('ERD 보기')} onClose={() => void close()} className="h-[90vh] max-w-7xl">
      {open && (
        <ErdView
          conuid={conuid}
          onDirtyChange={(value) => {
            dirty.current = value;
          }}
        />
      )}
    </Dialog>
  );
}
