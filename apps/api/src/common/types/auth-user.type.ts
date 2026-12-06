export type UserRole =
  | 'MAIN_ADMIN'
  | 'BRANCH_ADMIN'
  | 'SUPERVISOR'
  | 'DRIVER'
  | 'CONDUCTOR'
  | 'ATTENDANT';

export interface AuthUser {
  id: string;
  branchId: string;
  role: UserRole;
  name: string;
  deviceId?: string;
}
