import { t } from '@/common/i18n';
import { QnaBoard } from '@/pages/user/qna/QnaBoard';
import { PageTitle } from '../index';

/** 문의(QnA) */
export default function QnaPage() {
  return (
    <section>
      <PageTitle description={t('관리자에게 문의하고 답변을 확인합니다.')}>{t('문의(QnA)')}</PageTitle>
      <QnaBoard scope="user" />
    </section>
  );
}
