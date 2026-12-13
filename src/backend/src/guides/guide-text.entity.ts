import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { GuideContent, GuideLang, GuideStatus } from './guide-file.js';
import { Guide } from './guide.entity.js';

@Entity({ name: 'guide_texts' })
@Check('ck_guide_texts_lang', `"lang" IN ('vi', 'en')`)
@Check('ck_guide_texts_status', `"status" IN ('published', 'withdrawn')`)
@Check('ck_guide_texts_version', `"version" >= 1`)
export class GuideText {
  @PrimaryColumn({ name: 'guide_id', type: 'varchar', length: 64, primaryKeyConstraintName: 'guide_texts_pkey' })
  guideId!: string;

  @PrimaryColumn({ type: 'varchar', length: 2, primaryKeyConstraintName: 'guide_texts_pkey' })
  lang!: GuideLang;

  @ManyToOne(() => Guide, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'guide_id', foreignKeyConstraintName: 'guide_texts_guide_id_fkey' })
  guide!: Guide;

  @Column({ type: 'varchar', length: 20 })
  status!: Exclude<GuideStatus, 'draft'>;

  @Column({ type: 'integer' })
  version!: number;

  @Column({ name: 'change_note', type: 'text' })
  changeNote!: string;

  @Column({ name: 'last_checked_on', type: 'date' })
  lastCheckedOn!: string;

  @Column({ name: 'last_checked_by', type: 'varchar', length: 100 })
  lastCheckedBy!: string;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  @Column({ type: 'text', array: true })
  keywords!: string[];

  @Column({ type: 'jsonb' })
  content!: GuideContent;

  @Column({ name: 'content_hash', type: 'char', length: 64 })
  contentHash!: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
