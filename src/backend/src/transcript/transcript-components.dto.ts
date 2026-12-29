import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsString, Matches, Max, Min, ValidateBy, ValidateIf } from 'class-validator';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { IsNumberRoundedTo, NestedList, RequiredTextField } from '../common/field-validators.js';
import { AcademicYear } from '../terms/term.dto.js';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';
import {
  COMPONENT_NAME_MAX_LENGTH,
  COMPONENT_SCORE_DECIMAL_PLACES,
  type ComponentScore,
  type CourseAttempt,
  MAX_COMPONENT_SCORE,
  MAX_COMPONENTS,
  MIN_COMPONENT_WEIGHT,
  type SavedComponentScore,
  type SavedComponentScores,
  TOTAL_COMPONENT_WEIGHT,
} from './component-score.js';

function nameKey(component: unknown): unknown {
  const name = (component as Partial<ComponentScore> | null)?.name;
  return typeof name === 'string' ? name.toLowerCase() : component;
}

function weightsAddUp(components: unknown): boolean {
  if (!Array.isArray(components) || components.length === 0) return true;
  const weights = components.map((component: Partial<ComponentScore> | null) => component?.weight);
  if (!weights.every((weight) => Number.isInteger(weight))) return true;
  return weights.reduce<number>((total, weight) => total + weight!, 0) === TOTAL_COMPONENT_WEIGHT;
}

const WeightsAddUp = () =>
  ValidateBy({
    name: 'weightsAddUp',
    validator: { validate: weightsAddUp, defaultMessage: () => `$property must have weights that add up to ${TOTAL_COMPONENT_WEIGHT}` },
  });

export class CourseAttemptParamsDto implements CourseAttempt {
  @ApiProperty({ example: 'CSC10001' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(COURSE_CODE_PATTERN, { message: 'courseCode must be 2–20 letters or digits' })
  courseCode!: string;

  @ApiProperty({ example: 2026, minimum: MIN_ACADEMIC_YEAR, maximum: MAX_ACADEMIC_YEAR, description: 'First calendar year of the academic year: 2026 means 2026–2027.' })
  @Type(() => Number)
  @AcademicYear()
  termYear!: number;

  @ApiProperty({ enum: TERM_NUMBERS, description: 'Term of the academic year: 1, 2 or 3.' })
  @Type(() => Number)
  @IsIn(TERM_NUMBERS)
  termNumber!: number;
}

export class ComponentScoreDto implements ComponentScore {
  @RequiredTextField({ maxLength: COMPONENT_NAME_MAX_LENGTH, example: 'Midterm', description: 'Unique within the course attempt, ignoring case.' })
  name!: string;

  @ApiProperty({ type: 'integer', example: 30, minimum: MIN_COMPONENT_WEIGHT, maximum: TOTAL_COMPONENT_WEIGHT, description: 'Percent of the course.' })
  @IsInt()
  @Min(MIN_COMPONENT_WEIGHT)
  @Max(TOTAL_COMPONENT_WEIGHT)
  weight!: number;

  @ApiProperty({ type: Number, nullable: true, example: 8.25, minimum: 0, maximum: MAX_COMPONENT_SCORE, description: '10-point scale, at most two decimals; null when there is no score yet.' })
  @ValidateIf((component: ComponentScoreDto) => component.score !== null)
  @IsNumberRoundedTo(COMPONENT_SCORE_DECIMAL_PLACES)
  @Min(0)
  @Max(MAX_COMPONENT_SCORE)
  score!: number | null;
}

export class SaveComponentScoresDto {
  @ApiProperty({
    type: [ComponentScoreDto],
    maxItems: MAX_COMPONENTS,
    description: `Every component of the course attempt, in order; the weights add up to ${TOTAL_COMPONENT_WEIGHT}. An empty list removes them.`,
  })
  @IsArray()
  @ArrayMaxSize(MAX_COMPONENTS)
  @ArrayUnique(nameKey, { message: '$property must have different names' })
  @WeightsAddUp()
  @NestedList(() => ComponentScoreDto)
  components!: ComponentScoreDto[];
}

export class SavedComponentScoreDto extends ComponentScoreDto implements SavedComponentScore {
  @ApiProperty({ example: 'CSC10001' })
  courseCode!: string;

  @ApiProperty({ type: 'integer', example: 2026 })
  termYear!: number;

  @ApiProperty({ enum: TERM_NUMBERS })
  termNumber!: number;

  @ApiProperty({ type: 'integer', example: 0, minimum: 0, description: 'Place in the list of the course attempt, from 0.' })
  position!: number;
}

export class SavedComponentScoresDto implements SavedComponentScores {
  @ApiProperty({ type: [SavedComponentScoreDto] })
  components!: SavedComponentScoreDto[];
}
