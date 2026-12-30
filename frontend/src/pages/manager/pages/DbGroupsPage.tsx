import type { DbGroup, ManagedDatabase, ManagedUser } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { GridButton, ListGridHandle } from '@/common/components/grid/ListGrid';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { TransferList } from '@/common/components/TransferList';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import {
  allQuery,
  deleteDbGroup,
  fetchCommonUsers,
  fetchDbGroups,
  fetchGroupDatabases,
  fetchGroupUsers,
  fetchManagedDatabases,
  saveDbGroup,
  updateGroupDatabases,
  updateGroupUsers,
} from '../apis';

const GROUP_FIELDS = [
  { name: 'groupName', label: t('그룹 이름'), width: 140 },
  { name: 'groupDesc', label: t('설명'), width: 200 },
];

const GROUP_FORM: FormFieldDef[] = [
  { name: 'groupName', label: t('그룹 이름'), required: true, rule: { maxLength: 255 } },
  { name: 'groupDesc', label: t('설명'), renderType: 'textarea' },
];

/** 그룹 목록(두 화면 공통) */
function GroupList({ gridRef, onOpen, buttons }: { gridRef?: React.Ref<ListGridHandle>; onOpen: (group: DbGroup) => void; buttons?: GridButton[] }) {
  return (
    <ListGrid<DbGroup>
      ref={gridRef}
      label={t('DB 그룹 목록')}
      fields={GROUP_FIELDS}
      load={fetchDbGroups}
      searchPlaceholder={t('그룹 이름')}
      buttons={buttons}
      pageSize={ADMIN_PAGE_SIZE}
      rowHeight={ADMIN_ROW_HEIGHT}
      height={adminGridHeight()}
      rowIdField="groupId"
      onRowClick={onOpen}
      rowClickFields={['groupName']}
    />
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>, onInvalid?: (field: string, message: string) => void) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field && onInvalid) onInvalid(field, (e as Error).message);
      else toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** DB 그룹 관리(기존 manager/group/dbGroupMgmt.jsp): 그룹 정보와 그룹에 넣을 DB */
export default function DbGroupsPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [form, setForm] = useState({ groupId: '', groupName: '' });
  const [databases, setDatabases] = useState<ManagedDatabase[]>([]);
  const [groupDatabases, setGroupDatabases] = useState<ManagedDatabase[]>([]);
  const { busy, run } = useAction();

  useEffect(() => {
    fetchManagedDatabases(allQuery()).then((result) => setDatabases(result.list)).catch(() => setDatabases([]));
  }, []);

  const open = (group: DbGroup) => void run(async () => {
    setForm({ groupId: group.groupId, groupName: group.groupName });
    formRef.current?.setValues({ groupName: group.groupName, groupDesc: group.groupDesc ?? '' });
    setGroupDatabases(await fetchGroupDatabases(group.groupId));
  });

  const reset = () => {
    setForm({ groupId: '', groupName: '' });
    formRef.current?.reset();
    setGroupDatabases([]);
  };

  const save = () => {
    const values = formRef.current?.validate<{ groupName: string; groupDesc: string }>();
    if (!values) return;
    void run(async () => {
      await saveDbGroup({ ...values, groupId: form.groupId || undefined });
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      if (form.groupId) setForm((prev) => ({ ...prev, groupName: values.groupName }));
      else reset();
    }, (field, message) => {
      formRef.current?.focus(field);
      toast.error(message || t('입력 값을 확인하세요.'));
    });
  };

  const remove = () => void run(async () => {
    if (!form.groupId) {
      toast.info(t('목록에서 지울 그룹을 고르세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('그룹 삭제'), message: t('\'{0}\' 그룹을 삭제할까요?\n그룹 사용자는 이 그룹의 DB 를 더 쓰지 못합니다.', form.groupName), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteDbGroup(form.groupId);
    toast.success(t('삭제했습니다.'));
    gridRef.current?.reload();
    reset();
  });

  const mapDatabases = (ids: string[], mode: 'add' | 'del') => run(async () => {
    setGroupDatabases(await updateGroupDatabases(form.groupId, ids, mode));
  });

  return (
    <section>
      <PageHeader title={t('DB 그룹관리')} description={t('그룹을 만들고 그룹에 DB 를 넣는다. 그룹 사용자는 DB 그룹 & 사용자관리에서 지정한다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <GroupList
          gridRef={gridRef}
          onOpen={open}
        />
        <section aria-label={t('그룹 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{form.groupId ? form.groupName : t('새 그룹')}</h2>
            <Button size="sm" variant="outline" onClick={reset} disabled={busy}>{t('새로 만들기')}</Button>
            {form.groupId && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <DaraFormView ref={formRef} fields={GROUP_FORM} onSubmit={save} aria-label={t('그룹 입력')} />
          {form.groupId
            ? (
                <TransferList
                  sourceLabel="DB"
                  targetLabel={t('그룹 DB')}
                  source={databases.map((db) => ({ id: db.vconnid, label: db.vname }))}
                  target={groupDatabases.map((db) => ({ id: db.vconnid, label: db.vname }))}
                  onAdd={(ids) => mapDatabases(ids, 'add')}
                  onRemove={(ids) => mapDatabases(ids, 'del')}
                  disabled={busy}
                />
              )
            : <p className="text-sm text-muted-foreground">{t('그룹을 저장한 뒤 DB 를 넣을 수 있습니다.')}</p>}
        </section>
      </div>
    </section>
  );
}

function userItem(user: ManagedUser) {
  return { id: user.viewid, label: `${user.uname}(${user.uid})` };
}

/** DB 그룹 & 사용자관리(기존 manager/group/dbGroupUserMgmt.jsp) */
export function DbGroupUsersPage() {
  const [current, setCurrent] = useState<DbGroup | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [groupUsers, setGroupUsers] = useState<ManagedUser[]>([]);
  const { busy, run } = useAction();

  useEffect(() => {
    fetchCommonUsers(allQuery()).then((result) => setUsers(result.list)).catch(() => setUsers([]));
  }, []);

  const open = (group: DbGroup) => void run(async () => {
    setCurrent(group);
    setGroupUsers(await fetchGroupUsers(group.groupId));
  });

  const map = (ids: string[], mode: 'add' | 'del') => run(async () => {
    if (!current) return;
    setGroupUsers(await updateGroupUsers(current.groupId, ids, mode));
  });

  return (
    <section>
      <PageHeader title={t('DB 그룹 & 사용자관리')} description={t('그룹을 고른 뒤 그 그룹의 DB 를 쓸 사용자를 지정한다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <GroupList onOpen={open} />
        <section aria-label={t('그룹 사용자')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <h2 className="text-base font-semibold">{current ? t('{0} 사용자', current.groupName) : t('그룹을 선택하세요.')}</h2>
          {current && (
            <TransferList
              sourceLabel={t('사용자')}
              targetLabel={t('그룹 사용자')}
              source={users.map(userItem)}
              target={groupUsers.map(userItem)}
              onAdd={(ids) => map(ids, 'add')}
              onRemove={(ids) => map(ids, 'del')}
              disabled={busy}
            />
          )}
        </section>
      </div>
    </section>
  );
}
