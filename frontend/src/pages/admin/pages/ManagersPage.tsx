import type { RoleUser } from '../apis';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { useRef } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { t } from '@/common/i18n';
import { fetchManagerCandidates, fetchManagers, updateManagerRole } from '../apis';

type GridUser = RoleUser & { org: string; action: string };

const fieldsFor = (actionLabel: string) => [
  { name: 'uname', label: t('이름'), width: 110 },
  { name: 'uid', label: t('아이디'), width: 100 },
  { name: 'org', label: t('조직'), width: 140 },
  { name: 'action', label: t('작업'), width: 90, renderer: { type: 'button' } },
].map((field) => (field.name === 'action' ? { ...field, label: actionLabel } : field));

/** 목록에 조직 / 버튼 값을 붙인다 */
function withAction(load: (query: PageQuery) => Promise<PageResult<RoleUser>>, action: string) {
  return async (query: PageQuery) => {
    const result = await load(query);
    return { ...result, list: result.list.map((user) => ({ ...user, org: [user.orgNm, user.deptNm].filter(Boolean).join(' / '), action })) };
  };
}

const loadCandidates = withAction(fetchManagerCandidates, t('매니저 지정'));
const loadManagers = withAction(fetchManagers, t('권한 빼기'));
const CANDIDATE_FIELDS = fieldsFor(t('지정'));
const MANAGER_FIELDS = fieldsFor(t('빼기'));

/** 매니저 권한 관리(기존 admin/managerMgmt.jsp): 사용자에게 매니저 권한을 주거나 뺀다 */
export default function ManagersPage() {
  const candidateRef = useRef<ListGridHandle>(null);
  const managerRef = useRef<ListGridHandle>(null);

  const change = async (user: RoleUser, mode: 'add' | 'del') => {
    if (mode === 'del' && !await confirmDialog({ title: t('매니저 권한 빼기'), message: t('{0}({1}) 의 매니저 권한을 뺄까요?\n맡은 DB 매니저 지정도 함께 사라집니다.', user.uname, user.uid), confirmLabel: t('빼기'), destructive: true })) return;
    try {
      await updateManagerRole(user.viewid, mode);
      toast.success(mode === 'add' ? t('매니저로 지정했습니다.') : t('매니저 권한을 뺐습니다.'));
      candidateRef.current?.reload();
      managerRef.current?.reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <section>
      <PageHeader title={t('매니저 권한 관리')} description={t('사용자(USER)에게 매니저 권한을 주거나 뺀다.')} />
      <div className="grid gap-5 xl:grid-cols-2">
        <section aria-label={t('사용자 목록')} className="flex min-w-0 flex-col gap-2">
          <h2 className="text-base font-semibold">{t('사용자 목록')}</h2>
          <ListGrid<GridUser> ref={candidateRef} label={t('사용자 목록')} fields={CANDIDATE_FIELDS} load={loadCandidates} pageSize={ADMIN_PAGE_SIZE} rowHeight={ADMIN_ROW_HEIGHT} height={adminGridHeight()} searchPlaceholder={t('이름 / 아이디')} rowIdField="viewid" onCellButton={(_name, user) => void change(user, 'add')} />
        </section>
        <section aria-label={t('매니저 목록')} className="flex min-w-0 flex-col gap-2">
          <h2 className="text-base font-semibold">{t('매니저 목록')}</h2>
          <ListGrid<GridUser> ref={managerRef} label={t('매니저 목록')} fields={MANAGER_FIELDS} load={loadManagers} pageSize={ADMIN_PAGE_SIZE} rowHeight={ADMIN_ROW_HEIGHT} height={adminGridHeight()} searchPlaceholder={t('이름 / 아이디')} rowIdField="viewid" onCellButton={(_name, user) => void change(user, 'del')} />
        </section>
      </div>
    </section>
  );
}
