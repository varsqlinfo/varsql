import { Link } from 'react-router';
import { t } from '@/common/i18n';

export default function NotFoundPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <h1 className="text-2xl font-semibold">404</h1>
      <p className="text-muted-foreground">{t('페이지를 찾을 수 없습니다.')}</p>
      <Link className="underline" to="/">{t('처음으로')}</Link>
    </div>
  );
}
