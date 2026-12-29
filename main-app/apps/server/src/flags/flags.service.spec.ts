import { afterEach, describe, expect, it } from 'vitest';
import type { AppConfig } from '../infra/config/env.schema.js';
import { FlagsService } from './flags.service.js';

async function start(overrides: Record<string, boolean>): Promise<FlagsService> {
  const config = { flags: { launchDarklySdkKey: undefined, overrides } } as unknown as AppConfig;
  const service = new FlagsService(config);
  await service.onModuleInit();
  return service;
}

describe('FlagsService', () => {
  let service: FlagsService | undefined;
  afterEach(async () => {
    await service?.onApplicationShutdown();
    service = undefined;
  });

  it('uses each flag’s default when nothing overrides it', async () => {
    service = await start({});
    await expect(service.isEnabled('sepayAutoConfirm')).resolves.toBe(true);
    await expect(service.isEnabled('receiptUploads', { userId: 'u1' })).resolves.toBe(true);
  });

  it('applies FEATURE_FLAGS overrides', async () => {
    service = await start({ 'weekly-debt-reminders': false, 'receipt-uploads': false });
    await expect(service.isEnabled('weeklyDebtReminders')).resolves.toBe(false);
    await expect(service.isEnabled('receiptUploads', { userId: 'u1' })).resolves.toBe(false);
    await expect(service.isEnabled('sepayAutoConfirm')).resolves.toBe(true);
  });

  it('sends the web app only client flags', async () => {
    service = await start({ 'receipt-uploads': false, 'sepay-auto-confirm': false });
    await expect(service.clientFlags('u1')).resolves.toEqual({
      flags: { receiptUploads: false },
    });
  });
});
