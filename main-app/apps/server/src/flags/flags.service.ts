import { basicLogger } from '@launchdarkly/node-server-sdk';
import { LaunchDarklyProvider } from '@launchdarkly/openfeature-node-server';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  type EvaluationContext,
  InMemoryProvider,
  OpenFeature,
  type Provider,
} from '@openfeature/server-sdk';
import { type ClientFlagName, FLAGS, type FlagName, type FlagsResponse } from '@twg/shared';
import { APP_CONFIG } from '../infra/config/app-config.module.js';
import type { AppConfig } from '../infra/config/env.schema.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';

/** Who a flag is evaluated for. Leave it empty for work that isn't for one person (jobs). */
export interface FlagContext {
  userId?: string;
  groupId?: string;
}

type FlagConfiguration = NonNullable<ConstructorParameters<typeof InMemoryProvider>[0]>;

const DOMAIN = 'twg';

/** Configuration a flag's feature needs; without it the flag reads as off. */
const REQUIRES: Partial<Record<FlagName, (config: AppConfig) => boolean>> = {
  // Scans read the uploaded photo, so they need receipt storage as well as an OpenAI key.
  aiScan: (config) => Boolean(config.ai && config.receipts),
};
const LAUNCHDARKLY_INIT_TIMEOUT_SECONDS = 5;

/**
 * Feature flags through OpenFeature, so the code never talks to a vendor SDK directly.
 * - LAUNCHDARKLY_SDK_KEY set: flags come from LaunchDarkly.
 * - Otherwise: FEATURE_FLAGS (local, tests, CI), and every other flag keeps its default.
 * A flag that can't be evaluated (LaunchDarkly down, flag missing) falls back to its default
 * in `FLAGS`, so a flag outage never takes the app down.
 */
@Injectable()
export class FlagsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(FlagsService.name);
  private readonly client = OpenFeature.getClient(DOMAIN);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    const { provider, source } = this.createProvider();
    try {
      await OpenFeature.setProviderAndWait(DOMAIN, provider);
      this.logger.log(`Feature flags from ${source}`);
    } catch (error) {
      // The provider keeps trying in the background; until then every flag is its default.
      this.logger.error(
        { err: error },
        `Feature flags from ${source} aren't ready; using defaults`,
      );
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await OpenFeature.close();
  }

  async isEnabled(name: FlagName, context: FlagContext = {}): Promise<boolean> {
    // A feature that isn't set up on this server is off whatever the flag says.
    const configured = REQUIRES[name];
    if (configured && !configured(this.config)) return false;
    // Paid features also need the person to have been granted them.
    if (name === 'aiScan' && !(await this.hasAiAccess(context.userId))) return false;
    const flag = FLAGS[name];
    return this.client.getBooleanValue(flag.key, flag.default, toEvaluationContext(context));
  }

  private async hasAiAccess(userId: string | undefined): Promise<boolean> {
    if (!userId) return false;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { aiAccess: true },
    });
    return user?.aiAccess ?? false;
  }

  /** The flags the web app reads, evaluated for one user. */
  async clientFlags(userId: string): Promise<FlagsResponse> {
    const names = (Object.keys(FLAGS) as FlagName[]).filter(
      (name): name is ClientFlagName => FLAGS[name].client,
    );
    const values = await Promise.all(names.map((name) => this.isEnabled(name, { userId })));
    return {
      flags: Object.fromEntries(names.map((name, i) => [name, values[i]])) as Record<
        ClientFlagName,
        boolean
      >,
    };
  }

  private createProvider(): { provider: Provider; source: string } {
    const { launchDarklySdkKey, overrides } = this.config.flags;
    if (launchDarklySdkKey) {
      return {
        provider: new LaunchDarklyProvider(
          launchDarklySdkKey,
          { logger: basicLogger({ level: 'warn' }) },
          LAUNCHDARKLY_INIT_TIMEOUT_SECONDS,
        ),
        source: 'LaunchDarkly',
      };
    }
    const configuration: FlagConfiguration = {};
    for (const [key, on] of Object.entries(overrides)) {
      configuration[key] = {
        variants: { on: true, off: false },
        defaultVariant: on ? 'on' : 'off',
        disabled: false,
      };
    }
    return { provider: new InMemoryProvider(configuration), source: 'FEATURE_FLAGS and defaults' };
  }
}

function toEvaluationContext({ userId, groupId }: FlagContext): EvaluationContext {
  return { targetingKey: userId ?? 'system', ...(groupId ? { groupId } : {}) };
}
