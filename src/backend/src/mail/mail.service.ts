import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { MAIL_CONFIG, type MailConfig } from '../config/env.js';
import { SECOND_MS } from '../config/time.js';
import { SKYLINE_PNG } from './mail-templates.generated.js';

const CONNECTION_TIMEOUT_MS = 10 * SECOND_MS;
const SILENCE_TIMEOUT_MS = 10 * SECOND_MS;

const SKYLINE = { filename: 'skyline.png', cid: 'skyline', content: Buffer.from(SKYLINE_PNG, 'base64'), contentDisposition: 'inline' as const };

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export function transportOptions({ host, port, security, credentials }: MailConfig) {
  return {
    host,
    port,
    secure: security === 'tls',
    requireTLS: security === 'starttls',
    ignoreTLS: security === 'none',
    ...(credentials ? { auth: credentials } : {}),
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: CONNECTION_TIMEOUT_MS,
    socketTimeout: SILENCE_TIMEOUT_MS,
  };
}

function refusalOf(error: unknown): string {
  const { code, responseCode } = error as { code?: unknown; responseCode?: unknown };
  return `code=${typeof code === 'string' ? code : '-'} smtp=${typeof responseCode === 'number' ? responseCode : '-'}`;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;

  constructor(@Inject(MAIL_CONFIG) private readonly config: MailConfig | null) {
    this.transport = config && createTransport(transportOptions(config));
  }

  get enabled(): boolean {
    return this.transport !== null;
  }

  linkTo(path: string): string {
    return new URL(path, this.config?.linkOrigin).toString();
  }

  async send({ to, subject, text, html }: Mail): Promise<boolean> {
    if (!this.transport || !this.config) return false;
    try {
      await this.transport.sendMail({ from: this.config.from, to: { name: '', address: to }, subject, text, html, attachments: [SKYLINE] });
      return true;
    } catch (error) {
      this.logger.error(`Mail could not be sent: ${refusalOf(error)}`);
      return false;
    }
  }
}
