import { ApiProperty } from '@nestjs/swagger';
import { GLOBAL_PERMISSIONS, type GlobalPermission } from '../admin-access/admin-grant.entities.js';

export class AccessProgramDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'APCS' })
  code!: string;

  @ApiProperty()
  nameVi!: string;
}

export class AccessProgramListDto {
  @ApiProperty({ type: [AccessProgramDto], description: 'Every program, by code, to choose a program grant from' })
  programs!: AccessProgramDto[];
}

class ProgramGrantDto {
  @ApiProperty({ format: 'uuid' })
  programId!: string;

  @ApiProperty({ example: 'APCS' })
  programCode!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  grantedAt!: Date;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Who granted it; null for the bootstrap or a purged account' })
  grantedBy!: string | null;
}

class GlobalGrantDto {
  @ApiProperty({ enum: GLOBAL_PERMISSIONS })
  permission!: GlobalPermission;

  @ApiProperty({ type: String, format: 'date-time' })
  grantedAt!: Date;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  grantedBy!: string | null;
}

export class UserGrantsDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ type: [ProgramGrantDto], description: 'By program code' })
  programs!: ProgramGrantDto[];

  @ApiProperty({ type: [GlobalGrantDto], description: 'By permission' })
  permissions!: GlobalGrantDto[];
}
