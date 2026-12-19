import { applyDecorators, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiOkResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiTags, ApiUnsupportedMediaTypeResponse } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { StrictBody, UuidParam } from '../common/api-requests.js';
import { User } from '../users/user.entity.js';
import { ImportRejectedDto } from './admin-errors.js';
import { AdminErrors } from '../admin-access/admin-error-responses.js';
import { CATALOG_COURSES_HEADER, CSV_MAX_ALL_RECORDS, CSV_MAX_BYTES, CSV_MAX_RECORDS, GROUP_LINKS_HEADER, inMiB } from './csv-file.js';
import { CatalogImportPreviewDto, GroupLinkImportPreviewDto, ImportConfirmRequestDto, ImportPreviewRequestDto, ImportResultDto } from './csv-import.dto.js';
import { CsvImportService } from './csv-import.service.js';
import { CATALOG_IMPORTS, COHORT_IMPORTS, IMPORT_JSON_LIMIT_BYTES } from './import-body-limit.js';

const REFUSED_FILE = '`validation_failed`: the file is malformed, has another header or (on confirm) has a row error; `errors` says where. Also an unknown body field. Nothing is saved.';
const TOO_LARGE = `\`payload_too_large\`: the JSON body is over ${inMiB(IMPORT_JSON_LIMIT_BYTES)}, the CSV over ${inMiB(CSV_MAX_BYTES)} of UTF-8, or it has more than ${CSV_MAX_RECORDS.toLocaleString('en')} data records or ${CSV_MAX_ALL_RECORDS.toLocaleString('en')} records in all, empty ones included. A caller without a session or without the grant this route needs is limited to 100 KiB of JSON, like on every other route. Nothing is saved.`;
const COMPRESSED = '`unsupported_content_encoding`: the request has a Content-Encoding. These routes never inflate a body.';
const STALE = '`impact_changed`: the file, the saved values or the references differ from the reviewed preview. Nothing is saved; preview again.';
const ImportErrors = () =>
  applyDecorators(
    ApiBadRequestResponse({ type: ImportRejectedDto, description: REFUSED_FILE }),
    ApiPayloadTooLargeResponse({ type: ApiErrorDto, description: TOO_LARGE }),
    ApiUnsupportedMediaTypeResponse({ type: ApiErrorDto, description: COMPRESSED }),
  );

const PREVIEW = 'Writes nothing. A row error does not fail the request: it is listed in `errors`, and `reviewVersion` is null.';
const CONFIRM = 'Saves the whole file in one transaction, or nothing. Rows the file does not name are left as they are.';

@ApiTags('curriculum-admin')
@Authenticated()
@AdminErrors()
@Controller()
export class CsvImportController {
  constructor(private readonly imports: CsvImportService) {}

  @Post(`${CATALOG_IMPORTS}/preview`)
  @HttpCode(200)
  @ImportErrors()
  @ApiOperation({ summary: `Preview a catalog courses file. Header: ${CATALOG_COURSES_HEADER.join(',')}`, description: PREVIEW })
  @ApiBody({ type: ImportPreviewRequestDto })
  @ApiOkResponse({ type: CatalogImportPreviewDto })
  previewCatalog(@CurrentUser() user: User, @StrictBody() dto: ImportPreviewRequestDto): Promise<CatalogImportPreviewDto> {
    return this.imports.previewCatalog(user.id, dto);
  }

  @Post(`${CATALOG_IMPORTS}/confirm`)
  @HttpCode(200)
  @ImportErrors()
  @ApiOperation({ summary: 'Save a previewed catalog courses file', description: CONFIRM })
  @ApiBody({ type: ImportConfirmRequestDto })
  @ApiOkResponse({ type: ImportResultDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: STALE })
  confirmCatalog(@CurrentUser() user: User, @StrictBody() dto: ImportConfirmRequestDto): Promise<ImportResultDto> {
    return this.imports.confirmCatalog(user.id, dto);
  }

  @Post(`${COHORT_IMPORTS}/preview`)
  @HttpCode(200)
  @ImportErrors()
  @ApiOperation({ summary: `Preview a group-links file for this cohort. Header: ${GROUP_LINKS_HEADER.join(',')}`, description: PREVIEW })
  @ApiBody({ type: ImportPreviewRequestDto })
  @ApiOkResponse({ type: GroupLinkImportPreviewDto })
  previewLinks(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @StrictBody() dto: ImportPreviewRequestDto,
  ): Promise<GroupLinkImportPreviewDto> {
    return this.imports.previewLinks(user.id, programId, curriculumId, dto);
  }

  @Post(`${COHORT_IMPORTS}/confirm`)
  @HttpCode(200)
  @ImportErrors()
  @ApiOperation({ summary: 'Save a previewed group-links file for this cohort', description: CONFIRM })
  @ApiBody({ type: ImportConfirmRequestDto })
  @ApiOkResponse({ type: ImportResultDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: STALE })
  confirmLinks(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @StrictBody() dto: ImportConfirmRequestDto,
  ): Promise<ImportResultDto> {
    return this.imports.confirmLinks(user.id, programId, curriculumId, dto);
  }
}
