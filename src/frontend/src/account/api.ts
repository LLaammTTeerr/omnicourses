import type { DeleteAccountDto, DeletionScheduledDto, UpdateProfileDto } from '../api-contract.generated.js';
import { segment } from '../api.js';
import type { Session, User } from '../auth/api.js';
import { requestAsUser, sendAsUser } from '../auth/store.js';

export const STUDENT_ID_PATTERN = /^[0-9]{8}$/;
export const CLASS_NAME_MAX_LENGTH = 32;

export const DELETION_GRACE_DAYS = 30;

export const listSessions = () => requestAsUser<Session[]>('GET', '/auth/sessions');
export const revokeOtherSessions = () => requestAsUser<void>('DELETE', '/auth/sessions/others');
export const revokeSession = (id: string) => requestAsUser<void>('DELETE', `/auth/sessions/${segment(id)}`);

export const EXPORT_FILE_NAME = 'omnicourse-account.json';

export async function exportAccount(): Promise<Blob> {
  return (await sendAsUser('GET', '/users/me/export')).blob();
}

export const updateProfile = (body: UpdateProfileDto) => requestAsUser<User>('PATCH', '/users/me', { body });

export const deleteAccount = (body: DeleteAccountDto) => requestAsUser<DeletionScheduledDto>('DELETE', '/users/me', { body });

export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
