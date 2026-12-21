import { useSearchParams } from 'react-router';
import { EmptyView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';
import { ErdView } from '../workspace/tools/ErdDialog';

/** ERD 만 보는 화면(ERD 보기의 새창보기). 주소: /database/erd?conuid=&schema= */
export default function DbErdPage() {
  const [params] = useSearchParams();
  const conuid = params.get('conuid') ?? '';
  if (!conuid) return <EmptyView title={t('데이터베이스를 선택하세요.')} />;
  return (
    <div className="flex h-full w-full flex-col gap-2 p-3">
      <h1 className="shrink-0 text-lg font-semibold">{t('ERD 보기')}</h1>
      <div className="min-h-0 flex-1">
        <ErdView conuid={conuid} initialSchema={params.get('schema') ?? undefined} newWindow={false} />
      </div>
    </div>
  );
}
