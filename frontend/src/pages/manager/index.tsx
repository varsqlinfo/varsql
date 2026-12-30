import type { SideMenu } from '@/common/components/layout/SideMenuLayout';
import { ArrowLeftRight, BookA, CalendarClock, ChartColumn, FileCode, Group, ListChecks, MessageCircleQuestion, Newspaper, Users } from 'lucide-react';
import { SideMenuLayout } from '@/common/components/layout/SideMenuLayout';
import { t } from '@/common/i18n';
import { useUserStore } from '@/stores/user';

/** 매니저 메뉴(기존 manager/_templates/left.jsp) */
export const MANAGER_MENUS: SideMenu[] = [
  { to: '/manager', label: t('사용자 관리'), icon: Users, end: true },
  {
    label: t('DB 그룹'),
    icon: Group,
    items: [
      { to: '/manager/db-groups', label: t('DB 그룹관리') },
      { to: '/manager/db-group-users', label: t('DB 그룹 & 사용자관리') },
    ],
  },
  { to: '/manager/db-compare', label: t('DB 비교'), icon: ArrowLeftRight },
  { to: '/manager/boards', label: t('게시판관리'), icon: Newspaper },
  { to: '/manager/glossary', label: t('용어집'), icon: BookA },
  { to: '/manager/code-templates', label: t('코드 생성 템플릿'), icon: FileCode },
  { to: '/manager/qna', label: t('Q&A 관리'), icon: MessageCircleQuestion },
  {
    label: t('로그'),
    icon: ChartColumn,
    items: [
      { to: '/manager/stats/sql', label: t('SQL 통계') },
      { to: '/manager/stats/logs', label: t('SQL 로그') },
      { to: '/manager/stats/executing', label: t('실행 SQL 통계') },
    ],
  },
  {
    label: 'Task',
    icon: ListChecks,
    items: [
      { to: '/manager/tasks/sql', label: 'SQL Task' },
      { to: '/manager/tasks/data-migration', label: t('데이터 Mig Task') },
    ],
  },
  {
    label: 'Scheduler',
    icon: CalendarClock,
    items: [
      { to: '/manager/backups/data', label: t('데이터 백업 관리') },
      { to: '/manager/backups/ddl', label: t('DDL 백업 관리') },
      { to: '/manager/task-jobs', label: 'Task Job' },
    ],
  },
];

/** 매니저 화면 틀 */
export default function ManagerLayout() {
  const isAdmin = useUserStore((state) => state.hasAuthority('ADMIN'));
  // System Job(시스템이 등록한 일정의 주기)은 관리자만 고친다
  const menus = isAdmin
    ? MANAGER_MENUS.map((menu) => (menu.label === 'Scheduler' && 'items' in menu ? { ...menu, items: [...menu.items, { to: '/manager/system-jobs', label: 'System Job' }] } : menu))
    : MANAGER_MENUS;
  return <SideMenuLayout label={t('매니저 메뉴')} title={isAdmin ? t('매니저(관리자)') : t('매니저')} menus={menus} groupsClosedAtStart />;
}
