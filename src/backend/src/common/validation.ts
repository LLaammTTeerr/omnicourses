import type { ValidationPipeOptions } from '@nestjs/common';

export const REQUEST_VALIDATION: ValidationPipeOptions = { whitelist: true, transform: true };
