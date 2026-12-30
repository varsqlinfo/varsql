import type { ManagedUser, UserDetail } from '../apis';
import type { GridButton, ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { useUserStore } from '@/stores/user';
import { acceptUsers, blockUser, blockUserDatabase, fetchUserDetail, fetchUsers, removeUserGroup, resetUserPassword } from '../apis';
import { UserCreateDialog } from './UserCreateDialog';
import { UserEditDialog } from './UserEditDialog';
import { UserOtpPanel } from './UserOtpPanel';

type GridUser = ManagedUser & { acceptText: string; blockText: string; pwReset: string };
type UserDatabase = UserDetail['databases'][number] & { useText: string; action: string };

const USER_FIELDS = [
  { name: 'uname', label: t('이름'), width: 110 },
  { name: 'uid', label: t('아이디'), width: 100 },
  { name: 'userRole', label: t('권한'), width: 70, align: 'center' as const },
  { name: 'regDt', label: t('가입일'), width: 130 },
  { name: 'acceptText', label: t('승인'), width: 50, align: 'center' as const, cellClassName: statusCell({ Y: 'good', N: 'warning' }) },
  { name: 'blockText', label: t('차단'), width: 50, align: 'center' as const, cellClassName: statusCell({ Y: 'critical' }) },
  { name: 'pwReset', label: t('비밀번호'), width: 70, renderer: { type: 'button' } },
];

const GROUP_FIELDS = [
  { name: 'groupName', label: t('그룹'), width: 150 },
  { name: 'groupDesc', label: t('설명'), width: 180 },
  { name: 'action', label: t('작업'), width: 70, renderer: { type: 'button' } },
];

const DB_FIELDS = [
  { name: 'vname', label: 'DB', width: 150 },
  { name: 'useText', label: t('사용'), width: 60, align: 'center' as const, cellClassName: statusCell({ 가능: 'good', 차단: 'critical' }) },
  { name: 'action', label: t('작업'), width: 70, renderer: { type: 'button' } },
];

/** 권한 순서(높을수록 큼). 서버는 자기보다 권한이 낮은 사용자만 고치게 한다 */
const ROLE_RANK: Record<string, number> = { GUEST: 0, USER: 1, MANAGER: 2, ADMIN: 3 };

/** 로그인한 사용자(권한 myRole)가 이 사용자의 정보를 고칠 수 있는지 */
export function canEditUser(myRole: string | undefined, targetRole: string): boolean {
  const mine = ROLE_RANK[myRole ?? ''];
  const target = ROLE_RANK[targetRole];
  return mine !== undefined && target !== undefined && mine > target;
}

/** 사용자 정보 표(아이디, 이름, 메일, 소속, 권한, 상태, 가입일, 설명) */
function UserInfoTable({ user }: { user: ManagedUser }) {
  const status = (
    <span className="flex flex-wrap gap-1.5">
      <span className={cn('rounded px-1.5 py-0.5 text-xs', user.acceptYn ? 'bg-muted text-foreground' : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100')}>{user.acceptYn ? t('승인') : t('승인 대기')}</span>
      {user.blockYn && <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-xs text-destructive">{t('차단')}</span>}
    </span>
  );
  const rows: [string, React.ReactNode][] = [
    [t('아이디'), user.uid],
    [t('이름'), user.uname],
    [t('메일'), user.uemail],
    [t('회사 / 부서'), [user.orgNm, user.deptNm].filter(Boolean).join(' / ')],
    [t('권한'), user.userRole],
    [t('상태'), status],
    [t('가입일'), user.regDt],
    [t('설명'), user.description && <span className="whitespace-pre-wrap">{user.description}</span>],
  ];
  return (
    <table aria-label={t('사용자 정보')} className="w-full border-collapse text-sm">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-b last:border-b-0">
            <th scope="row" className="w-28 bg-muted/50 px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">{label}</th>
            <td className="px-3 py-1.5 break-all">{value || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 목록 값에 화면 표시용 값을 붙인다 */
async function loadUsers(query: PageQuery) {
  const result = await fetchUsers(query);
  return { ...result, list: result.list.map((user) => ({ ...user, acceptText: user.acceptYn ? 'Y' : 'N', blockText: user.blockYn ? 'Y' : 'N', pwReset: t('초기화') })) };
}

/** 사용자 관리(기존 manager/userMgmt.jsp): 가입 승인 / 거절, 차단, 비밀번호 초기화, DB 별 차단, 그룹 빼기 */
export default function UsersPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [tempPassword, setTempPassword] = useState<{ user: ManagedUser; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [creating, setCreating] = useState(false);
  const myRole = useUserStore((state) => state.user?.topAuthority);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const open = (user: ManagedUser) => void run(async () => {
    setDetail(await fetchUserDetail(user.viewid));
  });

  const refreshDetail = async () => {
    if (detail) setDetail(await fetchUserDetail(detail.user.viewid));
  };

  const accept = (acceptyn: 'Y' | 'N') => void run(async () => {
    const selected = (gridRef.current?.checkedItems<ManagedUser>() ?? []).map((user) => user.viewid);
    if (selected.length === 0) {
      toast.error(t('목록에서 사용자를 체크하세요.'));
      return;
    }
    const message = acceptyn === 'Y'
      ? t('선택한 사용자 {0}명의 가입을 승인할까요?\n승인하면 USER 권한으로 DB 를 쓸 수 있습니다.', selected.length)
      : t('선택한 사용자 {0}명의 승인을 거절할까요?\n거절하면 GUEST 권한으로 돌아갑니다.', selected.length);
    if (!await confirmDialog({ title: acceptyn === 'Y' ? t('가입 승인') : t('승인 거절'), message, confirmLabel: acceptyn === 'Y' ? t('승인') : t('거절'), destructive: acceptyn === 'N' })) return;
    await acceptUsers(selected, acceptyn);
    gridRef.current?.clearChecked();
    gridRef.current?.reload();
    await refreshDetail();
    toast.success(acceptyn === 'Y' ? t('승인했습니다.') : t('거절했습니다.'));
  });

  const resetPassword = (user: ManagedUser) => void run(async () => {
    if (!await confirmDialog({ title: t('비밀번호 초기화'), message: t('{0}({1}) 의 비밀번호를 초기화할까요?\n임시 비밀번호를 사용자에게 직접 알려 주어야 합니다.', user.uname, user.uid), confirmLabel: t('초기화'), destructive: true })) return;
    setTempPassword({ user, password: await resetUserPassword(user.viewid) });
  });

  const block = (blockYn: 'Y' | 'N') => void run(async () => {
    if (!detail) return;
    const { user } = detail;
    if (blockYn === 'Y' && !await confirmDialog({ title: t('사용자 차단'), message: t('{0}({1}) 을 차단할까요?\n로그인 중이면 바로 로그아웃됩니다.', user.uname, user.uid), confirmLabel: t('차단'), destructive: true })) return;
    await blockUser(user.viewid, blockYn);
    await refreshDetail();
    gridRef.current?.reload();
    toast.success(blockYn === 'Y' ? t('차단했습니다.') : t('차단을 풀었습니다.'));
  });

  const dbBlock = (vconnid: string, vname: string, mode: 'block' | 'cancel') => void run(async () => {
    if (!detail) return;
    if (mode === 'block' && !await confirmDialog({ title: t('DB 사용 차단'), message: t('{0} 의 \'{1}\' 사용을 막을까요?\n열려 있는 작업 화면도 닫힙니다.', detail.user.uname, vname), confirmLabel: t('차단'), destructive: true })) return;
    await blockUserDatabase(detail.user.viewid, vconnid, mode);
    await refreshDetail();
    toast.success(mode === 'block' ? t('DB 사용을 막았습니다.') : t('DB 차단을 풀었습니다.'));
  });

  const removeGroup = (groupId: string, groupName: string) => void run(async () => {
    if (!detail) return;
    if (!await confirmDialog({ title: t('그룹에서 빼기'), message: t('{0} 을 \'{1}\' 그룹에서 뺄까요?\n그 그룹의 DB 를 더 쓰지 못합니다.', detail.user.uname, groupName), confirmLabel: t('빼기'), destructive: true })) return;
    await removeUserGroup(detail.user.viewid, groupId);
    await refreshDetail();
    toast.success(t('그룹에서 뺐습니다.'));
  });

  const buttons: GridButton[] = [
    // 목록 오른쪽에 거절, 승인, 등록 순서로 둔다
    { name: 'reject', label: t('거절'), icon: 'stop', position: 'right', onClick: () => accept('N') },
    { name: 'accept', label: t('승인'), icon: 'permission', className: 'dg-primary', position: 'right', onClick: () => accept('Y') },
    { name: 'create', label: t('등록'), icon: 'add', position: 'right', onClick: () => setCreating(true) },
  ];

  return (
    <section>
      <PageHeader title={t('사용자 관리')} description={t('등록으로 사용자를 직접 만들 수 있습니다. 가입 승인 / 거절은 목록에서 체크한 사용자에게 적용됩니다. 아이디를 누르면 오른쪽에 사용자 정보와 DB 그룹, 쓸 수 있는 DB 를 보여 줍니다.')} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ListGrid<GridUser>
          ref={gridRef}
          label={t('사용자 목록')}
          fields={USER_FIELDS}
          load={loadUsers}
          searchPlaceholder={t('이름 / 아이디')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          pageSizes={[ADMIN_PAGE_SIZE, 30, 50, 100]}
          buttons={buttons}
          checkbox
          rowIdField="viewid"
          onRowClick={open}
          rowClickFields={['uid']}
          onCellButton={(_name, user) => resetPassword(user)}
        />

        <section aria-label={t('사용자 상세')} className="flex min-w-0 flex-col gap-4 rounded-md border p-4">
          {detail
            ? (
                <>
                  <div className="flex items-center gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{`${detail.user.uname} (${detail.user.uid})`}</h2>
                    {canEditUser(myRole, detail.user.userRole) && <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(detail.user)}>{t('정보 수정')}</Button>}
                    {detail.user.blockYn
                      ? <Button size="sm" variant="outline" disabled={busy} onClick={() => block('N')}>{t('차단 해제')}</Button>
                      : <Button size="sm" variant="destructive" disabled={busy} onClick={() => block('Y')}>{t('사용자 차단')}</Button>}
                  </div>
                  <UserInfoTable user={detail.user} />
                  <UserOtpPanel key={detail.user.viewid} user={detail.user} />
                  <div>
                    <h3 className="mb-1 text-sm font-medium">{t('DB 그룹 {0}', detail.groups.length)}</h3>
                    <ListGrid<UserDetail['groups'][number] & { action: string }>
                      label={t('DB 그룹')}
                      fields={GROUP_FIELDS}
                      items={detail.groups.map((group) => ({ ...group, action: t('빼기') }))}
                      rowIdField="groupId"
                      rowHeight={ADMIN_ROW_HEIGHT}
                      height={150}
                      onCellButton={(_name, group) => removeGroup(group.groupId, group.groupName)}
                    />
                  </div>
                  <div>
                    <h3 className="mb-1 text-sm font-medium">{t('사용할 수 있는 DB {0}', detail.databases.length)}</h3>
                    <ListGrid<UserDatabase>
                      label={t('사용할 수 있는 DB')}
                      fields={DB_FIELDS}
                      items={detail.databases.map((db) => ({ ...db, useText: db.blockYn === 'N' ? t('가능') : t('차단'), action: db.manager ? t('매니저') : db.blockYn === 'N' ? t('차단') : t('해제') }))}
                      rowIdField="vconnid"
                      rowHeight={ADMIN_ROW_HEIGHT}
                      height={200}
                      onCellButton={(_name, db) => {
                        if (!db.manager) dbBlock(db.vconnid, db.vname, db.blockYn === 'N' ? 'block' : 'cancel');
                      }}
                    />
                  </div>
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('왼쪽 목록에서 아이디를 누르면 사용자 정보와 DB 그룹, 사용할 수 있는 DB 를 보여 줍니다.')}</p>}
        </section>
      </div>
      <UserCreateDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          gridRef.current?.reload();
        }}
      />
      <UserEditDialog
        user={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          gridRef.current?.reload();
          void run(refreshDetail);
        }}
      />
      <Dialog
        open={!!tempPassword}
        title={t('임시 비밀번호')}
        onClose={() => setTempPassword(null)}
        initialFocusId="temp-password"
        footer={<Button onClick={() => setTempPassword(null)}>{t('닫기')}</Button>}
      >
        <div className="flex flex-col gap-2 text-sm">
          <p>{t('{0}({1}) 의 임시 비밀번호입니다. 사용자에게 알려 주고 로그인 후 바꾸게 하세요. 창을 닫으면 다시 볼 수 없습니다.', tempPassword?.user.uname ?? '', tempPassword?.user.uid ?? '')}</p>
          <Input id="temp-password" readOnly value={tempPassword?.password ?? ''} className="font-mono" aria-label={t('임시 비밀번호')} onFocus={(e) => e.target.select()} />
        </div>
      </Dialog>
    </section>
  );
}
