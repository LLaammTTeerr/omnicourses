import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Curriculum } from './curriculum.entity.js';
import { RequirementGroup } from './requirement-group.entity.js';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';

@Entity({ name: 'combined_minimums' })
@Unique('uq_combined_minimums_curriculum_name', ['curriculumId', 'name'])
@Check('ck_combined_minimums_credits_min', `"credits_min" > 0`)
export class CombinedMinimum {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'combined_minimums_pkey' })
  id!: string;

  @Column({ name: 'curriculum_id', type: 'uuid' })
  curriculumId!: string;

  @ManyToOne(() => Curriculum, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curriculum_id', foreignKeyConstraintName: 'combined_minimums_curriculum_id_fkey' })
  curriculum!: Curriculum;

  @Column({ type: 'varchar', length: NAME_MAX_LENGTH })
  name!: string;

  @Column({ name: 'credits_min', type: 'integer' })
  creditsMin!: number;

  @Column({ name: 'official_notes', type: 'text', nullable: true })
  officialNotes!: string | null;

  @OneToMany(() => CombinedMinimumGroup, (link) => link.combinedMinimum)
  groupLinks!: CombinedMinimumGroup[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

export const COMBINED_MINIMUM_GROUP_KEY = 'combined_minimum_groups_requirement_group_id_fkey';

@Entity({ name: 'combined_minimum_groups' })
@Index('ix_combined_minimum_groups_requirement_group_id', ['requirementGroupId'])
export class CombinedMinimumGroup {
  @PrimaryColumn({ name: 'combined_minimum_id', type: 'uuid', primaryKeyConstraintName: 'combined_minimum_groups_pkey' })
  combinedMinimumId!: string;

  @PrimaryColumn({ name: 'requirement_group_id', type: 'uuid', primaryKeyConstraintName: 'combined_minimum_groups_pkey' })
  requirementGroupId!: string;

  @ManyToOne(() => CombinedMinimum, (minimum) => minimum.groupLinks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'combined_minimum_id', foreignKeyConstraintName: 'combined_minimum_groups_combined_minimum_id_fkey' })
  combinedMinimum!: CombinedMinimum;

  @ManyToOne(() => RequirementGroup, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requirement_group_id', foreignKeyConstraintName: COMBINED_MINIMUM_GROUP_KEY })
  requirementGroup!: RequirementGroup;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
