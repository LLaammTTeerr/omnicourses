import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailConfig } from '../config/env.js';
import { MailService, transportOptions } from './mail.service.js';
import { startSmtpServer, textOf, type FakeSmtpServer } from './testing/smtp-server.js';

const MAIL = { to: 'student@example.com', subject: 'Xác nhận email', text: 'Mở liên kết này', html: '<p>Bấm nút này</p>' };

describe('MailService', () => {
  let server: FakeSmtpServer;
  let logged: ReturnType<typeof vi.spyOn>;
  const config = (overrides: Partial<MailConfig> = {}): MailConfig => ({
    host: '127.0.0.1',
    port: server.port,
    security: 'none',
    credentials: null,
    from: 'OmniCourse <no-reply@example.com>',
    linkOrigin: 'https://omnicourse.example',
    ...overrides,
  });

  beforeEach(async () => {
    server = await startSmtpServer();
    logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await server.close();
  });

  it('delivers the mail over SMTP, from the configured sender', async () => {
    await expect(new MailService(config()).send(MAIL)).resolves.toBe(true);

    expect(server.mails.map(({ to }) => to)).toEqual([MAIL.to]);
    expect(server.mails[0]!.source).toContain('From: OmniCourse <no-reply@example.com>');
    expect(textOf(server.mails[0]!)).toContain(MAIL.text);
    expect(server.mails[0]!.source).toMatch(/multipart\/alternative[\s\S]*text\/plain[\s\S]*text\/html/);
  });

  it('carries the picture of the city inside the mail', async () => {
    await new MailService(config()).send({ ...MAIL, html: '<img src="cid:skyline" alt="">' });
    expect(server.mails[0]!.source).toMatch(/multipart\/related[\s\S]*Content-Type: image\/png[\s\S]*Content-Id: <skyline>/i);
  });

  it('sends nothing without a configuration', async () => {
    const mail = new MailService(null);
    expect(mail.enabled).toBe(false);
    await expect(mail.send(MAIL)).resolves.toBe(false);
  });

  it('does not send when starttls is asked for and the server offers no encryption', async () => {
    await expect(new MailService(config({ security: 'starttls' })).send(MAIL)).resolves.toBe(false);
    expect(server.mails).toEqual([]);
  });

  it('logs a refusal by its codes, without the address or the words of the server', async () => {
    server.refuseRecipients(`550 no mailbox ${MAIL.to}`);
    await expect(new MailService(config()).send(MAIL)).resolves.toBe(false);
    expect(logged.mock.calls).toEqual([['Mail could not be sent: code=EENVELOPE smtp=550']]);
  });

  it('reports a server that does not answer', async () => {
    const { port } = server;
    await server.close();
    server = await startSmtpServer();
    await expect(new MailService(config({ port })).send(MAIL)).resolves.toBe(false);
    expect(logged).toHaveBeenCalledOnce();
  });

  it.each([
    ['starttls', { secure: false, requireTLS: true, ignoreTLS: false }],
    ['tls', { secure: true, requireTLS: false, ignoreTLS: false }],
    ['none', { secure: false, requireTLS: false, ignoreTLS: true }],
  ] as const)('encrypts as SMTP_SECURITY=%s says, whatever the port', (security, expected) => {
    expect(transportOptions(config({ security, port: 465 }))).toMatchObject(expected);
  });

  it('signs in only when there is a user and a password', () => {
    const credentials = { user: 'mailer', pass: 'synthetic' };
    expect(transportOptions(config({ credentials }))).toMatchObject({ auth: credentials });
    expect(transportOptions(config())).not.toHaveProperty('auth');
  });
});
