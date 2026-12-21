import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { t } from '.';

/**
 * t() 처럼 옮기고 {0}, {1} 자리에 JSX(코드, 굵은 글씨 등)를 넣는다. 문장을 조각내지 않아 언어마다 어순을 바꿀 수 있다.
 * tn('{0} 을 눌러 다시 만드세요.', <b>기본값으로</b>)
 */
export function tn(text: string, ...nodes: ReactNode[]): ReactNode {
  const parts = t(text).split(/\{(\d+)\}/);
  return parts.map((part, index) => (index % 2 === 0 ? part : <Fragment key={index}>{nodes[Number(part)]}</Fragment>));
}
