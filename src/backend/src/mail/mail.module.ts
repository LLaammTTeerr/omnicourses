import { Module } from '@nestjs/common';
import { MAIL_CONFIG, mailConfig } from '../config/env.js';
import { MailService } from './mail.service.js';

@Module({
  providers: [{ provide: MAIL_CONFIG, useFactory: mailConfig }, MailService],
  exports: [MailService],
})
export class MailModule {}
