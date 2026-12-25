export const COMMON_ERROR_CODES = {
  validationFailed: 'validation_failed',
  notFound: 'not_found',
  payloadTooLarge: 'payload_too_large',
  unsupportedContentEncoding: 'unsupported_content_encoding',
} as const;

export const CURRICULUM_ADMIN_ERROR_CODES = {
  duplicateName: 'duplicate_name',
  duplicateCode: 'duplicate_code',
  duplicateCohort: 'duplicate_cohort',
  duplicateInternship: 'duplicate_internship',
  referencedItem: 'referenced_item',
  lastAccessManager: 'last_access_manager',
  recipientDeletionPending: 'recipient_deletion_pending',
  prerequisiteCycle: 'prerequisite_cycle',
  impactConfirmationRequired: 'impact_confirmation_required',
  impactChanged: 'impact_changed',
  listChanged: 'list_changed',
} as const;

export const ADMIN_ACCESS_ERROR_CODES = {
  permissionRequired: 'permission_required',
  accountDeletionPending: 'account_deletion_pending',
} as const;
