import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  districtIdSchema,
  locationDistrictsQuerySchema,
  locationPincodeParamSchema,
  locationSubmissionsQuerySchema,
  reviewLocationSubmissionSchema,
  submitCustomLocationSchema,
} from '@indian-job-portal/validation';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/guards/roles.guard.js';
import { LocationsService } from './locations.service.js';

@Controller('locations')
export class LocationsController {
  constructor(@Inject(LocationsService) private readonly locationsService: LocationsService) {}

  @Public()
  @Get('states')
  @Header('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800')
  async getStates() {
    return this.locationsService.getStates();
  }

  @Public()
  @Get('districts')
  @Header('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800')
  async getDistricts(@Query() query: Record<string, unknown>) {
    const parsed = locationDistrictsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException('INVALID_STATE_CODE');
    }
    return this.locationsService.getDistricts(parsed.data.state);
  }

  @Public()
  @Get('pincode/:pin')
  @Header('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800')
  async lookupPincode(@Param('pin') pin: string) {
    const parsed = locationPincodeParamSchema.safeParse({ pin });
    if (!parsed.success) {
      throw new BadRequestException('INVALID_PINCODE');
    }
    return this.locationsService.lookupPincode(parsed.data.pin);
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('submissions')
  async submitCustomLocation(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    const parsed = submitCustomLocationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('VALIDATION_FAILED');
    }
    return this.locationsService.submitCustomLocation(parsed.data, user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('admin/submissions')
  async listSubmissions(@Query() query: Record<string, unknown>) {
    const parsed = locationSubmissionsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException('VALIDATION_FAILED');
    }
    return this.locationsService.listSubmissions(
      parsed.data.status,
      parsed.data.limit,
      parsed.data.offset,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Patch('admin/submissions/:id')
  async reviewSubmission(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    const parsedId = districtIdSchema.safeParse(id);
    if (!parsedId.success) {
      throw new BadRequestException('INVALID_SUBMISSION_ID');
    }
    const parsed = reviewLocationSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('VALIDATION_FAILED');
    }
    return this.locationsService.reviewSubmission(parsedId.data, parsed.data, user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('admin/health')
  async getHealth() {
    return this.locationsService.getHealth();
  }
}
