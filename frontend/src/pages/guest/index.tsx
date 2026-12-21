import { Card, CardDescription, CardHeader, CardTitle } from '@/common/components/ui/card';
import { t } from '@/common/i18n';
import { QnaBoard } from '@/pages/user/qna/QnaBoard';
import { useUserStore } from '@/stores/user';

/**
 * 승인 대기 사용자(GUEST) 첫 화면(기존 guest/guestMain.jsp): 안내 + 관리자 문의(/api/guest/qna).
 */
export default function GuestPage() {
  const user = useUserStore((state) => state.user);
  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-5 overflow-auto p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('승인 대기 중')}</CardTitle>
          <CardDescription>
            {t('{0}님의 계정은 아직 관리자 승인 전입니다. 승인되면 다시 로그인해서 데이터베이스를 사용할 수 있습니다. 궁금한 점은 아래 문의로 남겨 주세요.', user?.fullname)}
          </CardDescription>
        </CardHeader>
      </Card>
      <section aria-labelledby="guest-qna-title">
        <h2 id="guest-qna-title" className="mb-3 text-lg font-semibold">{t('관리자 문의')}</h2>
        <QnaBoard scope="guest" />
      </section>
    </div>
  );
}
