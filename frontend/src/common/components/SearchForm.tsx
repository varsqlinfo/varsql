import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

interface SearchFormProps {
  /** 검색 칸 이름(스크린 리더) */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  placeholder?: string;
  /** 검색 칸 앞(구분 선택 등) */
  before?: ReactNode;
  className?: string;
}

/** 검색어 입력 + 검색(Enter) */
export function SearchForm({ label, value, onChange, onSearch, placeholder = t('검색어'), before, className }: SearchFormProps) {
  return (
    <form
      role="search"
      aria-label={label}
      className={cn('flex min-w-48 gap-1', className)}
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
    >
      {before}
      <Input aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <Button type="submit" variant="outline" size="icon" aria-label={t('검색')}><Search /></Button>
    </form>
  );
}
