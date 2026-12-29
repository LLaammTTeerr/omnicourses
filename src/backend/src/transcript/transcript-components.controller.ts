import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { User } from '../users/user.entity.js';
import { CourseAttemptParamsDto, SaveComponentScoresDto, SavedComponentScoresDto } from './transcript-components.dto.js';
import { TranscriptComponentsService } from './transcript-components.service.js';

@ApiTags('users')
@Authenticated()
@Controller('transcript/components')
export class TranscriptComponentsController {
  constructor(private readonly components: TranscriptComponentsService) {}

  @Get()
  @ApiOkResponse({ type: SavedComponentScoresDto, description: "The student's own component scores, oldest term first, then by course code and position. They change no grade, average or degree check." })
  get(@CurrentUser() user: User): Promise<SavedComponentScoresDto> {
    return this.components.savedFor(user.id);
  }

  @Put(':courseCode/:termYear/:termNumber')
  @ApiOkResponse({ type: SavedComponentScoresDto, description: 'The list replaces every component score of this course attempt.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'A component is invalid, two share a name or the weights do not add up; nothing is saved' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: '`not_found`: the saved transcript has no row for this course in this term' })
  replace(@CurrentUser() user: User, @Param() attempt: CourseAttemptParamsDto, @Body() dto: SaveComponentScoresDto): Promise<SavedComponentScoresDto> {
    return this.components.replace(user.id, attempt, dto.components);
  }
}
