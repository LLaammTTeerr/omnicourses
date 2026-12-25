import { Check, Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import { oneOfSql } from '../common/check-sql.js';
import { GUIDE_GROUPS, GUIDE_ID_MAX, type GuideGroup } from './guide-file.js';

@Entity({ name: 'guides' })
@Check('ck_guides_id', `"id" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)
@Check('ck_guides_group', oneOfSql('group', GUIDE_GROUPS))
export class Guide {
  @PrimaryColumn({ type: 'varchar', length: GUIDE_ID_MAX, primaryKeyConstraintName: 'guides_pkey' })
  id!: string;

  @Column({ type: 'varchar', length: 40 })
  group!: GuideGroup;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
