import { writeClipboard } from '@daracl/core/utils';

/** 글을 클립보드에 복사 — @daracl/core 의 writeClipboard 를 쓴다. 복사하지 못하면 오류를 던진다 */
export async function copyText(text: string): Promise<void> {
  if (!(await writeClipboard(text))) throw new Error('clipboard');
}
