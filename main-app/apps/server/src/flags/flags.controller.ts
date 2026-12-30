import { Controller, Get } from '@nestjs/common';
import type { FlagsResponse } from '@twg/shared';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { FlagsService } from './flags.service.js';

@Controller('flags')
export class FlagsController {
  constructor(private readonly flags: FlagsService) {}

  /** The flags the web app reads, for the signed-in user. */
  @Get()
  get(@CurrentUser() user: AuthUser): Promise<FlagsResponse> {
    return this.flags.clientFlags(user.id);
  }
}
