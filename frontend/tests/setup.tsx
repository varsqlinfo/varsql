import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// HugeRTE 는 iframe / contentEditable 을 써서 happy-dom 에서 돌지 않는다. 테스트에서는 같은 이름의 textarea 로 바꾼다
vi.mock('@/common/components/editor/LazyRichEditor', () => ({
  LazyRichEditor: ({ id, label, value, onChange, placeholder }: { id?: string; label: string; value: string; onChange: (html: string) => void; placeholder?: string }) => (
    <textarea id={id} aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

afterEach(() => {
  cleanup();
  document.cookie.split(';').forEach((cookie) => {
    const name = cookie.split('=')[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
});
