import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/common/utils/cn';

export interface MenuEntry {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  /** 하위 메뉴 대신 구역 제목 */
  heading?: boolean;
  /** 구분선 */
  divider?: boolean;
  shortcut?: string;
  /** 하위 메뉴(마우스를 올리거나 → 키로 옆에 연다. 기존 header-dropdown-submenu) */
  children?: MenuEntry[];
}

/** 이 메뉴 목록의 항목만(하위 메뉴 안 항목 제외) */
function ownItems(list: HTMLElement | null): HTMLButtonElement[] {
  return Array.from(list?.querySelectorAll<HTMLButtonElement>(':scope > [role=menuitem]:not([disabled]), :scope > [data-submenu] > [role=menuitem]:not([disabled])') ?? []);
}

/** 하위 메뉴가 있는 항목: 마우스를 올리면 옆에 열고, 벗어나면 닫는다 */
function SubmenuItem({ entry, onDone }: { entry: MenuEntry; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  // 화면 기준(fixed) 위치: 부모 메뉴가 스크롤(overflow) 영역이어도 잘리지 않는다
  const [position, setPosition] = useState<{ top: number; left?: number; right?: number }>({ top: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = (focusFirst = false) => {
    window.clearTimeout(timer.current);
    const rect = wrapRef.current?.getBoundingClientRect();
    // 오른쪽에 자리가 없으면 왼쪽으로
    if (rect) {
      setPosition(rect.right + 220 > window.innerWidth
        ? { top: rect.top - 4, right: window.innerWidth - rect.left + 2 }
        : { top: rect.top - 4, left: rect.right + 2 });
    }
    setOpen(true);
    if (focusFirst) window.setTimeout(() => ownItems(listRef.current)[0]?.focus(), 0);
  };
  // 대각선으로 옮겨 가는 동안 닫히지 않게 조금 기다린다
  const hide = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // 아래로 넘치면 위로 올린다
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !list) return;
    const overflow = list.getBoundingClientRect().bottom - (window.innerHeight - 4);
    if (overflow > 0) setPosition((value) => ({ ...value, top: Math.max(4, value.top - overflow) }));
  }, [open]);

  return (
    <div ref={wrapRef} data-submenu="" className="relative" onMouseEnter={() => show()} onMouseLeave={hide}>
      <button
        ref={buttonRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={entry.disabled}
        className={cn('flex w-full items-center rounded px-2 py-1.5 text-left text-xs hover:bg-accent focus:bg-accent focus:outline-none disabled:opacity-50', open && 'bg-accent')}
        onClick={() => show(true)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            show(true);
          }
        }}
      >
        <span className="flex-1">{entry.label}</span>
        <ChevronRight className="ml-4 size-3.5 text-muted-foreground" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={listRef}
          role="menu"
          aria-label={entry.label}
          style={position}
          className="menu-pop fixed z-50 min-w-48 rounded-lg border bg-card p-1 text-card-foreground shadow-md"
          onKeyDown={(event) => {
            const nodes = ownItems(listRef.current);
            const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
            if (event.key === 'ArrowDown') {
              nodes[(index + 1) % nodes.length]?.focus();
            } else if (event.key === 'ArrowUp') {
              nodes[(index - 1 + nodes.length) % nodes.length]?.focus();
            } else if (event.key === 'ArrowLeft' || event.key === 'Escape') {
              setOpen(false);
              buttonRef.current?.focus();
            } else {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <MenuItems items={entry.children ?? []} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

/** 메뉴 항목 목록(구역 제목, 구분선, 하위 메뉴) */
function MenuItems({ items, onDone }: { items: MenuEntry[]; onDone: () => void }) {
  return (
    <>
      {items.map((entry, index) => {
        const key = `${index}-${entry.label}`;
        if (entry.divider) return <div key={key} role="separator" className="my-1 h-px bg-border" />;
        if (entry.heading) return <div key={key} role="presentation" className="px-2 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground">{entry.label}</div>;
        if (entry.children) return <SubmenuItem key={key} entry={entry} onDone={onDone} />;
        return (
          <button
            key={key}
            type="button"
            role="menuitem"
            disabled={entry.disabled}
            className="flex w-full items-center rounded px-2 py-1.5 text-left text-xs hover:bg-accent focus:bg-accent focus:outline-none disabled:opacity-50"
            onClick={() => {
              onDone();
              entry.onSelect?.();
            }}
          >
            <span className="flex-1">{entry.label}</span>
            {entry.shortcut && <span className="ml-4 text-[11px] text-muted-foreground">{entry.shortcut}</span>}
          </button>
        );
      })}
    </>
  );
}

/**
 * 메뉴 버튼(기존 상단 메뉴). 키보드: Enter / Space / ↓ 로 열고 ↑ ↓ 로 이동, Esc 로 닫고 버튼으로 초점 복귀.
 */
export function MenuButton({ label, icon, items, className, caret = true }: {
  label: string;
  icon?: ReactNode;
  items: MenuEntry[];
  className?: string;
  /** 버튼 옆 아래 화살표. 상단 메뉴바(1단계 메뉴)는 기존 화면처럼 감춘다 */
  caret?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const focusItem = (index: number) => {
    const nodes = ownItems(listRef.current);
    if (nodes.length === 0) return;
    nodes[(index + nodes.length) % nodes.length].focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    focusItem(0);
    const onPointer = (event: PointerEvent) => {
      if (!listRef.current?.contains(event.target as Node) && !buttonRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 text-xs whitespace-nowrap hover:bg-accent aria-expanded:bg-accent [&_svg]:size-3.5"
        onClick={() => {
          // 스크롤 영역(overflow) 안에서도 잘리지 않게 화면 기준(fixed)으로 띄운다
          const rect = buttonRef.current?.getBoundingClientRect();
          if (rect) setPosition({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 220)), top: rect.bottom + 4 });
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            const rect = buttonRef.current?.getBoundingClientRect();
            if (rect) setPosition({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 220)), top: rect.bottom + 4 });
            setOpen(true);
          }
        }}
      >
        {icon}
        {label}
        {caret && <ChevronDown />}
      </button>
      {open && (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={label}
          style={position}
          className="menu-pop fixed z-50 min-w-52 rounded-lg border bg-card p-1 text-card-foreground shadow-md"
          onKeyDown={(event) => {
            const nodes = ownItems(listRef.current);
            const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusItem(index + 1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              focusItem(index - 1);
            } else if (event.key === 'Tab') {
              setOpen(false);
            }
          }}
        >
          <MenuItems items={items} onDone={close} />
        </div>
      )}
    </div>
  );
}

/**
 * 위치를 받아 띄우는 메뉴(오른쪽 클릭 / Shift+F10). 열리면 첫 항목에 초점, Esc 나 바깥 누르면 닫는다.
 */
export function ContextMenu({ x, y, items, label, onClose }: { x: number; y: number; items: MenuEntry[]; label: string; onClose: () => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    ownItems(listRef.current)[0]?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!listRef.current?.contains(event.target as Node)) onCloseRef.current();
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  // 화면 밖으로 나가지 않게: 그린 뒤 실제 크기로 다시 맞춘다(사용자 템플릿 등으로 길어질 수 있다)
  const [position, setPosition] = useState({ left: Math.max(4, Math.min(x, window.innerWidth - 230)), top: y });
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPosition({
      left: Math.max(4, Math.min(x, window.innerWidth - width - 4)),
      top: Math.max(4, Math.min(y, window.innerHeight - height - 4)),
    });
  }, [x, y, items.length]);

  // 패널 / 레이아웃의 쌓임 맥락(헤더 아래로 깔림)을 벗어나도록 body 에 그린다
  return createPortal(
    <div
      ref={listRef}
      role="menu"
      aria-label={label}
      style={{ ...position, maxHeight: 'calc(100vh - 8px)' }}
      className="menu-pop fixed z-50 min-w-52 overflow-y-auto rounded-lg border bg-card p-1 text-card-foreground shadow-md"
      onKeyDown={(event) => {
        const nodes = ownItems(listRef.current);
        const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault();
          onClose();
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          nodes[(index + 1) % nodes.length]?.focus();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          nodes[(index - 1 + nodes.length) % nodes.length]?.focus();
        }
      }}
    >
      <MenuItems items={items} onDone={onClose} />
    </div>,
    document.body,
  );
}
