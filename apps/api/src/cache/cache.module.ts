import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service.js';
import { CacheInvalidationService } from './cache-invalidation.service.js';

@Global()
@Module({
  providers: [CacheService, CacheInvalidationService],
  exports: [CacheService, CacheInvalidationService],
})
export class CacheModule {}
