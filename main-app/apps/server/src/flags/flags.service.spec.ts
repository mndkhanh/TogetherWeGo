import { afterEach, describe, expect, it } from 'vitest';
import type { AppConfig } from '../infra/config/env.schema.js';
import type { PrismaService } from '../infra/prisma/prisma.service.js';
import { FlagsService } from './flags.service.js';

async function start(
  overrides: Record<string, boolean>,
  setup: Partial<Pick<AppConfig, 'ai' | 'receipts'>> = {},
  aiAccess = false,
): Promise<FlagsService> {
  const config = {
    flags: { launchDarklySdkKey: undefined, overrides },
    ...setup,
  } as unknown as AppConfig;
  const prisma = {
    user: { findUnique: async () => ({ aiAccess }) },
  } as unknown as PrismaService;
  const service = new FlagsService(config, prisma);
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
      flags: { receiptUploads: false, aiScan: false },
    });
  });

  it('gives the AI scan only to people granted it, once OpenAI and storage are set up', async () => {
    const ai = { apiKey: 'sk-test', model: 'gpt-test' };
    const receipts = { bucket: 'b', region: 'ap-southeast-1', endpoint: undefined };
    const me = { userId: 'u1' };
    service = await start({}, {}, true);
    await expect(service.isEnabled('aiScan', me)).resolves.toBe(false);
    service = await start({}, { ai }, true);
    await expect(service.isEnabled('aiScan', me)).resolves.toBe(false);
    service = await start({}, { ai, receipts }, false);
    await expect(service.isEnabled('aiScan', me)).resolves.toBe(false);
    service = await start({}, { ai, receipts }, true);
    await expect(service.isEnabled('aiScan', me)).resolves.toBe(true);
    await expect(service.isEnabled('aiScan')).resolves.toBe(false);
    service = await start({ 'ai-scan': false }, { ai, receipts }, true);
    await expect(service.isEnabled('aiScan', me)).resolves.toBe(false);
  });
});
