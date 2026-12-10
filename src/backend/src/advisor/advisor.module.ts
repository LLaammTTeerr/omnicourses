import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module.js';
import { CurriculumModule } from '../curriculum/curriculum.module.js';
import { GuidesModule } from '../guides/guides.module.js';
import { OnboardingModule } from '../onboarding/onboarding.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { RulesModule } from '../rules/rules.module.js';
import { TranscriptModule } from '../transcript/transcript.module.js';
import { AdvisorConsent } from './advisor-consent.entity.js';
import { AdvisorConsentService } from './advisor-consent.service.js';
import { AuditSource, CourseSource, GuideSource, PlanIssuesSource, RecordSource } from './advisor-sources.js';
import { AdvisorController } from './advisor.controller.js';
import { AdvisorService, CLAUSE_INDEX } from './advisor.service.js';
import { CatalogCourseSource, DegreeAuditSource, PlanCheckSource, PublishedGuideSource, StudentRecordSource } from './main-sources.js';
import { corpusIndex } from './retrieval/regulation-corpus.js';

@Module({
  imports: [AiModule, CurriculumModule, GuidesModule, OnboardingModule, PlansModule, RulesModule, TranscriptModule, TypeOrmModule.forFeature([AdvisorConsent])],
  controllers: [AdvisorController],
  providers: [
    AdvisorService,
    AdvisorConsentService,
    { provide: CLAUSE_INDEX, useFactory: corpusIndex },
    { provide: RecordSource, useClass: StudentRecordSource },
    { provide: CourseSource, useClass: CatalogCourseSource },
    { provide: GuideSource, useClass: PublishedGuideSource },
    { provide: AuditSource, useClass: DegreeAuditSource },
    { provide: PlanIssuesSource, useClass: PlanCheckSource },
  ],
})
export class AdvisorModule {}
