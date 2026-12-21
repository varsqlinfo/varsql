const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': '\'',
  '&#x27;': '\'',
  '&#x2F;': '/',
};

/**
 * 백엔드가 HTML escape 해서 내려준 메시지를 일반 텍스트로 되돌린다.
 * 마크업으로 해석하지 않고 알려진 엔티티만 치환하므로 XSS 위험이 없다(결과는 텍스트 노드로만 출력).
 */
export function unescapeHtml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|#39|#x27|#x2F);/g, (m) => ENTITY_MAP[m] ?? m);
}

/** HTML 특수 문자 escape(&, <, >, ", ') */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
