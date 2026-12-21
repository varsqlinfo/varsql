import type { SideMenuItem } from '@/common/components/layout/SideMenuLayout';
import { FileCode, FileDown, FileUp, KeyRound, Mail, MessageCircleQuestion, UserRound } from 'lucide-react';
import { SideMenuLayout } from '@/common/components/layout/SideMenuLayout';
import { t } from '@/common/i18n';

/** 환경설정 메뉴(기존 user/preferences/_templates/left.jsp) */
export const PREFERENCE_MENUS: SideMenuItem[] = [
  { to: '/user/preferences', label: t('일반'), icon: UserRound, end: true },
  { to: '/user/preferences/password', label: t('비밀번호'), icon: KeyRound },
  { to: '/user/preferences/notes', label: t('쪽지'), icon: Mail },
  { to: '/user/preferences/qna', label: t('문의(QnA)'), icon: MessageCircleQuestion },
  { to: '/user/preferences/sql-files', label: t('SQL 파일'), icon: FileCode },
  { to: '/user/preferences/files/import', label: t('가져온 파일'), icon: FileUp },
  { to: '/user/preferences/files/export', label: t('내보낸 파일'), icon: FileDown },
];

/** 사용자 환경설정 화면 틀(왼쪽 메뉴 + 본문) */
export default function PreferencesLayout() {
  return <SideMenuLayout label={t('환경설정 메뉴')} title={t('환경설정')} menus={PREFERENCE_MENUS} backTo={{ to: '/user', label: t('메인 화면') }} />;
}

/** 환경설정 각 화면의 제목 */
export function PageTitle({ children, description }: { children: string; description?: string }) {
  return (
    <div className="mb-5 border-b pb-3">
      <h1 className="text-lg font-semibold tracking-tight">{children}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}
