/** 권한(AuthorityTypeImpl). 높은 권한 순 */
export type Authority = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';

/** 로그인 사용자 정보(백엔드 LoginUserInfo) */
export interface LoginUser {
  viewid: string;
  uid: string;
  fullname: string;
  email?: string | null;
  locale?: string | null;
  topAuthority: Authority;
  mainPage?: string | null;
  roles: Authority[];
}
