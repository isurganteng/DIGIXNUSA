export type Role = 'ADMIN' | 'MERCHANT' | 'VISITOR' | 'OPERATOR';

export const ROLES: readonly Role[] = ['ADMIN', 'MERCHANT', 'VISITOR', 'OPERATOR'];

export interface AuthUser {
  sub: string;
  email: string;
  role: Role;
}
