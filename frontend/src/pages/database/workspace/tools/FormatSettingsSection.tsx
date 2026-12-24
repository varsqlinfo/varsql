import type { CommaPosition, FormatSettings, KeywordCase, LogicalOperatorNewline } from './formatSettings';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { formatSql } from '../apis';
import {
  COMMA_POSITIONS,
  DEFAULT_FORMAT_SETTINGS,
  INDENT_SIZES,
  INLINE_WIDTH_RANGE,
  KEYWORD_CASES,
  loadFormatSettings,
  LOGICAL_OPERATOR_NEWLINES,
  normalizeFormatSettings,
  saveFormatSettings,
  STATEMENT_LINES,
} from './formatSettings';

/** 미리 보기에 쓰는 SQL(설정마다 차이가 보이게 쉼표, AND / OR, 괄호, 주석, 두 문장을 넣었다) */
export const FORMAT_SAMPLE_SQL = 'select u.user_id, u.user_name, count(*) as cnt from users u inner join orders o on o.user_id = u.user_id where u.use_yn = \'Y\' and (o.status = \'DONE\' or o.status = \'PAID\') and o.order_dt in (select max(order_dt) from orders where user_id = u.user_id and order_amt > 10000 and cancel_yn = \'N\') group by u.user_id, u.user_name order by cnt desc; -- 사용자 수\nselect count(*) from users;';

function keywordCaseLabel(value: KeywordCase): string {
  if (value === 'UPPER') return t('대문자로');
  if (value === 'LOWER') return t('소문자로');
  return t('입력한 그대로');
}

function commaLabel(value: CommaPosition): string {
  return value === 'LEADING' ? t('줄 앞에 두기') : t('줄 끝에 두기');
}

function logicalLabel(value: LogicalOperatorNewline): string {
  return value === 'AFTER' ? t('줄 끝에 두기') : t('줄 앞에 두기');
}

function isSame(a: FormatSettings, b: FormatSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 폼의 체크 값(값 하나짜리 checkbox 는 'Y' 또는 빈 값, 배열일 수도 있다) */
function isChecked(value: unknown): boolean {
  return Array.isArray(value) ? value.includes('Y') : value === 'Y' || value === true;
}

/** 한 줄 최대 길이 입력이 범위 안의 정수인지 */
export function isValidInlineWidth(value: unknown): boolean {
  const text = String(value ?? '').trim();
  return /^\d+$/.test(text) && Number(text) >= INLINE_WIDTH_RANGE.min && Number(text) <= INLINE_WIDTH_RANGE.max;
}

/** 설정 → 폼 값 */
export function toFormatFormValues(value: FormatSettings): Record<string, unknown> {
  return {
    keywordCase: value.keywordCase,
    indent: value.useTabs ? 'tab' : String(value.indentSize),
    commaPosition: value.commaPosition,
    logicalOperatorNewline: value.logicalOperatorNewline,
    maxInlineWidth: String(value.maxInlineWidth),
    linesBetweenStatements: String(value.linesBetweenStatements),
    keepComments: value.keepComments ? 'Y' : '',
  };
}

/** 폼 값 → 설정. 한 줄 최대 길이가 틀리면 fallback 의 값을 쓴다 */
export function fromFormatFormValues(values: Record<string, unknown>, fallback: FormatSettings): FormatSettings {
  const useTabs = values.indent === 'tab';
  return normalizeFormatSettings({
    keywordCase: values.keywordCase,
    // 탭으로 바꿔도 전에 고른 칸 수는 남겨 둔다
    indentSize: useTabs ? fallback.indentSize : Number(values.indent),
    useTabs,
    commaPosition: values.commaPosition,
    logicalOperatorNewline: values.logicalOperatorNewline,
    maxInlineWidth: isValidInlineWidth(values.maxInlineWidth) ? Number(values.maxInlineWidth) : fallback.maxInlineWidth,
    linesBetweenStatements: Number(values.linesBetweenStatements),
    keepComments: isChecked(values.keepComments),
  });
}

/** 라이브러리가 넣는 "선택" 빈 항목을 뺀다(모든 선택 칸에 값이 있어야 한다) */
const NO_EMPTY_OPTION = { disableDefaultOption: true };

/** SQL 포맷 설정 폼 필드 */
export function formatFormFields(): FormFieldDef[] {
  const dropdown = (name: string, label: string, list: { label: string; value: string }[], description?: string) =>
    ({ name, label, renderType: 'dropdown', rendererOptions: NO_EMPTY_OPTION, description, listItem: { list } });
  return [
    dropdown('keywordCase', t('키워드 대소문자'), KEYWORD_CASES.map((item) => ({ label: keywordCaseLabel(item), value: item }))),
    dropdown('indent', t('들여쓰기'), [...INDENT_SIZES.map((item) => ({ label: t('공백 {0}칸', item), value: String(item) })), { label: t('탭 문자'), value: 'tab' }]),
    dropdown('commaPosition', t('쉼표 위치'), COMMA_POSITIONS.map((item) => ({ label: commaLabel(item), value: item }))),
    dropdown('logicalOperatorNewline', t('AND / OR 위치'), LOGICAL_OPERATOR_NEWLINES.map((item) => ({ label: logicalLabel(item), value: item }))),
    {
      name: 'maxInlineWidth',
      label: t('한 줄 최대 길이(글자)'),
      renderType: 'number',
      required: true,
      rule: { minimum: INLINE_WIDTH_RANGE.min, maximum: INLINE_WIDTH_RANGE.max },
      description: t('괄호 안 내용이 이 길이보다 짧으면 줄을 나누지 않습니다.'),
    },
    dropdown('linesBetweenStatements', t('SQL 문 사이 빈 줄'), STATEMENT_LINES.map((item) => ({ label: t('{0}줄', item), value: String(item) }))),
    { name: 'keepComments', label: t('주석 유지'), renderType: 'checkbox', listItem: { list: [{ label: t('사용'), value: 'Y' }] }, description: t('끄면 포맷할 때 주석이 지워집니다.') },
  ] as FormFieldDef[];
}

/** 설정 > SQL 포맷 설정: 편집기의 SQL 포맷(Shift+Alt+F) 결과 모양. 값은 VTPREFERENCES(main.sqlformat.setting)에 저장한다 */
export function FormatSettingsSection({ conuid, onDirtyChange }: { conuid: string; onDirtyChange: (dirty: boolean) => void }) {
  const formRef = useRef<DaraFormHandle>(null);
  const [saved, setSaved] = useState<FormatSettings | null>(null);
  // 폼의 현재 값(미리 보기, 바뀜 표시)
  const [values, setValues] = useState<Record<string, unknown>>(() => toFormatFormValues(DEFAULT_FORMAT_SETTINGS));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadFormatSettings(conuid).then((value) => {
      if (!active) return;
      setSaved(value);
      setValues(toFormatFormValues(value));
    });
    return () => {
      active = false;
    };
  }, [conuid]);

  const fields = useMemo(() => formatFormFields(), []);
  const widthValid = isValidInlineWidth(values.maxInlineWidth);
  const current = fromFormatFormValues(values, saved ?? DEFAULT_FORMAT_SETTINGS);
  const currentKey = JSON.stringify(current);
  const dirty = saved !== null && (!isSame(current, saved) || !widthValid);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  // 미리 보기: 값을 바꾸다 잠깐 멈췄을 때 서버 포맷터로 예제 SQL 을 포맷한다(늦게 온 이전 결과는 버린다)
  useEffect(() => {
    if (saved === null) return undefined;
    let alive = true;
    const timer = window.setTimeout(() => {
      formatSql(conuid, FORMAT_SAMPLE_SQL, JSON.parse(currentKey) as FormatSettings)
        .then((text) => {
          if (!alive) return;
          setPreview(text);
          setPreviewError(null);
        })
        .catch((e: unknown) => alive && setPreviewError((e as Error).message));
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [conuid, currentKey, saved === null]);

  const save = async (value: FormatSettings, message: string) => {
    setBusy(true);
    try {
      const next = await saveFormatSettings(conuid, value);
      setSaved(next);
      setValues(toFormatFormValues(next));
      formRef.current?.setValues(toFormatFormValues(next));
      setError(null);
      toast.success(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    // 폼 검증(한 줄 최대 길이 범위)에 걸리면 오류가 입력 칸 아래에 보인다
    const checked = formRef.current?.validate<Record<string, unknown>>();
    if (!checked || !isValidInlineWidth(checked.maxInlineWidth) || !saved) return;
    void save(fromFormatFormValues(checked, saved), t('SQL 포맷 설정을 저장했습니다. 다음 SQL 포맷부터 적용됩니다.'));
  };

  if (saved === null) return <LoadingView compact className="py-6" />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto pr-1">
        <DaraFormView
          ref={formRef}
          fields={fields}
          initialValues={values}
          position="left-left"
          labelWidth="200px"
          onSubmit={apply}
          onChange={setValues}
          aria-label={t('SQL 포맷 설정')}
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">{t('미리 보기')}</span>
          {previewError
            ? <FormAlert type="error">{previewError}</FormAlert>
            : <pre aria-label={t('미리 보기')} className="overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs" style={{ tabSize: 4 }}>{preview}</pre>}
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t pt-2">
        <Button variant="outline" disabled={busy} onClick={() => void save({ ...DEFAULT_FORMAT_SETTINGS }, t('SQL 포맷 설정을 기본값으로 되돌렸습니다.'))}>{t('기본값으로')}</Button>
        <Button disabled={busy || !dirty} onClick={apply}>{t('적용')}</Button>
      </div>
    </div>
  );
}
