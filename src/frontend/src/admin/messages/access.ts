import type { Lang } from '../../locale.js';
import type { PermissionKind } from '../grants.js';

export interface AccessMessages {
  revokeConfirm: string;
  heading: string;
  userId: string;
  find: string;
  hint: string;
  noAccount: string;
  badUserId: string;
  lookupFailed: string;
  grantsOf: string;
  ownAccount: string;
  programs: string;
  noProgramGrants: string;
  columns: { program: string; grantedAt: string; grantedBy: string; actions: string; permission: string; status: string };
  noGranter: string;
  program: string;
  pickProgram: string;
  grantProgram: string;
  programsFailed: string;
  global: string;
  describe: Record<PermissionKind, string>;
  held: (when: string) => string;
  notHeld: string;
  grant: string;
  grantLabel: (permission: string) => string;
  revoke: string;
  revokeLabel: (permission: string) => string;
  programPermission: (program: string) => string;
  granted: (permission: string) => string;
  revoked: (permission: string) => string;
  revokeTitle: (permission: string) => string;
  revokeBody: string;
  revokeOwn: string;
}

export const ACCESS_MESSAGES: Record<Lang, AccessMessages> = {
  vi: {
    revokeConfirm: 'Thu hồi quyền',
    heading: 'Quyền của người dùng',
    userId: 'Mã người dùng',
    find: 'Tìm',
    hint: 'Người dùng chép mã này ở trang Cài đặt.',
    noAccount: 'Không có tài khoản nào mang mã này.',
    badUserId: 'Máy chủ không nhận mã này.',
    lookupFailed: 'Chưa tải được quyền của người dùng này.',
    grantsOf: 'Quyền của người dùng',
    ownAccount: 'Tài khoản của bạn',
    programs: 'Quản trị chương trình',
    noProgramGrants: 'Người dùng này chưa quản trị chương trình nào.',
    columns: { program: 'Chương trình', grantedAt: 'Cấp lúc', grantedBy: 'Người cấp', actions: 'Thao tác', permission: 'Quyền', status: 'Trạng thái' },
    noGranter: 'Không ghi nhận',
    program: 'Chương trình',
    pickProgram: 'Chọn chương trình',
    grantProgram: 'Cấp quyền quản trị chương trình',
    programsFailed: 'Chưa tải được danh sách chương trình.',
    global: 'Quyền chung',
    describe: {
      program_admin: 'Sửa nhóm yêu cầu, học phần, lịch của chương trình được cấp',
      catalog_maintainer: 'Thêm, sửa, xóa học phần trong danh mục chung',
      access_manager: 'Cấp và thu hồi mọi quyền',
    },
    held: (when) => `Đang có · cấp lúc ${when}`,
    notHeld: 'Chưa có',
    grant: 'Cấp',
    grantLabel: (permission) => `Cấp quyền ${permission}`,
    revoke: 'Thu hồi',
    revokeLabel: (permission) => `Thu hồi quyền ${permission}`,
    programPermission: (program) => `Quản trị chương trình ${program}`,
    granted: (permission) => `Đã cấp quyền “${permission}”.`,
    revoked: (permission) => `Đã thu hồi quyền “${permission}”.`,
    revokeTitle: (permission) => `Thu hồi quyền “${permission}”?`,
    revokeBody: 'Người dùng này sẽ mất quyền ngay.',
    revokeOwn: 'Đây là tài khoản của bạn.',
  },
  en: {
    revokeConfirm: 'Revoke permission',
    heading: 'User permissions',
    userId: 'User ID',
    find: 'Find',
    hint: 'The user copies it from their Settings page.',
    noAccount: 'No account has this ID.',
    badUserId: 'The server does not accept this ID.',
    lookupFailed: "Could not load this user's permissions.",
    grantsOf: 'Permissions of the user',
    ownAccount: 'Your account',
    programs: 'Program administrator',
    noProgramGrants: 'This user administers no program yet.',
    columns: { program: 'Program', grantedAt: 'Granted', grantedBy: 'Granted by', actions: 'Actions', permission: 'Permission', status: 'Status' },
    noGranter: 'Not recorded',
    program: 'Program',
    pickProgram: 'Choose a program',
    grantProgram: 'Grant program administrator',
    programsFailed: 'Could not load the programs.',
    global: 'Global permissions',
    describe: {
      program_admin: 'Edits the groups, courses and calendar of the granted program',
      catalog_maintainer: 'Adds, edits and deletes courses in the shared catalog',
      access_manager: 'Grants and revokes every permission',
    },
    held: (when) => `Held · granted ${when}`,
    notHeld: 'Not held',
    grant: 'Grant',
    grantLabel: (permission) => `Grant the permission ${permission}`,
    revoke: 'Revoke',
    revokeLabel: (permission) => `Revoke the permission ${permission}`,
    programPermission: (program) => `Program administrator of ${program}`,
    granted: (permission) => `Granted the permission “${permission}”.`,
    revoked: (permission) => `Revoked the permission “${permission}”.`,
    revokeTitle: (permission) => `Revoke “${permission}”?`,
    revokeBody: 'This user loses the permission at once.',
    revokeOwn: 'This is your own account.',
  },
};
