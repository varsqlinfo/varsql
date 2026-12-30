import type { GridDropdown } from '@/common/components/grid/ListGrid';
import { useEffect, useMemo, useState } from 'react';
import { t } from '@/common/i18n';
import { fetchDatabases } from '../apis';

/** 전체 DB 를 뜻하는 vconnid(서버 규칙) */
export const ALL_DATABASES = 'ALL';

/** 목록 grid toolbar 의 DB 선택 상자(전체 DB + 내가 쓰는 DB) */
export function useDatabaseDropdown(vconnid: string, onChange: (vconnid: string) => void): GridDropdown {
  const [options, setOptions] = useState<{ label: string; value: string }[]>([]);

  useEffect(() => {
    fetchDatabases().then((databases) => setOptions(databases.map((db) => ({ label: db.name, value: db.vconnid })))).catch(() => setOptions([]));
  }, []);

  return useMemo(() => ({
    name: 'vconnid',
    label: t('데이터베이스'),
    width: 170,
    options: [{ label: t('전체 DB'), value: ALL_DATABASES }, ...options],
    value: vconnid,
    onChange,
  }), [options, vconnid, onChange]);
}
