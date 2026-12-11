import { type DynamicModule, type InjectionToken, Module, type ModuleMetadata, type OptionalFactoryDependency } from '@nestjs/common'
import { Prawnwire } from 'prawnwire'
import { PRAWNWIRE_CLIENT, getPrawnwireToken } from './constants'
import type { PrawnwireClientOptions } from './interfaces'
import { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } from './module-definition'
import { PrawnwireService } from './prawnwire.service'

/** Fails at start-up, not at the first request, when there is no key: the client throws `missing_api_key`. */
const createClient = (options: PrawnwireClientOptions): Prawnwire => {
  const { apiKey, ...rest } = options
  return new Prawnwire(apiKey, rest)
}

/** The options of one named client, made by a factory that may inject other providers. */
export interface PrawnwireFeatureAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  useFactory: (...args: any[]) => PrawnwireClientOptions | Promise<PrawnwireClientOptions>
  inject?: (InjectionToken | OptionalFactoryDependency)[]
}

/** Holds the named clients. A module of its own, so that its providers stay apart from the default client's. */
@Module({})
export class PrawnwireFeatureModule {}

/**
 * The Prawnwire client for a Nest application.
 *
 * `forRoot(options)` and `forRootAsync({ useFactory, inject, imports })` (also `useClass` and `useExisting`) register the
 * default client and `PrawnwireService`. Pass `isGlobal: true` to use them in every module without importing this one.
 * `forFeature(name, options)` and `forFeatureAsync(name, ...)` register more clients, for a second organization or key.
 */
@Module({
  providers: [
    { provide: PRAWNWIRE_CLIENT, useFactory: createClient, inject: [MODULE_OPTIONS_TOKEN] },
    PrawnwireService,
  ],
  exports: [PRAWNWIRE_CLIENT, PrawnwireService, MODULE_OPTIONS_TOKEN],
})
export class PrawnwireModule extends ConfigurableModuleClass {
  /** Register a client under a name. Inject it with `@InjectPrawnwire(name)`. */
  static forFeature(name: string, options: PrawnwireClientOptions): DynamicModule {
    const token = getPrawnwireToken(name)
    return {
      module: PrawnwireFeatureModule,
      providers: [{ provide: token, useFactory: () => createClient(options) }],
      exports: [token],
    }
  }

  /** Register a client under a name, with options from a factory. */
  static forFeatureAsync(name: string, options: PrawnwireFeatureAsyncOptions): DynamicModule {
    const token = getPrawnwireToken(name)
    return {
      module: PrawnwireFeatureModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: token,
          useFactory: async (...args: unknown[]) => createClient(await options.useFactory(...args)),
          inject: options.inject ?? [],
        },
      ],
      exports: [token],
    }
  }
}
