import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, type Term, TERM_NUMBERS } from './term.js';

export const AcademicYear = () => applyDecorators(Max(MAX_ACADEMIC_YEAR), Min(MIN_ACADEMIC_YEAR), IsInt());

export class TermDto implements Term {
  @ApiProperty({ example: 2026, minimum: MIN_ACADEMIC_YEAR, maximum: MAX_ACADEMIC_YEAR, description: 'First calendar year of the academic year: 2026 means 2026–2027.' })
  @AcademicYear()
  year!: number;

  @ApiProperty({ enum: TERM_NUMBERS, description: 'Term of the academic year: 1, 2 or 3. Whether 3 is a main or a summer term depends on the program (APCS: main, QĐ 1175/QĐ-KHTN Điều 6.4b).' })
  @IsIn(TERM_NUMBERS)
  number!: Term['number'];
}
