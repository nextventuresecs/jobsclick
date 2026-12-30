import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  institutionStaffAcceptSchema,
  institutionStaffInviteSchema,
  institutionStaffPreviewSchema,
  institutionStaffSendOtpSchema,
  isUuid,
} from '@indian-job-portal/validation';
import { getClientIp } from '../common/ip-normalizer.js';
import { CurrentUser, type AuthenticatedUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { Roles, RolesGuard } from './guards/roles.guard.js';
import { InstitutionStaffService } from './institution-staff.service.js';

@Controller('auth/institution')
export class InstitutionStaffController {
  constructor(
    @Inject(InstitutionStaffService) private readonly staff: InstitutionStaffService,
  ) {}

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Post('staff-invites')
  async issueStaffInvite(@CurrentUser() actor: AuthenticatedUser, @Body() body: unknown) {
    const parsed = institutionStaffInviteSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return this.staff.issueInvite(actor.id, parsed.data.email);
  }

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Get('staff-invites')
  async listStaffInvites(@CurrentUser() actor: AuthenticatedUser) {
    return this.staff.listInvites(actor.id);
  }

  @UseGuards(RolesGuard)
  @Roles('institution', 'intermediary')
  @Delete('staff-invites/:id')
  async revokeStaffInvite(@CurrentUser() actor: AuthenticatedUser, @Param('id') id: string) {
    if (!isUuid(id)) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return this.staff.revokeInvite(actor.id, id);
  }

  @Public()
  @Post('staff-invites/preview')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async previewStaffInvite(@Body() body: unknown) {
    const parsed = institutionStaffPreviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return this.staff.previewInvite(parsed.data.token);
  }

  @Public()
  @Post('staff-invites/send-otp')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async sendStaffInviteOtp(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = institutionStaffSendOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return this.staff.sendInviteOtp(parsed.data, getClientIp(req));
  }

  @Public()
  @Post('staff-invites/accept')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async acceptStaffInvite(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = institutionStaffAcceptSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ code: 'INSTITUTION_STAFF_INVITE_INVALID' });
    }
    return this.staff.acceptInvite(parsed.data, getClientIp(req));
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('member-rosters')
  async readMemberRosters(@CurrentUser() actor: AuthenticatedUser) {
    return this.staff.readMemberRosters(actor.id);
  }
}
