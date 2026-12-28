import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

interface OtpQrCodeProps {
  /** QR 에 담을 글(otpauth 주소) */
  value: string;
  /** 스크린 리더용 이름 */
  label: string;
  size?: number;
}

/** QR 바깥의 흰 여백(칸 수). 여백이 없으면 휴대폰이 잘 읽지 못한다 */
const QUIET_ZONE = 4;

/**
 * QR 코드. 칸 정보만 라이브러리에서 받아 svg 로 직접 그린다(HTML 을 끼워 넣지 않는다).
 * 어두운 화면에서도 읽히도록 항상 흰 바탕에 검은 칸으로 그린다.
 */
export function OtpQrCode({ value, label, size = 176 }: OtpQrCodeProps) {
  const { count, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const moduleCount = qr.getModuleCount();
    let d = '';
    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        if (qr.isDark(row, col)) d += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
      }
    }
    return { count: moduleCount + QUIET_ZONE * 2, path: d };
  }, [value]);

  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${count} ${count}`} shapeRendering="crispEdges" className="rounded-md border">
      <rect width={count} height={count} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

/** 인증 앱이 읽는 주소(otpauth). 앱에는 "VarSQL (아이디)" 로 보인다 */
export function otpAuthUri(uid: string, setupKey: string): string {
  const issuer = 'VarSQL';
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${uid}`)}?secret=${setupKey}&issuer=${encodeURIComponent(issuer)}`;
}
