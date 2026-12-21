import type { ClassValue } from 'clsx';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** tailwind class 를 조건부로 합치고 충돌하는 class 는 뒤의 값으로 정리한다(shadcn/ui 와 같음) */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
