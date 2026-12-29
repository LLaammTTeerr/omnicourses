import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TranscriptComponentScore } from './transcript-component-score.entity.js';
import { TranscriptComponentsController } from './transcript-components.controller.js';
import { TranscriptComponentsService } from './transcript-components.service.js';
import { TranscriptRow } from './transcript-row.entity.js';
import { TranscriptController } from './transcript.controller.js';
import { TranscriptService } from './transcript.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([TranscriptRow, TranscriptComponentScore])],
  controllers: [TranscriptController, TranscriptComponentsController],
  providers: [TranscriptService, TranscriptComponentsService],
  exports: [TranscriptService],
})
export class TranscriptModule {}
