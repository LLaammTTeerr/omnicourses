import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { logFailure } from '../common/failure-kind.js';
import { Clock } from '../config/clock.js';
import { HOUR_MS } from '../config/time.js';
import { fillTemplate } from '../mail/mail-template.js';
import { MAIL_TEMPLATES } from '../mail/mail-templates.generated.js';
import { MailService } from '../mail/mail.service.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { emailAlreadyVerified, emailLinkInvalid, mailUnavailable, tooManyEmails } from './auth-errors.js';
import { EmailLink, type EmailLinkPurpose } from './email-link.entity.js';
import { EMAIL_LINK_LIMIT } from './rate-limits.js';
import { hashToken, newToken } from './tokens.js';

const PURPOSE: EmailLinkPurpose = 'verify_email';
export const VERIFICATION_LINK_HOURS = 24;
const CONFIRM_PATH = '/verify-email';

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    @InjectRepository(EmailLink) private readonly links: Repository<EmailLink>,
    private readonly mail: MailService,
    private readonly users: UsersService,
    private readonly clock: Clock,
  ) {}

  isOfferedTo(user: User): boolean {
    return this.mail.enabled && user.emailVerifiedAt === null;
  }

  async sendAfterSignUp(user: User): Promise<void> {
    if (!this.mail.enabled) return;
    try {
      await this.sendLink(user);
    } catch (error) {
      logFailure(this.logger, 'The verification email after sign-up failed', error);
    }
  }

  async sendAgain(user: User): Promise<void> {
    if (user.emailVerifiedAt) throw emailAlreadyVerified();
    if (!this.mail.enabled || !(await this.sendLink(user))) throw mailUnavailable();
  }

  async confirm(token: string): Promise<void> {
    const now = this.clock.now();
    await this.links.manager.transaction(async (tx) => {
      const live = { tokenHash: hashToken(token), purpose: PURPOSE, expiresAt: MoreThan(now) };
      const link = await tx.findOneBy(EmailLink, live);
      const used = link && (await tx.delete(EmailLink, live));
      if (!link || !used?.affected) throw emailLinkInvalid();
      await this.users.markEmailVerifiedWithin(tx, link.userId, now);
    });
  }

  private async sendLink(user: User): Promise<boolean> {
    const token = newToken();
    await this.replaceLink(user.id, hashToken(token), this.clock.now());
    const values = { link: this.mail.linkTo(`${CONFIRM_PATH}#${token}`), hours: String(VERIFICATION_LINK_HOURS) };
    return this.mail.send({ to: user.email, ...fillTemplate(MAIL_TEMPLATES.verifyEmail, values) });
  }

  private async replaceLink(userId: string, tokenHash: string, now: Date): Promise<void> {
    const before = (ms: number) => new Date(now.getTime() - ms);
    const expiresAt = new Date(now.getTime() + VERIFICATION_LINK_HOURS * HOUR_MS);
    const replaced: unknown[] = await this.links.query(
      `INSERT INTO "email_links" AS l ("user_id", "purpose", "token_hash", "expires_at", "sent_at", "window_started_at", "sent_in_window")
       VALUES ($1, $2, $3, $4, $5, $5, 1)
       ON CONFLICT ("user_id", "purpose") DO UPDATE SET
         "token_hash" = EXCLUDED."token_hash",
         "expires_at" = EXCLUDED."expires_at",
         "sent_at" = EXCLUDED."sent_at",
         "window_started_at" = CASE WHEN l."window_started_at" <= $7 THEN EXCLUDED."window_started_at" ELSE l."window_started_at" END,
         "sent_in_window" = CASE WHEN l."window_started_at" <= $7 THEN 1 ELSE l."sent_in_window" + 1 END
       WHERE l."sent_at" <= $6 AND (l."window_started_at" <= $7 OR l."sent_in_window" < $8)
       RETURNING 1`,
      [userId, PURPOSE, tokenHash, expiresAt, now, before(EMAIL_LINK_LIMIT.cooldownMs), before(EMAIL_LINK_LIMIT.windowMs), EMAIL_LINK_LIMIT.perWindow],
    );
    if (!replaced.length) throw tooManyEmails();
  }
}
