import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Req,
  Post,
  UseGuards,
  BadRequestException,
  Inject,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public.decorator.js';
import { CurrentUser, AuthenticatedUser } from './decorators/current-user.decorator.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { Roles, RolesGuard } from './guards/roles.guard.js';
import type { FastifyRequest } from 'fastify';
import { getClientIp } from '../common/ip-normalizer.js';
import {
  SendOtpSchema,
  VerifyOtpSchema,
  AddEmailSchema,
  SendEmailOtpSchema,
  VerifyEmailOtpSchema,
  OAuthExchangeSchema,
  LinkPhoneSchema,
  VerifyLinkPhoneSchema,
  InstitutionSignupMobileSchema,
  InstitutionSignupEmailSchema,
  InstitutionSignupCompletionSchema,
  InstitutionSignupSendEmailSchema,
  InstitutionStaffInviteSchema,
  isUuid,
} from '@indian-job-portal/validation';

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Public()
  @Post(['otp/send', 'send-otp'])
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() rawBody: unknown, @Req() req: FastifyRequest) {
    const clientIp = getClientIp(req);
    const parsed = SendOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.sendOtp(parsed.data, clientIp);
  }

  @Public()
  @Post(['otp/verify', 'verify-otp'])
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() rawBody: unknown, @Req() req: FastifyRequest) {
    const clientIp = getClientIp(req);
    const body = (rawBody && typeof rawBody === 'object' ? { ...rawBody } : {}) as Record<string, unknown>;
    if (!body['code'] && body['otp']) {
      body['code'] = body['otp'];
      delete body['otp'];
    }
    const parsed = VerifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.verifyOtp(parsed.data, clientIp);
  }

  @Public()
  @Post('email/send-otp')
  @HttpCode(HttpStatus.OK)
  async sendEmailOtp(@Body() rawBody: unknown, @Req() req: FastifyRequest) {
    const clientIp = getClientIp(req);
    const parsed = SendEmailOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.sendEmailOtp(parsed.data, clientIp);
  }

  @Public()
  @Post('email/verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyEmailOtp(@Body() rawBody: unknown, @Req() req: FastifyRequest) {
    const clientIp = getClientIp(req);
    const parsed = VerifyEmailOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.verifyEmailOtp(parsed.data, clientIp);
  }

  @Public()
  @Post('institution/verify-mobile')
  @HttpCode(HttpStatus.OK)
  async verifyInstitutionMobile(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = InstitutionSignupMobileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
    return this.authService.verifyInstitutionMobile(parsed.data, getClientIp(req));
  }

  @Public()
  @Post('institution/send-email')
  @HttpCode(HttpStatus.OK)
  async sendInstitutionEmail(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = InstitutionSignupSendEmailSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
    return this.authService.sendInstitutionEmail(parsed.data, getClientIp(req));
  }

  @Public()
  @Post('institution/verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyInstitutionEmail(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = InstitutionSignupEmailSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
    return this.authService.verifyInstitutionEmail(parsed.data, getClientIp(req));
  }

  @Public()
  @Post('institution/complete')
  @HttpCode(HttpStatus.OK)
  async completeInstitutionSignup(@Req() req: FastifyRequest) {
    if (!req.isMultipart()) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
    const fields: Record<string, unknown> = Object.create(null);
    let photo: Buffer | undefined;
    for await (const part of req.parts({ limits: { fields: 2, files: 1, fileSize: 2 * 1024 * 1024, parts: 4 } })) {
      if (part.type === 'file') {
        if (part.fieldname !== 'photo') throw new BadRequestException({ code: 'INSTITUTION_ID_PHOTO_INVALID' });
        photo = await part.toBuffer();
      } else {
        if (Object.hasOwn(fields, part.fieldname)) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
        fields[part.fieldname] = part.value;
      }
    }
    const parsed = InstitutionSignupCompletionSchema.safeParse(fields);
    if (!parsed.success || !photo) throw new BadRequestException({ code: 'INSTITUTION_SIGNUP_INVALID' });
    return this.authService.completeInstitutionSignup(parsed.data, photo);
  }

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Post('institution/staff-invites')
  async issueStaffInvite(@CurrentUser() actor: AuthenticatedUser, @Body() body: unknown) {
    const parsed = InstitutionStaffInviteSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    return this.authService.issueInstitutionStaffInvite(actor.id, parsed.data.email);
  }

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Get('institution/staff-invites')
  async listStaffInvites(@CurrentUser() actor: AuthenticatedUser) {
    return this.authService.listInstitutionStaffInvites(actor.id);
  }

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Delete('institution/staff-invites/:id')
  async revokeStaffInvite(@CurrentUser() actor: AuthenticatedUser, @Param('id') id: string) {
    if (!isUuid(id)) throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    return this.authService.revokeInstitutionStaffInvite(actor.id, id);
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('institution/member-rosters')
  async readInstitutionMemberRosters(@CurrentUser() actor: AuthenticatedUser) {
    return this.authService.readInstitutionMemberRosters(actor.id);
  }

  @Public()
  @Post('oauth/exchange')
  @HttpCode(HttpStatus.OK)
  async oauthExchange(@Body() rawBody: unknown, @Req() req: FastifyRequest) {
    const clientIp = getClientIp(req);
    const parsed = OAuthExchangeSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.oauthExchange(parsed.data, clientIp);
  }

  @Post('link-phone/send')
  @HttpCode(HttpStatus.OK)
  async linkPhoneSend(
    @CurrentUser() user: AuthenticatedUser,
    @Body() rawBody: unknown,
    @Req() req: FastifyRequest,
  ) {
    const clientIp = getClientIp(req);
    const parsed = LinkPhoneSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.linkPhoneSendOtp(user.id, parsed.data, clientIp);
  }

  @Post('link-phone/verify')
  @HttpCode(HttpStatus.OK)
  async linkPhoneVerify(
    @CurrentUser() user: AuthenticatedUser,
    @Body() rawBody: unknown,
    @Req() req: FastifyRequest,
  ) {
    const clientIp = getClientIp(req);
    const parsed = VerifyLinkPhoneSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.linkPhoneVerifyOtp(user.id, parsed.data, clientIp);
  }

  @Post('email/add')
  @HttpCode(HttpStatus.OK)
  async addEmail(@CurrentUser() user: AuthenticatedUser, @Body() rawBody: unknown) {
    const parsed = AddEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.addEmail(user.id, parsed.data);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body('token') token: string) {
    if (!token) {
      throw new BadRequestException('Verification token is required');
    }
    return this.authService.verifyEmail({ token });
  }

  @Post('sign-out-all')
  @HttpCode(HttpStatus.OK)
  async signOutAll(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.revokeAllUserSessions(user.id);
  }
}
