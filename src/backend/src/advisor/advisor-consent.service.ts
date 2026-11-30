import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdvisorConsent } from './advisor-consent.entity.js';
import type { AdvisorConsentDto } from './advisor.dto.js';

@Injectable()
export class AdvisorConsentService {
  constructor(@InjectRepository(AdvisorConsent) private readonly consents: Repository<AdvisorConsent>) {}

  async statusFor(userId: string): Promise<AdvisorConsentDto> {
    const row = await this.consents.findOneBy({ userId });
    return { consented: row !== null, consentedAt: row?.consentedAt.toISOString() ?? null };
  }

  async hasConsented(userId: string): Promise<boolean> {
    return this.consents.existsBy({ userId });
  }

  async grant(userId: string): Promise<AdvisorConsentDto> {
    await this.consents.createQueryBuilder().insert().values({ userId }).orIgnore().execute();
    return this.statusFor(userId);
  }

  async withdraw(userId: string): Promise<AdvisorConsentDto> {
    await this.consents.delete({ userId });
    return this.statusFor(userId);
  }
}
