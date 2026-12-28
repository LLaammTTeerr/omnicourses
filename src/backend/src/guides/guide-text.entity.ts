import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { oneOfSql } from '../common/check-sql.js';
import { GUIDE_CHECKER_MAX, GUIDE_ID_MAX, GUIDE_LANGS, GUIDE_TITLE_MAX, type GuideContent, type GuideLang, STORED_GUIDE_STATUSES } from './guide-file.js';
import { Guide } from './guide.entity.js';

@Entity({ name: 'guide_texts' })
@Check('ck_guide_texts_lang', oneOfSql('lang', GUIDE_LANGS))
@Check('ck_guide_texts_status', oneOfSql('status', STORED_GUIDE_STATUSES))
@Check('ck_guide_texts_version', `"version" >= 1`)
export class GuideText {
  @PrimaryColumn({ name: 'guide_id', type: 'varchar', length: GUIDE_ID_MAX, primaryKeyConstraintName: 'guide_texts_pkey' })
  guideId!: string;

  @PrimaryColumn({ type: 'varchar', length: 2, primaryKeyConstraintName: 'guide_texts_pkey' })
  lang!: GuideLang;

  @ManyToOne(() => Guide, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'guide_id', foreignKeyConstraintName: 'guide_texts_guide_id_fkey' })
  guide!: Guide;

  @Column({ type: 'varchar', length: 20 })
  status!: (typeof STORED_GUIDE_STATUSES)[number];

  @Column({ type: 'integer' })
  version!: number;

  @Column({ name: 'change_note', type: 'text' })
  changeNote!: string;

  @Column({ name: 'last_checked_on', type: 'date' })
  lastCheckedOn!: string;

  @Column({ name: 'last_checked_by', type: 'varchar', length: GUIDE_CHECKER_MAX })
  lastCheckedBy!: string;

  @Column({ type: 'varchar', length: GUIDE_TITLE_MAX })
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
