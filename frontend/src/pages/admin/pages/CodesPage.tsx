import type { GridFieldOption } from '@daracl/grid-react';
import type { CommonCode, CommonCodeForm } from '../codeApis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { GridButton } from '@/common/components/grid/ListGrid';
import type { TreeItem, TreeNodeButton } from '@/common/components/tree/DaraTreeView';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { DaraTreeView } from '@/common/components/tree/DaraTreeView';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { childCodes, codePath, deleteCommonCode, fetchCommonCodes, newCommonCodeForm, orderCommonCodes, ROOT_CODE_ID, saveCommonCode, SPARE_FIELDS, toCommonCodeForm } from '../codeApis';

type Errors = Partial<Record<keyof CommonCodeForm, string>>;

const YN_LIST = [{ label: 'Y', value: 'Y' }, { label: 'N', value: 'N' }];

/** 트리 · 경로에 보이는 코드 이름 */
export function codeLabel(item: Pick<CommonCode, 'code' | 'codeName'>): string {
  return item.codeName ? `${item.codeName} [${item.code}]` : item.code;
}

/**
 * 서버(CommonCodeRequestDTO, CommonCodeServiceImpl)와 같은 규칙.
 * 코드 식별명은 전체에서, 코드는 같은 상위 코드 안에서 겹치지 않아야 한다. 코드 식별명을 비우면 서버가 코드 ID 를 넣는다.
 */
export function validateCommonCode(form: CommonCodeForm, codes: CommonCode[], target: { codeId?: string; parentId: string }): Errors {
  const errors: Errors = {};
  const code = form.code.trim();
  const codeKey = form.codeKey.trim();
  const others = codes.filter((item) => item.codeId !== target.codeId);
  if (!code) errors.code = t('코드를 입력하세요.');
  else if (code.length > 64) errors.code = t('{0}자 이하로 입력하세요.', 64);
  else if (others.some((item) => item.grpCodeId === target.parentId && item.code === code)) errors.code = t('같은 상위 코드에 이미 있는 코드입니다.');
  if (form.codeName.length > 255) errors.codeName = t('{0}자 이하로 입력하세요.', 255);
  // 코드 식별명은 비워도 된다(서버가 코드 ID 를 넣는다)
  if (codeKey.length > 32) errors.codeKey = t('{0}자 이하로 입력하세요.', 32);
  else if (codeKey && others.some((item) => item.codeKey === codeKey)) errors.codeKey = t('이미 쓰고 있는 코드 식별명입니다.');
  if (form.codeDesc.length > 2000) errors.codeDesc = t('{0}자 이하로 입력하세요.', 2000);
  for (const field of SPARE_FIELDS) {
    if (form[field.name].length > field.max) errors[field.name] = t('{0}자 이하로 입력하세요.', field.max);
  }
  return errors;
}

/**
 * 입력 폼의 값. 예비 값(DATA_SHORT / MID / LONG 1~3)은 화면에 두지 않으므로 base(고치는 코드의 지금 값)를 그대로 넘긴다.
 */
export function fromValues(values: Record<string, unknown>, base: CommonCodeForm = newCommonCodeForm()): CommonCodeForm {
  const text = (name: string) => String(values[name] ?? '');
  return {
    ...base,
    code: text('code').trim(),
    codeName: text('codeName'),
    codeKey: text('codeKey').trim(),
    codeDesc: text('codeDesc'),
    useYn: values.useYn === 'N' ? 'N' : 'Y',
  };
}

// 예비 값(DATA_SHORT / MID / LONG 1~3)은 입력 폼에 두지 않는다. 저장할 때는 지금 값을 그대로 보낸다
const FORM_FIELDS: FormFieldDef[] = [
  { name: 'code', label: t('코드'), required: true, rule: { maxLength: 64 } },
  { name: 'codeName', label: t('코드명'), rule: { maxLength: 255 } },
  { name: 'codeKey', label: t('코드 식별명'), rule: { maxLength: 32 }, description: t('프로그램에서 이 코드를 찾는 이름입니다. 전체 코드에서 하나뿐이어야 하고, 비우면 코드 ID 가 들어갑니다.') },
  { name: 'useYn', label: t('사용 여부'), renderType: 'radio', listItem: { list: YN_LIST } },
  { name: 'codeDesc', label: t('코드 설명'), renderType: 'textarea', rule: { maxLength: 2000 } },
];

type Row = CommonCode & { childCount: number };

/** 하위 코드 목록의 높이(15건이 보인다. 페이지 줄 없음). 왼쪽 트리는 머리줄만큼 뺀 높이로 맞춘다 */
const GRID_HEIGHT = adminGridHeight({ footer: false });

const GRID_FIELDS: GridFieldOption[] = [
  { name: 'code', label: t('코드'), width: 150 },
  { name: 'codeName', label: t('코드명'), width: 190 },
  { name: 'codeKey', label: t('코드 식별명'), width: 170 },
  { name: 'useYn', label: t('사용'), width: 50, align: 'center' },
  { name: 'childCount', label: t('하위 코드'), width: 70, align: 'right' },
  { name: 'codeDesc', label: t('코드 설명'), width: 260 },
];

/** 입력 대화상자의 대상: 새 코드(상위 코드 아래) 또는 고칠 코드 */
type Editing = { parentId: string; code: CommonCode | null };

/**
 * 공통코드 관리(새 기능).
 * 왼쪽 트리(@daracl/tree)에서 상위 코드를 고르면 오른쪽 목록(@daracl/grid)에 바로 아래 코드가 나온다.
 * 목록의 손잡이를 끌어 순서를 바꾸고(grid 의 행 이동), 코드를 누르면 입력 폼(@daracl/form)으로 고친다.
 */
export default function CodesPage() {
  const formRef = useRef<DaraFormHandle>(null);
  const [codes, setCodes] = useState<CommonCode[]>([]);
  const [selectedId, setSelectedId] = useState(ROOT_CODE_ID);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setCodes(await fetchCommonCodes());
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const rootNode = useMemo(() => ({ id: ROOT_CODE_ID, text: t('공통코드') }), []);
  const treeItems = useMemo<TreeItem[]>(() => {
    // 상위 코드가 지워져 떠 있는 코드는 맨 위에 붙인다
    const ids = new Set(codes.map((item) => item.codeId));
    return [ROOT_CODE_ID, ...codes.map((item) => item.codeId)].flatMap((parentId) =>
      childCodes(codes, parentId).map((item) => ({ id: item.codeId, pid: parentId, text: codeLabel(item) }))).concat(codes.filter((item) => item.grpCodeId !== ROOT_CODE_ID && !ids.has(item.grpCodeId)).map((item) => ({ id: item.codeId, pid: ROOT_CODE_ID, text: codeLabel(item) })));
  }, [codes]);

  // 고른 코드가 지워졌으면 맨 위로
  const selected = codes.find((item) => item.codeId === selectedId) ?? null;
  const parentId = selected ? selected.codeId : ROOT_CODE_ID;
  const rows = useMemo<Row[]>(() => childCodes(codes, parentId).map((item) => ({ ...item, childCount: codes.filter((child) => child.grpCodeId === item.codeId).length })), [codes, parentId]);
  const path = selected ? codePath(codes, selected.codeId) : [];
  // 트리 노드의 [수정] 버튼(마우스를 올리면 보인다). 맨 위 "공통코드" 노드에는 두지 않는다
  const treeButtons: TreeNodeButton[] = [{
    name: 'edit',
    title: t('수정'),
    icon: 'edit',
    visible: (id) => id !== ROOT_CODE_ID,
    onClick: (id) => {
      const code = codes.find((item) => item.codeId === id);
      if (code) setEditing({ parentId: code.grpCodeId, code });
    },
  }];

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field) formRef.current?.focus(field);
      toast.error((e as Error).message || t('입력 값을 확인하세요.'));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!editing) return;
    const target = { codeId: editing.code?.codeId, parentId: editing.parentId };
    const form = fromValues(formRef.current?.values<Record<string, unknown>>() ?? {}, editing.code ? toCommonCodeForm(editing.code) : newCommonCodeForm());
    const found = validateCommonCode(form, codes, target);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    void run(async () => {
      await saveCommonCode(form, target);
      toast.success(t('저장했습니다.'));
      setEditing(null);
      await reload();
    });
  };

  const remove = () => void run(async () => {
    const code = editing?.code;
    if (!code) return;
    if (codes.some((item) => item.grpCodeId === code.codeId)) {
      toast.error(t('하위 코드가 있는 코드는 삭제할 수 없습니다. 하위 코드를 먼저 삭제하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('코드 삭제'), message: t('\'{0}\' 코드를 삭제할까요?', codeLabel(code)), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteCommonCode(code.codeId);
    toast.success(t('삭제했습니다.'));
    setEditing(null);
    // 트리에서 고른 코드를 지웠으면 그 상위 코드를 고른다
    if (code.codeId === selectedId) setSelectedId(code.grpCodeId);
    await reload();
  });

  /** 목록에서 행을 끌어 옮긴 뒤: 새 순서를 저장한다. 실패하면 다시 읽어 되돌린다 */
  const changeOrder = (items: Row[]) => void run(async () => {
    try {
      await orderCommonCodes(parentId, items.map((item) => item.codeId));
      toast.success(t('순서를 바꿨습니다.'));
    } finally {
      await reload();
    }
  });

  const buttons: GridButton[] = [
    { name: 'add', label: t('코드 추가'), icon: 'add', className: 'dg-primary', onClick: () => setEditing({ parentId, code: null }) },
  ];

  const editingSystem = editing?.code?.systemYn === 'Y';

  return (
    <section>
      <PageHeader title={t('공통코드 관리')} description={t('왼쪽 트리에서 코드를 고르면 그 아래 코드가 오른쪽 목록에 나옵니다. 목록의 손잡이를 끌어 순서를 바꾸고, 코드를 눌러 고칩니다.')} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <section aria-label={t('코드 트리')} className="min-w-0 rounded-md border p-2">
          <DaraTreeView label={t('코드 트리')} items={treeItems} rootNode={rootNode} selectedId={parentId} onSelect={setSelectedId} height={GRID_HEIGHT - 38} expandButtons buttons={treeButtons} />
        </section>

        <section aria-label={t('하위 코드 목록')} className="flex min-w-0 flex-col gap-2">
          <div className="flex min-h-8 flex-wrap items-center gap-1.5">
            <h2 className="mr-auto min-w-0 truncate text-base font-semibold" data-testid="code-path">
              {[rootNode.text, ...path.map(codeLabel)].join(' > ')}
            </h2>
          </div>
          <ListGrid<Row>
            label={t('하위 코드 목록')}
            fields={GRID_FIELDS}
            items={rows}
            rowIdField="codeId"
            rowHeight={ADMIN_ROW_HEIGHT}
            height={GRID_HEIGHT}
            buttons={buttons}
            onRowClick={(item) => setEditing({ parentId: item.grpCodeId, code: item })}
            rowClickFields={['code']}
            onOrderChange={changeOrder}
          />
        </section>
      </div>

      <Dialog
        open={!!editing}
        title={editing?.code ? t('코드 수정') : t('코드 추가')}
        onClose={() => setEditing(null)}
        className="max-w-2xl"
        footer={(
          <>
            {editing?.code && !editingSystem && <Button variant="outline" className="mr-auto text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button onClick={save} disabled={busy}>{t('저장')}</Button>
            <Button variant="outline" onClick={() => setEditing(null)}>{t('취소')}</Button>
          </>
        )}
      >
        {editing && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground" data-testid="code-parent">
              {t('상위 코드: {0}', [rootNode.text, ...codePath(codes, editing.parentId).map(codeLabel)].join(' > '))}
              {editingSystem && ` · ${t('시스템이 등록한 코드라 삭제할 수 없습니다.')}`}
            </p>
            <DaraFormView
              key={editing.code?.codeId ?? `new-${editing.parentId}`}
              ref={formRef}
              fields={FORM_FIELDS}
              initialValues={{ ...(editing.code ? toCommonCodeForm(editing.code) : newCommonCodeForm()) }}
              onSubmit={save}
              aria-label={t('코드 입력')}
            />
          </div>
        )}
      </Dialog>
    </section>
  );
}
