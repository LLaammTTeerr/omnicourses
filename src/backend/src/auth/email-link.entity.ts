import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { User } from '../users/user.entity.js';

export const EMAIL_LINK_PURPOSES = ['verify_email'] as const;
export type EmailLinkPurpose = (typeof EMAIL_LINK_PURPOSES)[number];

@Entity({ name: 'email_links' })
@Unique('uq_email_links_token_hash', ['tokenHash'])
@Check('ck_email_links_purpose', `"purpose" IN ('verify_email')`)
export class EmailLink {
  @PrimaryColumn({ name: 'user_id', type: 'uuid', primaryKeyConstraintName: 'email_links_pkey' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'email_links_user_id_fkey' })
  user!: User;

  @PrimaryColumn({ type: 'varchar', length: 20, primaryKeyConstraintName: 'email_links_pkey' })
  purpose!: EmailLinkPurpose;

  @Column({ name: 'token_hash', type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'sent_at', type: 'timestamptz' })
  sentAt!: Date;

  @Column({ name: 'window_started_at', type: 'timestamptz' })
  windowStartedAt!: Date;

  @Column({ name: 'sent_in_window', type: 'smallint' })
  sentInWindow!: number;
}
