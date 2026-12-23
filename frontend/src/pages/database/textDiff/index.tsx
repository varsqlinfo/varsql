import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { takeTextDiffOriginal, TextDiffView } from '../workspace/tools/AboutDialogs';

/** Text Diff 만 보는 화면(도구 > Text Diff, 편집기 메뉴 Diff 의 새 창). 주소: /database/text-diff[?key=] */
export default function DbTextDiffPage() {
  const [params] = useSearchParams();
  // 편집기에서 넘긴 원본 글(한 번만 읽는다)
  const [original] = useState(() => takeTextDiffOriginal(params.get('key')));
  return (
    <div className="flex h-full w-full flex-col gap-2 p-3">
      <h1 className="shrink-0 text-lg font-semibold">Text Diff</h1>
      <div className="min-h-0 flex-1">
        <TextDiffView original={original} />
      </div>
    </div>
  );
}
