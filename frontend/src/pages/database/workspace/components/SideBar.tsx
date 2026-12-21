import type { ReactNode } from 'react';
import { cn } from '@/common/utils/cn';

/**
 * 패널 왼쪽 세로 줄의 항목 하나. 버튼을 누르면 줄 옆에 render 의 패널이 펴진다.
 * 새 기능은 그 패널의 sideItems(SqlEditorPanel, SqlResultPanel)에 항목을 더하면 된다(버튼 / 패널 / 기억이 따라온다).
 */
export interface SideItem {
  /** 기억할 때 쓰는 이름(바꾸지 않는다) */
  id: string;
  /** 버튼 글자(아이콘 아래, 짧게) */
  label: string;
  /** 풍선 도움말 / 스크린 리더 이름(없으면 label) */
  title?: string;
  icon?: ReactNode;
  /** 패널 내용. 펴져 있을 때만 그린다 */
  render: () => ReactNode;
}

/** 세로 줄마다 기억하는 이름 */
export const SIDE_KEYS = { editor: 'varsql.editorSide.active', result: 'varsql.resultSide.active', aiPanel: 'varsql.aiSql.open' } as const;
type SideKey = (typeof SIDE_KEYS)[keyof typeof SIDE_KEYS];

/** 펴 둔 항목(없으면 null). 브라우저에 기억한다(기존 screenSetting.sqlFileConfig.enable) */
export function readSide(key: SideKey): string | null {
  try {
    return localStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

export function writeSide(key: SideKey, id: string | null) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // 저장소를 쓰지 못하면 이번 화면에서만 유지한다
  }
}

interface SideBarProps {
  items: SideItem[];
  /** 펴진 항목 id(없으면 null) */
  active: string | null;
  onChange: (id: string | null) => void;
  /** 세로 줄을 둘 쪽(기본 왼쪽). 오른쪽이면 패널은 줄의 왼쪽에 펴진다 */
  side?: 'left' | 'right';
}

/** 패널 왼쪽(또는 오른쪽) 끝의 세로 버튼 줄(너비 40px) + 고른 항목의 패널. 같은 버튼을 다시 누르면 접는다 */
export function SideBar({ items, active, onChange, side = 'left' }: SideBarProps) {
  const current = items.find((item) => item.id === active);
  return (
    <>
      <div
        role="toolbar"
        aria-orientation="vertical"
        // 오른쪽이면 버튼 줄만 맨 뒤로 보낸다(패널은 본문과 줄 사이)
        className={cn('flex w-10 shrink-0 flex-col items-stretch gap-0.5 bg-muted/40 py-0.5', side === 'right' ? 'order-last border-l' : 'border-r')}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === active}
            aria-label={item.title ?? item.label}
            title={item.title ?? item.label}
            className={cn(
              'flex flex-col items-center gap-1 rounded-sm py-1.5 text-[11px] leading-none font-medium hover:bg-accent hover:text-foreground [&_svg]:size-4 [&_svg]:shrink-0',
              item.id === active ? 'bg-accent text-foreground' : 'text-muted-foreground',
            )}
            onClick={() => onChange(item.id === active ? null : item.id)}
          >
            {item.icon}
            <span className="max-w-full truncate px-0.5">{item.label}</span>
          </button>
        ))}
      </div>
      {current && <div className="flex min-h-0 shrink-0" data-side={current.id}>{current.render()}</div>}
    </>
  );
}
