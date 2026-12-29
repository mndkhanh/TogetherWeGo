import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type FinanceOverviewResponse,
  type FinanceQuery,
  financeQuerySchema,
  type PersonalEntryData,
  type PersonalEntryResponse,
  personalEntrySchema,
} from '@twg/shared';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FinanceService } from './finance.service.js';

const EntryId = () => Param('entryId', new ParseUUIDPipe());

/** The signed-in person's private finances. Nothing here is visible to anyone else. */
@Controller('me/finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get()
  overview(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(financeQuerySchema)) query: FinanceQuery,
  ): Promise<FinanceOverviewResponse> {
    return this.finance.overview(user.id, query);
  }

  @Post('entries')
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(personalEntrySchema)) body: PersonalEntryData,
  ): Promise<PersonalEntryResponse> {
    return this.finance.create(user.id, body);
  }

  @Put('entries/:entryId')
  update(
    @CurrentUser() user: AuthUser,
    @EntryId() entryId: string,
    @Body(new ZodValidationPipe(personalEntrySchema)) body: PersonalEntryData,
  ): Promise<PersonalEntryResponse> {
    return this.finance.update(user.id, entryId, body);
  }

  @Delete('entries/:entryId')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @EntryId() entryId: string): Promise<void> {
    return this.finance.remove(user.id, entryId);
  }
}
