import type { SideMenu } from '@/common/components/layout/SideMenuLayout';
import { Bot, Bug, Database, DatabaseZap, Info, ListTree, Mail, Plug, UserCog } from 'lucide-react';
import { SideMenuLayout } from '@/common/components/layout/SideMenuLayout';
import { t } from '@/common/i18n';

/** 관리자 메뉴(기존 admin/_templates/left.jsp) */
export const ADMIN_MENUS: SideMenu[] = [
  { to: '/admin', label: t('Database 관리'), icon: Database, end: true },
  { to: '/admin/managers', label: t('매니저 권한 관리'), icon: UserCog },
  { to: '/admin/database-managers', label: t('Database & 매니저 관리'), icon: DatabaseZap },
  { to: '/admin/error-logs', label: t('에러 로그'), icon: Bug },
  { to: '/admin/drivers', label: t('JDBC 제공자 관리'), icon: Plug },
  // 메일 제목 · 본문 템플릿(새 기능). 로그인 추가 인증(OTP) 메일이 쓴다
  { to: '/admin/content-templates', label: t('내용 템플릿 관리'), icon: Mail },
  // 공통코드(새 기능): 왼쪽 트리에서 상위 코드를 고르고 오른쪽 목록에서 하위 코드를 관리한다
  { to: '/admin/codes', label: t('공통코드 관리'), icon: ListTree },
  {
    // AI 설정(새 기능): Provider 연결 정보, 모델, 프롬프트
    label: t('AI 설정'),
    icon: Bot,
    items: [
      { to: '/admin/ai/providers', label: t('AI Provider') },
      { to: '/admin/ai/models', label: t('AI 모델') },
      { to: '/admin/ai/prompts', label: t('AI 프롬프트') },
    ],
  },
  {
    label: t('환경정보'),
    icon: Info,
    items: [
      { to: '/admin/env/app', label: t('APP 정보') },
      { to: '/admin/env/system', label: t('System 정보') },
    ],
  },
];

/** 관리자 화면 틀 */
export default function AdminLayout() {
  return <SideMenuLayout label={t('관리자 메뉴')} title={t('관리자')} menus={ADMIN_MENUS} groupsClosedAtStart />;
}
