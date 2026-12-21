import type { PreferenceDatabase } from '../apis';
import { Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { fetchDatabases } from '../apis';

/** 전체 DB 를 뜻하는 vconnid(서버 규칙) */
export const ALL_DATABASES = 'ALL';

interface ListToolbarProps {
  vconnid: string;
  onVconnidChange: (vconnid: string) => void;
  keyword: string;
  onKeywordChange: (keyword: string) => void;
  onSearch: () => void;
  onDelete: () => void;
  searchLabel: string;
}

/** 파일 목록 위 조건(DB 선택, 검색, 삭제) */
export function ListToolbar({ vconnid, onVconnidChange, keyword, onKeywordChange, onSearch, onDelete, searchLabel }: ListToolbarProps) {
  const [databases, setDatabases] = useState<PreferenceDatabase[]>([]);

  useEffect(() => {
    fetchDatabases().then(setDatabases).catch(() => setDatabases([]));
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label={t('데이터베이스')} className="w-44" value={vconnid} onChange={(e) => onVconnidChange(e.target.value)}>
        <option value={ALL_DATABASES}>{t('전체 DB')}</option>
        {databases.map((db) => <option key={db.vconnid} value={db.vconnid}>{db.name}</option>)}
      </Select>
      <form
        role="search"
        className="flex min-w-48 flex-1 gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
      >
        <Input aria-label={searchLabel} placeholder={t('검색어')} value={keyword} onChange={(e) => onKeywordChange(e.target.value)} />
        <Button type="submit" variant="outline" size="icon" aria-label={t('검색')}><Search /></Button>
      </form>
      <Button variant="outline" size="sm" onClick={onDelete}>
        <Trash2 />
        {t('삭제')}
      </Button>
    </div>
  );
}
