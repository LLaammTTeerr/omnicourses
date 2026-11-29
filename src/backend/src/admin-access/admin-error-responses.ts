import { applyDecorators } from '@nestjs/common';
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiProperty } from '@nestjs/swagger';
import { ApiErrorDto, ValidationFailedDto } from '../common/api-errors.js';
import type { PermissionKind } from './grants.js';

class PermissionRequiredDto extends ApiErrorDto {
  @ApiProperty({ enum: ['program_admin', 'catalog_maintainer', 'access_manager'], description: 'The grant the caller lacks' })
  permission!: PermissionKind;
}

export const AdminErrors = ({ notFound = true, body = false }: { notFound?: boolean; body?: boolean } = {}) =>
  applyDecorators(
    ApiBadRequestResponse({ type: body ? ValidationFailedDto : ApiErrorDto, description: '`validation_failed`: a malformed ID or code, an unknown field or an invalid value; nothing is saved' }),
    ApiForbiddenResponse({ type: PermissionRequiredDto, description: '`permission_required`: the caller lacks the grant this needs; `account_deletion_pending`' }),
    ...(notFound ? [ApiNotFoundResponse({ type: ApiErrorDto, description: '`not_found`: nothing with this ID or code within the authorised scope' })] : []),
  );
