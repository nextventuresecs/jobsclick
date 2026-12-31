import {
  Controller,
  Get,
  Header,
  Put,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UsePipes,
  UseGuards,
  Inject,
  BadRequestException,
  NotFoundException,
  Optional,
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
  resumeSelectionQuerySchema,
  seekerMediaKindSchema,
  profileVisibilityUpdateSchema,
  createFeaturedProjectSchema,
  updateFeaturedProjectSchema,
  socialPostSchema,
  businessProfileSchema,
  institutionProfileSchema,
  publicDirectoryQuerySchema,
  publicBusinessDirectoryItemSchema,
  publicInstitutionDirectoryItemSchema,
  type PublicDirectoryQuery,
  institutionCmsSchema,
  quickAddStudentSchema,
  createInstitutionInquirySchema,
  updateInquiryStatusSchema,
  institutionStudentMessageSchema,
  JobSeekerProfileInput,
  ProfileVisibilityUpdateInput,
  PortfolioItem,
  SocialPostItem,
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

  // JS-03 / Hard Invariant #8a: Allow-listed owner-only Digital CV data (preview & PDF source of truth)
  @Roles('job_seeker', 'admin')
  @Get('seeker/me/resume')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async getSeekerResumeMe(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, unknown>,
  ) {
    const selection = resumeSelectionQuerySchema.parse(query ?? {});
    return this.profilesService.getSeekerResumeMe(user.id, selection);
  }

  @Roles('job_seeker', 'admin')
  @Get('seeker/me/resume/entitlement')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async getSeekerResumeEntitlementMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.getResumeEntitlementMe(user.id);
  }

  @Roles('job_seeker', 'admin')
  @Throttle({ default: { limit: 10, ttl: 3600000 } })
  @Post('seeker/me/resume/checkout')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async createSeekerResumeCheckoutMe(
    @CurrentUser() user: AuthUser,
    @Req() req?: FastifyRequest,
  ) {
    const rawKey = req?.headers?.['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey : undefined;
    return this.profilesService.createResumeProCheckoutMe(user.id, idempotencyKey);
  }

  // Same-origin PDF stream for pop-up-free iframe printing
  @Roles('job_seeker', 'admin')
  @Get('seeker/me/pdf/file')
  async getSeekerPdfFileMe(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, unknown>,
    @Res() reply: FastifyReply,
  ) {
    const selection = resumeSelectionQuerySchema.parse(query ?? {});
    const result = await this.profilesService.getSeekerPdfStream(user.id, selection);
    reply.header('Cache-Control', 'no-store');
    if (result.pending || !result.buffer) {
      reply.code(202).header('Retry-After', '2').send({ status: 'pending' });
      return;
    }
    reply
      .code(200)
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', 'inline; filename="JobsClick-resume.pdf"')
      .send(result.buffer);
  }

  // JS-03 / Hard Invariant #8a: Authenticated digital CV vector PDF download
  @Roles('job_seeker', 'admin')
  @Get('seeker/me/pdf')
  async getSeekerPdfMe(
    @CurrentUser() user: AuthUser,
    @Query() query?: Record<string, unknown>,
    @Res({ passthrough: true }) reply?: FastifyReply,
  ) {
    const selection = resumeSelectionQuerySchema.parse(query ?? {});
    const result = await this.profilesService.getSeekerPdfDownload(user.id, selection);
    reply?.header('Cache-Control', 'no-store');
    if (!result.downloadUrl) reply?.code(202).header('Retry-After', '2');
    return result;
  }

  // JS-02: Authenticated multipart image upload for seeker photo / featured cover / entry logo
  @Roles('job_seeker', 'admin')
  @Post('seeker/me/media')
  async uploadSeekerMediaMe(
    @CurrentUser() user: AuthUser,
    @Query('kind') rawKind: string | undefined,
    @Req() req: FastifyRequest,
  ) {
    const parsedKind = seekerMediaKindSchema.safeParse(rawKind || 'photo');
    if (!parsedKind.success) {
      throw new BadRequestException({ code: 'INVALID_MEDIA_KIND' });
    }
    const multipartReq = req as FastifyRequest & {
      file?: () => Promise<{
        mimetype?: string;
        file?: { truncated?: boolean };
        toBuffer: () => Promise<Buffer>;
      } | undefined>;
    };
    let file:
      | {
          mimetype?: string;
          file?: { truncated?: boolean };
          toBuffer: () => Promise<Buffer>;
        }
      | undefined;
    let buffer: Buffer;
    try {
      file = await multipartReq.file?.();
      if (!file) {
        throw new BadRequestException({ code: 'MEDIA_FILE_REQUIRED' });
      }
      buffer = await file.toBuffer();
      if (file.file?.truncated) {
        throw new BadRequestException({ code: 'MEDIA_TOO_LARGE' });
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      const errCode = (err as { code?: string } | null)?.code;
      if (errCode === 'FST_REQ_FILE_TOO_LARGE') {
        throw new BadRequestException({ code: 'MEDIA_TOO_LARGE' });
      }
      throw new BadRequestException({ code: 'MEDIA_UPLOAD_FAILED' });
    }
    return this.profilesService.uploadSeekerMedia(
      user.id,
      parsedKind.data,
      buffer,
      file.mimetype || '',
    );
  }

  // Seeker Visibility, Portfolio Projects & Social Embeds
  @Roles('job_seeker', 'admin')
  @Put('seeker/me/visibility')
  async updateSeekerVisibilityMe(
    @CurrentUser() user: AuthUser,
    @Body() body: ProfileVisibilityUpdateInput,
  ) {
    const validated = profileVisibilityUpdateSchema.parse(body);
    return this.profilesService.updateSeekerVisibility(user.id, validated);
  }

  @Roles('job_seeker', 'admin')
  @Get('seeker/me/projects')
  async listSeekerProjectsMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.listSeekerProjects(user.id);
  }

  @Roles('job_seeker', 'admin')
  @Get('seeker/me/projects/preview')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async previewSeekerProjectsMe(
    @CurrentUser() user: AuthUser,
    @Query('audience') audience?: string,
  ) {
    const normalized: 'employer' | 'public' = audience === 'employer' ? 'employer' : 'public';
    return this.profilesService.previewSeekerProjects(user.id, normalized);
  }

  @Roles('job_seeker', 'admin')
  @Post('seeker/me/projects')
  async createSeekerProjectMe(
    @CurrentUser() user: AuthUser,
    @Body() body: PortfolioItem,
  ) {
    const validated = createFeaturedProjectSchema.parse(body);
    return this.profilesService.createSeekerProject(user.id, validated);
  }

  @Roles('job_seeker', 'admin')
  @Patch('seeker/me/projects/:projectId')
  async updateSeekerProjectMe(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Body() body: PortfolioItem,
  ) {
    const validated = updateFeaturedProjectSchema.parse(body);
    return this.profilesService.updateSeekerProject(user.id, projectId, validated);
  }

  @Roles('job_seeker', 'admin')
  @Post('seeker/me/projects/:projectId/restore')
  async restoreSeekerProjectMe(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
  ) {
    return this.profilesService.restoreSeekerProject(user.id, projectId);
  }

  @Roles('job_seeker', 'admin')
  @Delete('seeker/me/projects/:projectId')
  async deleteSeekerProjectMe(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
  ) {
    return this.profilesService.deleteSeekerProject(user.id, projectId);
  }

  @Roles('job_seeker', 'admin')
  @Get('seeker/me/social-posts')
  async listSeekerSocialPostsMe(@CurrentUser() user: AuthUser) {
    return this.profilesService.listSeekerSocialPosts(user.id);
  }

  @Roles('job_seeker', 'admin')
  @Post('seeker/me/social-posts')
  async createSeekerSocialPostMe(
    @CurrentUser() user: AuthUser,
    @Body() body: SocialPostItem,
  ) {
    const validated = socialPostSchema.parse(body);
    return this.profilesService.createSeekerSocialPost(user.id, validated);
  }

  @Roles('job_seeker', 'admin')
  @Delete('seeker/me/social-posts/:postId')
  async deleteSeekerSocialPostMe(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ) {
    return this.profilesService.deleteSeekerSocialPost(user.id, postId);
  }

  @Public()
  @Get('public/p/:handle/projects/:slug')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('Vary', 'Cookie')
  async getPublicProjectBySlug(
    @Param('handle') handle: string,
    @Param('slug') slug: string,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.profilesService.getPublicProjectBySlug(handle, slug, user ?? null);
  }

  @Public()
  @Get('public/p/:handle')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('Vary', 'Cookie')
  async getPublicPortfolioByHandle(@Param('handle') handle: string) {
    return this.profilesService.getPublicPortfolioByHandle(handle);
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
      throw new NotFoundException({ code: 'SEEKER_PROFILE_NOT_FOUND', message: 'Job seeker profile not found' });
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

  @Roles('employer', 'admin')
  @Put('business/me')
  async updateBusinessProfileMe(
    @CurrentUser() user: AuthUser,
    @Body() body: BusinessProfileInput,
  ) {
    const validated = businessProfileSchema.parse(body);
    return this.profilesService.updateBusinessProfileMe(user.id, validated);
  }

  @Public()
  @Get('business')
  @Header('Cache-Control', 'public, s-maxage=60')
  async listPublicBusinesses(@Query(new ZodValidationPipe(publicDirectoryQuerySchema)) query: PublicDirectoryQuery) {
    const businesses = await this.publicDiscovery.directory('business', query);
    return publicBusinessDirectoryItemSchema.array().parse(businesses);
  }

  @Public()
  @Get('business/:slug')
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  async getBusinessProfilePublic(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException({ code: 'BUSINESS_PROFILE_NOT_FOUND', message: 'Business profile not found' });
    }
    return this.profilesService.getBusinessProfilePublic(slug);
  }

  // QR Code Generation for Company Profile Page (EMP-03 / ID-02)
  @Public()
  @Get('business/:slug/qr')
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  async getBusinessQr(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException({ code: 'BUSINESS_PROFILE_NOT_FOUND', message: 'Business profile not found' });
    }
    return this.profilesService.generateBusinessQr(slug);
  }

  // Institution Profile Endpoints (INT-01)
  @Roles('institution', 'intermediary', 'admin')
  @Get('institution/students')
  async getInstitutionStudents(@CurrentUser() user: AuthUser) {
    return this.profilesService.getInstitutionStudents(user.id, user.role);
  }

  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Get('institution/students/:profileId/applications')
  async getInstitutionStudentApplications(
    @CurrentUser() user: AuthUser,
    @Param('profileId') profileId: string,
  ) {
    return this.profilesService.getInstitutionStudentApplications(user.id, profileId);
  }

  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Get('institution/students/:profileId/resume')
  async getInstitutionStudentResume(
    @CurrentUser() user: AuthUser,
    @Param('profileId') profileId: string,
  ) {
    return this.profilesService.getInstitutionStudentResume(user.id, profileId);
  }

  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Get('institution/students/:profileId/messages')
  async getInstitutionStudentMessages(
    @CurrentUser() user: AuthUser,
    @Param('profileId') profileId: string,
  ) {
    return this.profilesService.getInstitutionStudentMessages(user.id, profileId);
  }

  @Roles('institution', 'intermediary')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('institution/students/:profileId/messages')
  async sendInstitutionStudentMessage(
    @CurrentUser() user: AuthUser,
    @Param('profileId') profileId: string,
    @Body() body: unknown,
  ) {
    const parsed = institutionStudentMessageSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ code: 'INSTITUTION_MESSAGE_INVALID' });
    }
    return this.profilesService.sendInstitutionStudentMessage(
      user.id,
      profileId,
      parsed.data.body,
    );
  }

  @Roles('job_seeker')
  @Header('Cache-Control', 'private, no-store')
  @Get('seeker/me/institution-messages')
  async getInstitutionMessageInbox(@CurrentUser() user: AuthUser) {
    return this.profilesService.getInstitutionStudentMessages(user.id);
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

  @Roles('institution', 'intermediary', 'admin')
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
      throw new NotFoundException({ code: 'INSTITUTION_PROFILE_NOT_FOUND', message: 'Institution profile not found' });
    }
    const profile = await this.profilesService.getInstitutionProfilePublic(slug);
    if (!profile) {
      throw new NotFoundException({ code: 'INSTITUTION_PROFILE_NOT_FOUND', message: 'Institution profile not found' });
    }
    return profile;
  }

  // Institution CMS Endpoints (INT-02, INT-03, T-18, ID-02)
  @Public()
  @Get('institution/:slug/cms')
  async getInstitutionCms(@Param('slug') slug: string) {
    if (isUuid(slug)) {
      throw new NotFoundException({ code: 'INSTITUTION_PROFILE_NOT_FOUND', message: 'Institution profile not found' });
    }
    return this.institutionCmsService.getCmsData(slug);
  }

  @Roles('institution', 'intermediary', 'admin')
  @Get('institution/cms')
  async getEditableCms(@CurrentUser() user: AuthUser) {
    return this.institutionCmsService.getEditableCms(user.id);
  }

  @Roles('institution', 'intermediary', 'admin')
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

  @Roles('institution', 'intermediary', 'admin')
  @Get('institution/inquiries')
  async getInstitutionInquiries(@CurrentUser() user: AuthUser) {
    return this.institutionCmsService.getInstitutionInquiries(user.id);
  }

  @Roles('institution', 'intermediary', 'admin')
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
