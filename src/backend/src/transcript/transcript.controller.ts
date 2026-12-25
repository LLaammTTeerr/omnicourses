import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBadRequestResponse, ApiConflictResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { User } from '../users/user.entity.js';
import { SaveTranscriptDto, TranscriptDto } from './transcript.dto.js';
import { TranscriptService } from './transcript.service.js';

@ApiTags('users')
@Authenticated()
@Controller('users/me/transcript')
export class TranscriptController {
  constructor(private readonly transcript: TranscriptService) {}

  @Get()
  @ApiOkResponse({ type: TranscriptDto, description: 'The saved transcript, oldest term first; no rows if none is saved.' })
  get(@CurrentUser() user: User): Promise<TranscriptDto> {
    return this.transcript.savedFor(user.id);
  }

  @Put()
  @ApiOkResponse({ type: TranscriptDto, description: 'The reviewed rows replace the whole saved transcript.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'A row is invalid or incomplete; nothing is saved' })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`transcript_changed`: the transcript was saved again after the copy that `expectedUpdatedAt` names, for example on another device; nothing is changed. Load the transcript again.' })
  replace(@CurrentUser() user: User, @Body() dto: SaveTranscriptDto): Promise<TranscriptDto> {
    return this.transcript.replace(user.id, dto.rows, dto.expectedUpdatedAt);
  }
}
