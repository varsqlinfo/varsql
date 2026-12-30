import { useEffect, useState } from 'react';
import { ADMIN_ROW_HEIGHT } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { displayValue, KeyValueTable } from '@/common/components/KeyValueTable';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { LoadingView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchAppConfig, fetchSystemInfo } from '../apis';

function useLoad(load: () => Promise<Record<string, unknown>>) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    load().then(setData).catch((e: Error) => setError(e.message));
  }, [load]);
  return { data, error };
}

const ENV_FIELDS = [
  { name: 'key', label: t('이름'), width: 260 },
  { name: 'value', label: t('값'), width: 600 },
];

/** 이름 / 값 grid */
function EnvGrid({ label, data }: { label: string; data: Record<string, unknown> | null }) {
  const items = Object.entries(data ?? {}).map(([key, value]) => ({ key, value: displayValue(value) }));
  return <ListGrid label={label} fields={ENV_FIELDS} items={items} rowIdField="key" rowHeight={ADMIN_ROW_HEIGHT} height={640} />;
}

/** APP 설정 정보(기존 admin/env/appEnv.jsp). 비밀번호는 서버가 내려주지 않는다 */
export function AppEnvPage() {
  const { data, error } = useLoad(fetchAppConfig);
  return (
    <section>
      <PageHeader title={t('APP 정보')} description={t('varsql.properties 와 연결 설정(비밀번호 제외).')} />
      {error && <FormAlert type="error">{error}</FormAlert>}
      {/* db / mail 같은 객체 값은 칸 안에 하위 표로 펼친다 */}
      {data ? <KeyValueTable label={t('APP 정보')} data={data} /> : !error && <LoadingView className="py-10" />}
    </section>
  );
}

/** 시스템 정보(기존 admin/env/systemInfo.jsp) */
export function SystemInfoPage() {
  const { data, error } = useLoad(fetchSystemInfo);
  return (
    <section>
      <PageHeader title={t('System 정보')} />
      {error && <FormAlert type="error">{error}</FormAlert>}
      <EnvGrid label={t('System 정보')} data={data} />
    </section>
  );
}
