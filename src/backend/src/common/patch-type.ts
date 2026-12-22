import type { Type } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';

const REFUSE_NULL_WHERE_CREATE_DOES = { skipNullProperties: false } as const;

export const PatchType = <T>(createDto: Type<T>): Type<Partial<T>> => PartialType(createDto, REFUSE_NULL_WHERE_CREATE_DOES);
