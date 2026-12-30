import { Global, Module } from '@nestjs/common';
import { FlagsService } from './flags.service.js';

/** Feature flags for the API and the worker. The HTTP endpoint lives in FlagsController. */
@Global()
@Module({
  providers: [FlagsService],
  exports: [FlagsService],
})
export class FlagsModule {}
