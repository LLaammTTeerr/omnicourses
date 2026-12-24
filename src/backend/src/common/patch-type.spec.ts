import { ApiProperty } from '@nestjs/swagger';
import { IsInt } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { NullableTextField, RequiredTextField } from './field-validators.js';
import { PatchType } from './patch-type.js';
import { validateStrict } from './api-requests.js';

class CreateThingDto {
  @RequiredTextField({ maxLength: 5 })
  name!: string;

  @ApiProperty()
  @IsInt()
  size!: number;

  @NullableTextField({ maxLength: 5 })
  note?: string | null;
}

class UpdateThingDto extends PatchType(CreateThingDto) {}

const errorsOf = async (body: object) => ((await validateStrict(UpdateThingDto, body)).errors ?? []).map((e) => e.property);

describe('PatchType', () => {
  it('accepts a body that leaves out every field the create body requires', async () => {
    expect(await errorsOf({})).toEqual([]);
  });

  it('refuses null for a field the create body requires, and takes it for one that may be empty', async () => {
    expect(await errorsOf({ name: null, size: null, note: null })).toEqual(['name', 'size']);
  });

  it('keeps the limits and the trimming of the create body for the fields it is sent', async () => {
    expect(await errorsOf({ name: 'too long', size: 1.5, note: 'too long' })).toEqual(['name', 'size', 'note']);
    expect((await validateStrict(UpdateThingDto, { name: ' ab ' })).value).toEqual({ name: 'ab' });
  });
});
