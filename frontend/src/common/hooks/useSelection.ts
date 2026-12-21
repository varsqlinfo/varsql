import { useCallback, useEffect, useMemo, useState } from 'react';

/** 목록 체크 선택. 목록(ids)이 바뀌면 없는 항목의 선택을 지운다 */
export function useSelection(ids: string[]) {
  const [selected, setSelected] = useState<string[]>([]);
  const idsKey = ids.join('\u0000');

  useEffect(() => {
    setSelected((prev) => prev.filter((id) => ids.includes(id)));
    // ids 내용이 바뀔 때만
  }, [idsKey]);

  const allSelected = ids.length > 0 && ids.every((id) => selected.includes(id));
  const toggle = useCallback((id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id])), []);
  const toggleAll = useCallback(() => setSelected(allSelected ? [] : ids), [allSelected, ids]);
  const clear = useCallback(() => setSelected([]), []);
  const isSelected = useMemo(() => new Set(selected), [selected]);

  return { selected, allSelected, toggle, toggleAll, clear, isSelected: (id: string) => isSelected.has(id) };
}
