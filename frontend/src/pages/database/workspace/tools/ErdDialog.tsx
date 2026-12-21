import type { ErdDiagram } from '@daracl/diagram';
import type { ForeignKeyRow, NamedItem } from '../apis/tools';
import { Download, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchErdInfo, fetchErdRelations, fetchTablesWithColumns } from '../apis/tools';
import '@daracl/diagram/style.css';

interface ErdData {
  schema: string;
  tables: NamedItem[];
  relations: ForeignKeyRow[];
}

/** ERD 새 창 주소. schema 가 있으면 그 스키마를 연다 */
export function erdWindowUrl(conuid: string, schema?: string): string {
  const params = new URLSearchParams({ conuid });
  if (schema) params.set('schema', schema);
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/database/erd?${params.toString()}`;
}

/** ERD 새 창 열기 */
export function openErdWindow(conuid: string, schema?: string) {
  window.open(erdWindowUrl(conuid, schema), '_blank', 'noopener');
}

interface ErdViewProps {
  conuid: string;
  /** 처음 보여 줄 스키마(없으면 현재 스키마) */
  initialSchema?: string;
  /** 새창 보기 버튼(새 창 화면에서는 숨긴다) */
  newWindow?: boolean;
}

/**
 * ERD 화면(대화상자와 새 창이 같이 쓴다). 스키마를 고르면 그 스키마의 테이블과 관계(FK)를 그린다.
 * 그림은 @daracl/diagram(D3) 이 맡는다: 휠 확대 / 축소, 배경 끌어 이동, 테이블 끌어 옮기기, 테이블 누르면 관계 강조.
 * FK 가 없는 DB 는 "이름으로 관계 추정"으로 컬럼 이름이 같은 PK 를 관계로 본다.
 */
export function ErdView({ conuid, initialSchema, newWindow = true }: ErdViewProps) {
  const open = true;
  const [schemas, setSchemas] = useState<string[]>([]);
  const [schema, setSchema] = useState('');
  const [data, setData] = useState<ErdData | null>(null);
  const [infer, setInfer] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [relationCount, setRelationCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const erdRef = useRef<ErdDiagram | null>(null);
  const dark = useDarkMode();

  // 스키마 목록
  useEffect(() => {
    if (!open) return;
    fetchErdInfo(conuid)
      .then((info) => {
        setSchemas(info.schemaList ?? []);
        const wanted = (info.schemaList ?? []).find((name) => name === initialSchema);
        setSchema(wanted || info.currentSchemaName || info.schemaList?.[0] || '');
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, open, initialSchema]);

  // 스키마의 테이블(컬럼 포함)과 관계
  useEffect(() => {
    if (!open || !schema) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchTablesWithColumns(conuid, schema), fetchErdRelations(conuid, schema)])
      .then(([tables, relations]) => {
        if (!cancelled) setData({ schema, tables, relations });
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [conuid, open, schema]);

  // 다이어그램 만들기(처음 열 때만 모듈을 불러온다)
  useEffect(() => {
    if (!open) return undefined;
    let disposed = false;
    void import('@daracl/diagram').then(({ ErdDiagram: Erd }) => {
      if (disposed || !hostRef.current) return;
      erdRef.current = new Erd(hostRef.current, {
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        messages: { zoomIn: t('확대'), zoomOut: t('축소'), fit: t('화면에 맞춤'), layout: t('자동 배치') },
      });
      setReady(true);
    }).catch((e: Error) => setError(e.message));
    return () => {
      disposed = true;
      erdRef.current?.destroy();
      erdRef.current = null;
      setReady(false);
    };
  }, [open]);

  // 그리기
  useEffect(() => {
    const erd = erdRef.current;
    if (!ready || !erd || !data) return;
    erd.setTables(data.tables as never, data.relations, { inferRelations: infer });
    setRelationCount(erd.getRelations().length);
  }, [ready, data, infer]);

  useEffect(() => {
    if (ready) erdRef.current?.setTheme(dark ? 'dark' : 'light');
  }, [ready, dark]);

  /** 테이블 찾기: 이름이 같거나 포함하는 첫 테이블을 가운데로 */
  const focusTable = () => {
    const text = keyword.trim().toUpperCase();
    if (!text || !data) return;
    const found = data.tables.find((table) => table.name.toUpperCase() === text) ?? data.tables.find((table) => table.name.toUpperCase().includes(text));
    if (found) erdRef.current?.focusTable(found.name);
  };

  /** 이미지 내려받기: 화면 배율과 상관없이 전체 그림 */
  const download = (extension: 'png' | 'svg') => {
    const erd = erdRef.current;
    if (!erd || !data) return;
    erd.download(`erd-${data.schema || 'schema'}.${extension}`).catch(() => toast.error(t('이미지를 만들지 못했습니다.')));
  };

  return (
    <div className="flex h-full min-h-[30rem] flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs">
          {t('스키마')}
          <Select aria-label={t('스키마')} value={schema} onChange={(e) => setSchema(e.target.value)} className="w-48">
            {schemas.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </label>
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            focusTable();
          }}
        >
          <Input aria-label={t('테이블 찾기')} placeholder={t('테이블 찾기')} list="erd-table-names" value={keyword} onChange={(e) => setKeyword(e.target.value)} className="h-8 w-48" />
          <datalist id="erd-table-names">
            {(data?.tables ?? []).map((table) => <option key={table.name} value={table.name} />)}
          </datalist>
          <Button type="submit" size="sm" variant="outline">{t('찾기')}</Button>
        </form>
        <label className="flex items-center gap-1.5 text-xs" title={t('FK 가 없는 DB 용: 다른 테이블의 PK 와 이름이 같은 컬럼을 관계로 봅니다.')}>
          <input type="checkbox" checked={infer} onChange={(e) => setInfer(e.target.checked)} />
          {t('이름으로 관계 추정')}
        </label>
        <Button size="sm" variant="ghost" onClick={() => erdRef.current?.setAllCollapsed(true)}>{t('모두 접기')}</Button>
        <Button size="sm" variant="ghost" onClick={() => erdRef.current?.setAllCollapsed(false)}>{t('모두 펴기')}</Button>
        <Button size="sm" variant="outline" disabled={!ready || !data?.tables.length} onClick={() => download('png')} title={t('전체 ERD 를 PNG 이미지로 내려받습니다.')}>
          <Download />
          {t('이미지 다운로드')}
        </Button>
        <Button size="sm" variant="ghost" disabled={!ready || !data?.tables.length} onClick={() => download('svg')} title={t('전체 ERD 를 SVG 로 내려받습니다.')}>SVG</Button>
        {newWindow && (
          <Button size="sm" variant="outline" onClick={() => openErdWindow(conuid, schema)}>
            <ExternalLink />
            {t('새창보기')}
          </Button>
        )}
        <span className="ml-auto text-xs text-muted-foreground" role="status">
          {loading ? t('불러오는 중…') : data ? t('테이블 {0} 개, 관계 {1} 개', data.tables.length, relationCount) : ''}
        </span>
      </div>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div ref={hostRef} data-testid="erd-canvas" className="min-h-0 flex-1 rounded-md border" />
    </div>
  );
}

/** ERD 보기(도구 > 유틸리티) */
export function ErdDialog({ conuid, open, onClose }: { conuid: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title={t('ERD 보기')} onClose={onClose} className="h-[90vh] max-w-7xl">
      {open && <ErdView conuid={conuid} />}
    </Dialog>
  );
}
