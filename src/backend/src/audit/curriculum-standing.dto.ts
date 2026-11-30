import { ApiProperty } from '@nestjs/swagger';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import {
  COURSE_READINESS_STATES,
  TRANSCRIPT_COURSE_STATUSES,
  type CourseReadiness,
  type CourseStandingItem,
  type CurriculumStanding,
  type TranscriptCourseStatus,
} from '../rules/types.js';

export class CourseStandingDto implements CourseStandingItem {
  @ApiProperty({ example: 'CS470', pattern: COURSE_CODE_PATTERN.source })
  code!: string;

  @ApiProperty({
    enum: TRANSCRIPT_COURSE_STATUSES,
    nullable: true,
    description: 'Official transcript status from the rule engine (QĐ 1175/QĐ-KHTN Điều 14). null: not taken.',
  })
  transcriptStatus!: TranscriptCourseStatus | null;

  @ApiProperty({
    enum: COURSE_READINESS_STATES,
    nullable: true,
    description: 'Prerequisite readiness; only a prerequisite that is passed counts. locked: a prerequisite is not passed (one in progress or failed does not count), also for a course in progress or failed. available: every prerequisite is passed and the course is not passed or in progress. null: prerequisites are not recorded, the course is passed, or it is in progress with no prerequisite unmet.',
  })
  readiness!: CourseReadiness | null;

  @ApiProperty({ type: [String], example: ['CS469'], description: 'Sorted course codes of unmet prerequisites when readiness is locked.' })
  missingPrerequisites!: string[];
}

export class CurriculumStandingDto implements CurriculumStanding {
  @ApiProperty({ type: [CourseStandingDto], description: 'Standing of every course in the curriculum against the signed-in student’s transcript.' })
  courses!: CourseStandingDto[];
}
