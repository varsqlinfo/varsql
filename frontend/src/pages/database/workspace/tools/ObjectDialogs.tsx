import type { ColumnInfo } from '../apis';
import type { ImportResult, ImportType, ObjectExportType } from '../apis/tools';
import { Copy, Download, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { NumberField, TextField } from '@/common/components/form/fields';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';
import { createUid } from '@/common/utils/uid';
import { downloadUrl } from '@/http/download';
import { FormAlert } from '@/layouts/AuthLayout';
import { fileDownloadUrl } from '@/pages/user/preferences/apis';
import {
  exportObjectData,
  fetchDbInfo,
  importFiles,
  importSucceeded,
  uploadImportFiles,
} from '../apis/tools';
import { loadObjectColumns } from '../objectMetaCache';

interface DialogProps {
  conuid: string;
  open: boolean;
  onClose: () => void;
}

/** 사용자 템플릿 결과 보기(기존: viewMode 가 editor 가 아니면 복사 창) */
export function TemplateResultDialog({ open, title, value, language, onClose, onInsert }: { open: boolean; title: string; value: string; language: string; onClose: () => void; onInsert?: (text: string) => void }) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      className="max-w-4xl"
      footer={(
        <>
          <Button variant="outline" onClick={() => void copyText(value).then(() => toast.success(t('복사했습니다.')))}>
            <Copy />
            {t('복사')}
          </Button>
          {onInsert && (
            <Button
              onClick={() => {
                onInsert(value);
                onClose();
              }}
            >
              {t('편집기에 넣기')}
            </Button>
          )}
        </>
      )}
    >
      <LazyCodeViewer value={value} language={language} label={title} className="h-[55vh]" />
    </Dialog>
  );
}

const OBJECT_EXPORT_TYPES: { value: ObjectExportType; label: string }[] = [
  { value: 'SQL', label: 'INSERT SQL' },
  { value: 'CSV', label: 'CSV' },
  { value: 'JSON', label: 'JSON' },
  { value: 'XML', label: 'XML' },
  { value: 'EXCEL', label: 'Excel' },
];

/** 테이블 하나 데이터 내보내기(기존 객체 메뉴의 데이터 내보내기) */
export function ObjectDataExportDialog({ conuid, open, onClose, objectName, schema, maxExportCount }: DialogProps & { objectName: string; schema: string; maxExportCount: number }) {
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [checked, setChecked] = useState<string[]>([]);
  const [exportType, setExportType] = useState<ObjectExportType>('SQL');
  const [exportName, setExportName] = useState(objectName);
  const [charset, setCharset] = useState('utf-8');
  const [limit, setLimit] = useState(maxExportCount > 0 ? maxExportCount : 10000);
  const [condition, setCondition] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileId, setFileId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !objectName) return;
    setExportName(objectName);
    setFileId(null);
    setError(null);
    loadObjectColumns(conuid, 'table', objectName, schema)
      .then((list) => {
        setColumns(list);
        setChecked(list.map((column) => column.name));
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, open, objectName, schema]);

  const limitError = limit < 1 || (maxExportCount > 0 && limit > maxExportCount) ? t('1 ~ {0} 사이로 입력하세요.', maxExportCount > 0 ? maxExportCount : '∞') : undefined;

  const run = async () => {
    if (checked.length === 0) {
      setError(t('내보낼 컬럼을 고르세요.'));
      return;
    }
    if (limitError) return;
    setBusy(true);
    setError(null);
    try {
      const id = await exportObjectData(conuid, {
        objectName,
        exportObjectName: exportName.trim() || objectName,
        exportType,
        charset: charset.trim() || 'utf-8',
        limit,
        conditionQuery: condition,
        schema,
        columnInfo: columns.filter((column) => checked.includes(column.name)).map((column) => ({ name: column.name, alias: column.name })),
      }, createUid());
      setFileId(id);
      if (id) downloadUrl(fileDownloadUrl(id));
      else toast.success(t('내보냈습니다. 환경설정 > 내보낸 파일에서 받을 수 있습니다.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t('{0} 데이터 내보내기', objectName)}
      onClose={onClose}
      className="max-w-2xl"
      footer={(
        <Button disabled={busy} onClick={() => void run()}>
          <Download />
          {busy ? t('내보내는 중…') : t('내보내기')}
        </Button>
      )}
    >
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        {fileId && <FormAlert type="success"><a className="underline" href={fileDownloadUrl(fileId)} download>{t('만든 파일 다시 받기')}</a></FormAlert>}
        <div role="radiogroup" aria-label={t('파일 형식')} className="flex flex-wrap gap-4 text-sm">
          {OBJECT_EXPORT_TYPES.map((type) => (
            <label key={type.value} className="flex items-center gap-1.5">
              <input type="radio" name="objectExportType" checked={exportType === type.value} onChange={() => setExportType(type.value)} />
              {type.label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField id="obj-export-name" label={exportType === 'SQL' ? t('INSERT 대상 테이블 이름') : t('파일 이름')} value={exportName} onChange={setExportName} />
          <NumberField id="obj-export-limit" label={t('최대 행')} value={limit} onChange={setLimit} error={limitError} min={1} max={maxExportCount > 0 ? maxExportCount : undefined} />
          <TextField id="obj-export-charset" label={t('문자셋')} value={charset} onChange={setCharset} />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('조건(WHERE 뒤에 붙일 식)')}</span>
          <Textarea rows={2} value={condition} onChange={(e) => setCondition(e.target.value)} className="font-mono text-xs" placeholder={t('예: AND ID > 10')} />
        </label>
        <fieldset className="flex max-h-48 flex-col gap-1 overflow-auto rounded-md border p-2">
          <legend className="px-1 text-sm font-medium">
            {t('컬럼')}
            <button type="button" className="ml-2 text-xs underline" onClick={() => setChecked(checked.length === columns.length ? [] : columns.map((column) => column.name))}>
              {checked.length === columns.length ? t('모두 해제') : t('모두 선택')}
            </button>
          </legend>
          {columns.map((column) => (
            <label key={column.name} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={checked.includes(column.name)} onChange={(e) => setChecked(e.target.checked ? [...checked, column.name] : checked.filter((name) => name !== column.name))} />
              <span className="font-mono">{column.name}</span>
              <span className="text-muted-foreground">{column.typeAndLength ?? column.typeName}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </Dialog>
  );
}

const IMPORT_TYPES: { value: ImportType; label: string; desc: string }[] = [
  { value: 'sql', label: 'SQL', desc: t('SQL 파일을 실행해서 넣습니다.') },
  { value: 'json', label: 'JSON', desc: t('VarSQL 이 내보낸 JSON 파일로 데이터를 넣습니다.') },
  { value: 'xml', label: 'XML', desc: t('VarSQL 이 내보낸 XML 파일로 데이터를 넣습니다.') },
];

/** 파일 가져오기(기존 menu/file/fileImport.jsp). 파일을 올린 뒤 가져오기를 실행한다 */
export function FileImportDialog({ conuid, open, onClose }: DialogProps) {
  const [importType, setImportType] = useState<ImportType>('sql');
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setResults([]);
    setError(null);
  }, [open]);

  const run = async () => {
    if (files.length === 0) {
      setError(t('가져올 파일을 고르세요.'));
      return;
    }
    const wrong = files.find((file) => !file.name.toLowerCase().endsWith(`.${importType}`));
    if (wrong) {
      setError(t('{0}: .{1} 파일만 가져올 수 있습니다.', wrong.name, importType));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const uploaded = await uploadImportFiles(conuid, importType, files);
      setResults(await importFiles(conuid, importType, uploaded.map((file) => file.fileId), createUid()));
      setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t('파일 가져오기')}
      onClose={onClose}
      className="max-w-2xl"
      footer={(
        <Button disabled={busy} onClick={() => void run()}>
          <Upload />
          {busy ? t('가져오는 중…') : t('가져오기')}
        </Button>
      )}
    >
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t('형식')}</legend>
          {IMPORT_TYPES.map((type) => (
            <label key={type.value} className="flex items-start gap-2 text-sm">
              <input type="radio" name="importType" className="mt-1" checked={importType === type.value} onChange={() => setImportType(type.value)} />
              <span>
                <span className="font-medium">{type.label}</span>
                <span className="ml-2 text-xs text-muted-foreground">{type.desc}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('파일')}</span>
          <input ref={inputRef} type="file" multiple accept={`.${importType}`} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="text-sm" />
        </label>
        {results.length > 0 && (
          <ul aria-label={t('가져오기 결과')} className="flex max-h-56 flex-col gap-1 overflow-auto rounded-md border p-2 text-xs">
            {results.map((result) => (
              <li key={result.fileId} className={importSucceeded(result) ? '' : 'text-destructive'}>
                <span className="font-medium">{result.fileName}</span>
                {importSucceeded(result) ? t(' · {0} 건 처리', result.resultCount) : t(' · 실패: {0}', result.message ?? '')}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

/** DB 정보(버전 등) */
export function DbInfoDialog({ conuid, open, onClose, info }: DialogProps & { info: { vname: string; type: string; limitSelectRow: number; maxExportCount: number } }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    fetchDbInfo(conuid).then(setRows).catch((e: Error) => setError(e.message));
  }, [conuid, open]);
  const version = rows.map((row) => Object.values(row).join(' ')).join(', ');
  return (
    <Dialog open={open} title={t('DB 정보')} onClose={onClose}>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">{t('이름')}</dt>
        <dd>{info.vname}</dd>
        <dt className="text-muted-foreground">{t('DB 유형')}</dt>
        <dd>{info.type}</dd>
        <dt className="text-muted-foreground">{t('버전')}</dt>
        <dd>{version || '-'}</dd>
        <dt className="text-muted-foreground">{t('조회 최대 행')}</dt>
        <dd>{info.limitSelectRow}</dd>
        <dt className="text-muted-foreground">{t('내보내기 최대 행')}</dt>
        <dd>{info.maxExportCount}</dd>
      </dl>
    </Dialog>
  );
}
