import { Module, Global } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SmsGateway, Msg91SmsGateway, SmsService, Msg91SmsService } from './sms.service.js';
import { TurnstileVerifier, CloudflareTurnstileVerifier } from './turnstile.service.js';
import { OtpRedisService } from './otp-redis.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { OtpGenerator } from './otp-generator.service.js';
import { DatabaseModule } from '../database/database.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { EmailModule } from '../email/email.module.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { JwtService } from './jwt.service.js';
import { EmailOtpService } from './email-otp.service.js';
import { InstitutionRegistrationController } from './institution-registration.controller.js';
import { InstitutionRegistrationService } from './institution-registration.service.js';
import { InstitutionStaffController } from './institution-staff.controller.js';
import { InstitutionStaffService } from './institution-staff.service.js';

@Global()
@Module({
  imports: [DatabaseModule, WalletModule, EmailModule],
  controllers: [AuthController, InstitutionRegistrationController, InstitutionStaffController],
  providers: [
    AuthService,
    InstitutionRegistrationService,
    InstitutionStaffService,
    JwtService,
    EmailOtpService,
    {
      provide: TurnstileVerifier,
      useClass: CloudflareTurnstileVerifier,
    },
    {
      provide: SmsGateway,
      useClass: Msg91SmsGateway,
    },
    {
      provide: SmsService,
      useExisting: SmsGateway,
    },
    {
      provide: Msg91SmsService,
      useExisting: SmsGateway,
    },
    OtpRedisService,
    RateLimitService,
    OtpGenerator,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    AuthService,
    JwtService,
    EmailOtpService,
    TurnstileVerifier,
    SmsGateway,
    SmsService,
    Msg91SmsService,
    OtpRedisService,
    RateLimitService,
    OtpGenerator,
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
