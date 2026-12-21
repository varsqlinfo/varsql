import type { KeyboardEvent } from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { isDirty, useSqlTabs } from '../sqlTabs';

interface SqlFileTabsProps {
  onClose: (sqlId: string) => void;
  onCloseOthers: (sqlId: string) => void;
  onCloseAll: () => void;
  onRename: (sqlId: string) => void;
  onMove: (sqlId: string, toIndex: number) => void;
}

/**
 * SQL 파일 탭(기존 pubTab). 끌어서 순서를 바꾸고, 탭 메뉴(…)로 이름 바꾸기 / 옮기기 / 다른 탭 닫기 / 모두 닫기.
 * 키보드: 탭에서 ← → 로 이동, Ctrl+Shift+← → 로 순서 바꾸기, Delete 로 닫기.
 */
export function SqlFileTabs({ onClose, onCloseOthers, onCloseAll, onRename, onMove }: SqlFileTabsProps) {
  const tabs = useSqlTabs((state) => state.tabs);
  const activeId = useSqlTabs((state) => state.activeId);
  const activate = useSqlTabs((state) => state.activate);
  const [dragId, setDragId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeIndex = tabs.findIndex((tab) => tab.sqlId === activeId);

  useEffect(() => {
    if (!menuOpen) return undefined;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.parentElement?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const focusTab = (sqlId: string) => {
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-sql-id="${CSS.escape(sqlId)}"]`)?.focus());
  };

  const onTabKeyDown = (event: KeyboardEvent, index: number) => {
    const tab = tabs[index];
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      if (event.ctrlKey && event.shiftKey) {
        onMove(tab.sqlId, index + step);
        focusTab(tab.sqlId);
        return;
      }
      const next = tabs[(index + step + tabs.length) % tabs.length];
      activate(next.sqlId);
      focusTab(next.sqlId);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      onClose(tab.sqlId);
    }
  };

  const menuAction = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  if (tabs.length === 0) return null;

  return (
    <div className="flex h-8 shrink-0 items-stretch border-b bg-muted/30">
      <div ref={listRef} role="tablist" aria-label={t('SQL 파일')} className="flex min-w-0 flex-1 overflow-x-auto">
        {tabs.map((tab, index) => {
          const active = tab.sqlId === activeId;
          const dirty = isDirty(tab);
          return (
            <div
              key={tab.sqlId}
              className={cn(
                'group flex max-w-48 shrink-0 items-center border-r text-xs',
                active ? 'bg-background font-medium' : 'text-muted-foreground hover:bg-background/60',
                dragId === tab.sqlId && 'opacity-50',
              )}
              draggable
              onDragStart={(event) => {
                setDragId(tab.sqlId);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', tab.sqlId);
              }}
              onDragEnd={() => setDragId(null)}
              onDragOver={(event) => {
                if (dragId) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragId && dragId !== tab.sqlId) onMove(dragId, index);
                setDragId(null);
              }}
            >
              <button
                type="button"
                role="tab"
                data-sql-id={tab.sqlId}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                title={tab.sqlTitle}
                className="min-w-0 truncate py-1 pr-1 pl-2"
                onClick={() => activate(tab.sqlId)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {dirty && <span aria-hidden="true" className="mr-1 text-primary">●</span>}
                {tab.sqlTitle}
                {dirty && (
                  <span className="sr-only">
                    {' '}
                    {t(' (저장 안 됨)')}
                  </span>
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={t('{0} 닫기', tab.sqlTitle)}
                className="mr-1 rounded p-0.5 opacity-60 group-hover:opacity-100 hover:bg-muted"
                onClick={() => onClose(tab.sqlId)}
              >
                <X className="size-3" />
              </button>
            </div>
          );
        })}
      </div>
      <div className="relative shrink-0 border-l">
        <Button variant="ghost" size="icon" className="h-full rounded-none" aria-label={t('탭 메뉴')} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
          <MoreHorizontal />
        </Button>
        {menuOpen && activeId && (
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('탭 메뉴')}
            className="absolute top-full right-0 z-30 mt-1 w-44 rounded-md border bg-background py-1 text-sm shadow-lg"
            onKeyDown={(event) => {
              const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
              const index = items.indexOf(document.activeElement as HTMLElement);
              if (event.key === 'Escape') {
                event.stopPropagation();
                setMenuOpen(false);
              } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
              }
            }}
          >
            <MenuItem onClick={() => menuAction(() => onRename(activeId))}>{t('이름 바꾸기')}</MenuItem>
            <MenuItem disabled={activeIndex <= 0} onClick={() => menuAction(() => onMove(activeId, activeIndex - 1))}>{t('왼쪽으로 옮기기')}</MenuItem>
            <MenuItem disabled={activeIndex >= tabs.length - 1} onClick={() => menuAction(() => onMove(activeId, activeIndex + 1))}>{t('오른쪽으로 옮기기')}</MenuItem>
            <MenuItem onClick={() => menuAction(() => onClose(activeId))}>{t('닫기')}</MenuItem>
            <MenuItem disabled={tabs.length < 2} onClick={() => menuAction(() => onCloseOthers(activeId))}>{t('다른 탭 닫기')}</MenuItem>
            <MenuItem onClick={() => menuAction(onCloseAll)}>{t('모두 닫기')}</MenuItem>
          </div>
        )}
      </div>
    </div>
  );
}

function MenuItem({ children, disabled, onClick }: { children: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" tabIndex={-1} disabled={disabled} className="block w-full px-3 py-1.5 text-left hover:bg-muted focus:bg-muted focus:outline-none disabled:opacity-40" onClick={onClick}>
      {children}
    </button>
  );
}
