import { Module } from '@nestjs/common';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';
import { InstitutionCmsService } from './institution-cms.service.js';
import { ResumeEntitlementService } from './resume-entitlement.service.js';
import { DatabaseModule } from '../database/database.module.js';
import { WalletModule } from '../wallet/wallet.module.js';

@Module({
  imports: [DatabaseModule, WalletModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, InstitutionCmsService, ResumeEntitlementService],
  exports: [ProfilesService, InstitutionCmsService, ResumeEntitlementService],
})
export class ProfilesModule {}
