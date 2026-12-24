import type { GlobalGrantDto, PermissionRequiredDto, ProgramGrantDto, UserGrantsDto } from '../api-contract.generated.js';
import { requestAsUser } from '../auth/store.js';

export type UserGrants = UserGrantsDto;
export type ProgramGrant = ProgramGrantDto;
export type GlobalGrant = GlobalGrantDto;
export type GlobalPermission = GlobalGrant['permission'];
export const GLOBAL_PERMISSIONS = ['catalog_maintainer', 'access_manager'] as const satisfies readonly GlobalPermission[];
export type PermissionKind = PermissionRequiredDto['permission'];
export const PERMISSION_KINDS = ['program_admin', ...GLOBAL_PERMISSIONS] as const satisfies readonly PermissionKind[];

export const fetchOwnGrants = () => requestAsUser<UserGrants>('GET', '/admin/grants');
