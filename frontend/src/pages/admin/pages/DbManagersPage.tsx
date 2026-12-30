import type { DatabaseItem, RoleUser } from '../apis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { TransferList } from '@/common/components/TransferList';
import { t } from '@/common/i18n';
import { fetchDatabaseNames, fetchDbManagers, fetchManagers, updateDbManagers } from '../apis';

function toItem(user: RoleUser) {
  return { id: user.viewid, label: `${user.uname}(${user.uid})` };
}

/** DB 별 매니저 지정(기존 admin/databaseManagerMgmt.jsp) */
export default function DbManagersPage() {
  const [current, setCurrent] = useState<DatabaseItem | null>(null);
  const [managers, setManagers] = useState<RoleUser[]>([]);
  const [assigned, setAssigned] = useState<RoleUser[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // 모든 매니저(기존: rows 10000)
    fetchManagers({ page: 1, pageSize: 10000, searchValue: '' }).then((result) => setManagers(result.list)).catch(() => setManagers([]));
  }, []);

  const open = async (item: DatabaseItem) => {
    setCurrent(item);
    try {
      setAssigned(await fetchDbManagers(item.vconnid));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const update = async (ids: string[], mode: 'add' | 'del') => {
    if (!current) return;
    setBusy(true);
    try {
      setAssigned(await updateDbManagers(current.vconnid, ids, mode));
      toast.success(mode === 'add' ? t('매니저를 지정했습니다.') : t('매니저 지정을 뺐습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <PageHeader title={t('Database & 매니저 관리')} description={t('DB 를 고른 뒤 그 DB 를 맡을 매니저를 지정한다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <ListGrid<DatabaseItem> label={t('DB 목록')} fields={[{ name: 'vname', label: 'DB', width: 240 }]} load={fetchDatabaseNames} pageSize={ADMIN_PAGE_SIZE} rowHeight={ADMIN_ROW_HEIGHT} height={adminGridHeight()} searchPlaceholder={t('DB 이름')} rowIdField="vconnid" onRowClick={(item) => void open(item)} rowClickFields={['vname']} />
        <section aria-label={t('DB 매니저')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <h2 className="text-base font-semibold">{current ? t('{0} 매니저', current.vname) : t('DB 를 선택하세요.')}</h2>
          {current && (
            <TransferList
              sourceLabel={t('매니저')}
              targetLabel={t('이 DB 를 맡은 매니저')}
              source={managers.map(toItem)}
              target={assigned.map(toItem)}
              onAdd={(ids) => update(ids, 'add')}
              onRemove={(ids) => update(ids, 'del')}
              disabled={busy}
            />
          )}
          {current && managers.length === 0 && <p className="text-sm text-muted-foreground">{t('매니저가 없습니다. 매니저 권한 관리에서 먼저 지정하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
