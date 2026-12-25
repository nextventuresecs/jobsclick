import {
  Controller,
  Get,
  Header,
  Put,
  Post,
  Body,
  Param,
  Query,
  UsePipes,
  UseGuards,
  Inject,
  NotFoundException,
  Optional,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { JwtService } from '../auth/jwt.service.js';
import { ZodValidationPipe } from 'nestjs-zod';
import { ProfilesService } from './profiles.service.js';
import { InstitutionCmsService } from './institution-cms.service.js';
import {
  jobSeekerProfileSchema,
  businessProfileSchema,
  institutionProfileSchema,
  publicDirectoryQuerySchema,
  publicInstitutionDirectoryItemSchema,
  type PublicDirectoryQuery,
  institutionCmsSchema,
  quickAddStudentSchema,
  createInstitutionInquirySchema,
  updateInquiryStatusSchema,
  JobSeekerProfileInput,
  BusinessProfileInput,
  InstitutionProfileInput,
  InstitutionCmsInput,
  QuickAddStudentInput,
  CreateInstitutionInquiryInput,
  UpdateInquiryStatusInput,
  isUuid,
} from '@indian-job-portal/validation';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard, Roles } from '../auth/guards/roles.guard.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator.js';
import { PublicDiscoveryRepository } from '../database/repositories/public-discovery.repository.js';

@Controller('profiles')
@UseGuards(JwtAuthGuard, RolesGuard)
@UsePipes(ZodValidationPipe)
export class ProfilesController {
  constructor(
    @Inject(ProfilesService) private readonly profilesService: ProfilesService,
    @Inject(InstitutionCmsService) private readonly institutionCmsService: InstitutionCmsService,
    @Inject(PublicDiscoveryRepository) private readonly publicDiscovery: PublicDiscoveryRepository,
    @Optional() @Inject(JwtService) private readonly jwtService?: JwtService,
  ) {}

  // Job Seeker Endpoints (JS-01, JS-02, JS-05, JS-07)
  @Get('seeker/me')
  async getSeekerProfileMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.getSeekerProfileMe(user.id);
  }

  @Put('seeker/me')
  async updateSeekerProfileMe(
    @CurrentUser() user: AuthUser,
    @Body() body: JobSeekerProfileInput,
  ) {
    // Pipe validates schema + DPDP consent rule
    const validated = jobSeekerProfileSchema.parse(body);
    return this.profilesService.updateSeekerProfileMe(user.id, validated);
  }

  // JS-03 / Hard Invariant #8a: Authenticated digital CV vector PDF download
  @Roles('job_seeker', 'admin')
  @Get('seeker/me/pdf')
  async getSeekerPdfMe(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) reply?: FastifyReply) {
    const result = await this.profilesService.getSeekerPdfDownload(user.id);
    reply?.header('Cache-Control', 'no-store');
    if (!result.downloadUrl) reply?.code(202).header('Retry-After', '2');
    return result;
  }

  // Employer / Public viewing candidate profile (Hard Invariant 1 + ID-02: Public slug lookup only)
  // UUIDs are rejected with 404 (no redirect) to prevent confirming internal IDs.
  @Public()
  @Get('seeker/:slug')
  async getSeekerProfilePublic(
    @Param('slug') slug: string,
    @Req() req?: FastifyRequest,
  ) {
    if (isUuid(slug)) {
      throw new NotFoundException('Job seeker profile not found');
    }
    let viewerUserId: string | undefined;
    const authHeader = req?.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ') && this.jwtService) {
      try {
        const claims = await this.jwtService.verifyAccessToken(authHeader.slice(7));
        viewerUserId = claims.sub;
      } catch {
        viewerUserId = undefined;
      }
    }
    return this.profilesService.getSeekerProfilePublic(slug, viewerUserId);
  }

  // Business Profile Endpoints (EMP-01, EMP-02, EMP-03)
  @Get('business/me')
  async getBusinessProfileMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.getBusinessProfileMe(user.id);
  }

  @Put('business/me')
  async updateBusinessProfileMe(
    @CurrentUser() user: AuthUser,
    @Body() body: BusinessProfileInput,
  ) {
    const validated = businessProfileSchema.parse(body);
    return this.profilesService.updateBusinessProfileMe(user.id, validated);
  }

  @Public()
  @Get('business/:slug')
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  async getBusinessProfilePublic(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException('Business profile not found');
    }
    return this.profilesService.getBusinessProfilePublic(slug);
  }

  // QR Code Generation for Company Profile Page (EMP-03 / ID-02)
  @Public()
  @Get('business/:slug/qr')
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  async getBusinessQr(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException('Business profile not found');
    }
    return this.profilesService.generateBusinessQr(slug);
  }

  // Institution Profile Endpoints (INT-01)
  @Roles('institution', 'intermediary', 'admin')
  @Get('institution/students')
  async getInstitutionStudents(@CurrentUser() user: AuthUser) {
    return this.profilesService.getInstitutionStudents(user.id, user.role);
  }

  @Roles('institution', 'intermediary', 'admin')
  @Post('institution/students')
  async createInstitutionStudent(
    @CurrentUser() user: AuthUser,
    @Body() body: QuickAddStudentInput,
  ) {
    const validated = quickAddStudentSchema.parse(body);
    return this.profilesService.addInstitutionStudent(user.id, validated, user.role);
  }

  @Get('institution/me')
  async getInstitutionProfileMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.getInstitutionProfileMe(user.id);
  }

  @Put('institution/me')
  async updateInstitutionProfileMe(
    @CurrentUser() user: AuthUser,
    @Body() body: InstitutionProfileInput,
  ) {
    const validated = institutionProfileSchema.parse(body);
    return this.profilesService.updateInstitutionProfileMe(user.id, validated);
  }

  @Public()
  @Get('institution')
  @Header('Cache-Control', 'public, s-maxage=60')
  async listPublicInstitutions(@Query(new ZodValidationPipe(publicDirectoryQuerySchema)) query: PublicDirectoryQuery) {
    const institutions = await this.publicDiscovery.directory('institution', query);
    return publicInstitutionDirectoryItemSchema.array().parse(institutions);
  }

  @Public()
  @Get('institution/:slug')
  async getInstitutionProfilePublic(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException('Institution profile not found');
    }
    const profile = await this.profilesService.getInstitutionProfilePublic(slug);
    if (!profile) {
      throw new NotFoundException('Institution profile not found');
    }
    return profile;
  }

  // Institution CMS Endpoints (INT-02, INT-03, T-18, ID-02)
  @Public()
  @Get('institution/:slug/cms')
  async getInstitutionCms(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException('Institution profile not found');
    }
    return this.institutionCmsService.getCmsData(slug);
  }

  @Put('institution/cms')
  async updateInstitutionCms(
    @CurrentUser() user: AuthUser,
    @Body() body: InstitutionCmsInput,
  ) {
    const validated = institutionCmsSchema.parse(body);
    return this.institutionCmsService.updateCmsData(user.id, validated);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('institution/inquiries')
  async submitInstitutionInquiry(@Body() body: CreateInstitutionInquiryInput) {
    const validated = createInstitutionInquirySchema.parse(body);
    return this.institutionCmsService.submitInquiry(validated);
  }

  @Get('institution/inquiries')
  async getInstitutionInquiries(@CurrentUser() user: AuthUser) {
    return this.institutionCmsService.getInstitutionInquiries(user.id);
  }

  @Put('institution/inquiries/:id/status')
  async updateInquiryStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: UpdateInquiryStatusInput,
  ) {
    const validated = updateInquiryStatusSchema.parse(body);
    return this.institutionCmsService.updateInquiryStatus(user.id, id, validated.status);
  }
}
