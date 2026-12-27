import 'reflect-metadata'
import { Inject, Injectable, Module } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Prawnwire, PrawnwireError } from 'prawnwire'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  InjectPrawnwire,
  PRAWNWIRE_CLIENT,
  PrawnwireModule,
  PrawnwireService,
  type PrawnwireModuleOptions,
} from '../src/index'
import { startMock, type Mock } from './mock-server'

const accepted = { To: 'grace@example.org', SubmittedAt: '2026-12-11T09:00:00.000Z', MessageID: 'msg-1', ErrorCode: 0, Message: 'OK' }
const message = { from: 'Ada <ada@example.com>', to: 'grace@example.org', subject: 'Hello', text: 'Hi' }

let mock: Mock
beforeEach(async () => {
  mock = await startMock(() => ({ body: accepted }))
})
afterEach(async () => {
  await mock.close()
  delete process.env.PRAWNWIRE_API_KEY
})

describe('forRoot', () => {
  it('provides the client and a service that sends through it', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url })],
    }).compile()
    const service = moduleRef.get(PrawnwireService)

    expect(service.client).toBeInstanceOf(Prawnwire)
    expect(moduleRef.get(PRAWNWIRE_CLIENT)).toBe(service.client)

    const result = await service.send(message)
    expect(result.messageId).toBe('msg-1')
    expect(mock.requests).toHaveLength(1)
    expect(mock.requests[0]).toMatchObject({ method: 'POST', url: '/v1/email' })
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_root')
    expect(mock.requests[0]?.json).toEqual({ From: 'Ada <ada@example.com>', To: 'grace@example.org', Subject: 'Hello', TextBody: 'Hi' })
  })

  it('sends a batch and exposes every resource of the client', async () => {
    mock.requests.length = 0
    const batchMock = await startMock(() => ({ body: [accepted, { ErrorCode: 300, Message: 'Provide a TextBody, an HtmlBody, or both.' }] }))
    try {
      const moduleRef = await Test.createTestingModule({
        imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: batchMock.url })],
      }).compile()
      const service = moduleRef.get(PrawnwireService)
      const results = await service.sendBatch([message, { ...message, text: undefined }])
      expect(results.map((r) => r.ok)).toEqual([true, false])
      expect(batchMock.requests[0]?.url).toBe('/v1/email/batch')
      expect(typeof service.client.contacts.upsert).toBe('function')
      expect(typeof service.client.agentMailboxes.messages.send).toBe('function')
    } finally {
      await batchMock.close()
    }
  })

  it('sends with a template, singly and in a batch, and exposes the new resources', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url })],
    }).compile()
    const service = moduleRef.get(PrawnwireService)
    const templated = { from: 'Ada <ada@example.com>', to: 'grace@example.org', templateAlias: 'receipt', templateModel: { name: 'Grace', receipt_id: 'R-7' } }

    const result = await service.sendWithTemplate(templated)
    expect(result.messageId).toBe('msg-1')
    expect(mock.requests[0]).toMatchObject({ method: 'POST', url: '/v1/email/withTemplate' })
    expect(mock.requests[0]?.json).toEqual({
      From: 'Ada <ada@example.com>',
      To: 'grace@example.org',
      TemplateAlias: 'receipt',
      TemplateModel: { name: 'Grace', receipt_id: 'R-7' },
    })

    const batchMock = await startMock(() => ({ body: [accepted] }))
    try {
      const batchService = (
        await Test.createTestingModule({ imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: batchMock.url })] }).compile()
      ).get(PrawnwireService)
      const results = await batchService.sendBatchWithTemplates([templated])
      expect(results.map((r) => r.ok)).toEqual([true])
      expect(batchMock.requests[0]).toMatchObject({ method: 'POST', url: '/v1/email/batchWithTemplates' })
      expect(batchMock.requests[0]?.json).toEqual({ Messages: [expect.objectContaining({ TemplateAlias: 'receipt' })] })
    } finally {
      await batchMock.close()
    }
    expect(typeof service.client.templates.list).toBe('function')
    expect(typeof service.client.campaigns.update).toBe('function')
    expect(typeof service.client.events.send).toBe('function')
  })

  it('reads PRAWNWIRE_API_KEY when apiKey is left out', async () => {
    process.env.PRAWNWIRE_API_KEY = 'pw_test_from_env'
    const moduleRef = await Test.createTestingModule({ imports: [PrawnwireModule.forRoot({ baseUrl: mock.url })] }).compile()
    await moduleRef.get(PrawnwireService).send(message)
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_from_env')
  })

  it('fails at start-up when there is no key', async () => {
    delete process.env.PRAWNWIRE_API_KEY
    const failure = await Test.createTestingModule({ imports: [PrawnwireModule.forRoot({})] })
      .compile()
      .then(
        () => undefined,
        (error: unknown) => error,
      )
    expect(failure).toBeInstanceOf(PrawnwireError)
    expect((failure as PrawnwireError).code).toBe('missing_api_key')
  })

  it('injects the client with @InjectPrawnwire()', async () => {
    @Injectable()
    class Mailer {
      constructor(@InjectPrawnwire() readonly client: Prawnwire) {}
    }
    const moduleRef = await Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url })],
      providers: [Mailer],
    }).compile()
    expect(moduleRef.get(Mailer).client).toBe(moduleRef.get(PrawnwireService).client)
  })

  it('is global only when asked', async () => {
    @Injectable()
    class Consumer {
      constructor(@Inject(PrawnwireService) readonly service: PrawnwireService) {}
    }
    @Module({ providers: [Consumer], exports: [Consumer] })
    class ConsumerModule {}

    const withoutGlobal = Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url }), ConsumerModule],
    }).compile()
    await expect(withoutGlobal).rejects.toThrow(/PrawnwireService/)

    const withGlobal = await Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url, isGlobal: true }), ConsumerModule],
    }).compile()
    expect(withGlobal.get(Consumer).service).toBeInstanceOf(PrawnwireService)
  })
})

describe('forRootAsync', () => {
  @Injectable()
  class ConfigService {
    readonly values = { key: 'pw_test_async', baseUrl: mock.url }
  }
  @Module({ providers: [ConfigService], exports: [ConfigService] })
  class ConfigModule {}

  it('builds the options with a factory that injects a provider', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PrawnwireModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: async (config: ConfigService): Promise<PrawnwireModuleOptions> => ({ apiKey: config.values.key, baseUrl: config.values.baseUrl }),
        }),
      ],
    }).compile()
    await moduleRef.get(PrawnwireService).send(message)
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_async')
  })

  it('builds the options with a class', async () => {
    @Injectable()
    class OptionsFactory {
      createPrawnwireOptions(): PrawnwireModuleOptions {
        return { apiKey: 'pw_test_class', baseUrl: mock.url }
      }
    }
    const moduleRef = await Test.createTestingModule({ imports: [PrawnwireModule.forRootAsync({ useClass: OptionsFactory })] }).compile()
    await moduleRef.get(PrawnwireService).send(message)
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_class')
  })

  it('builds the options with an existing provider', async () => {
    @Injectable()
    class ExistingFactory {
      createPrawnwireOptions(): PrawnwireModuleOptions {
        return { apiKey: 'pw_test_existing', baseUrl: mock.url }
      }
    }
    @Module({ providers: [ExistingFactory], exports: [ExistingFactory] })
    class ExistingModule {}
    const moduleRef = await Test.createTestingModule({
      imports: [PrawnwireModule.forRootAsync({ imports: [ExistingModule], useExisting: ExistingFactory })],
    }).compile()
    await moduleRef.get(PrawnwireService).send(message)
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_existing')
  })
})

describe('forFeature', () => {
  it('registers a named client next to the default one', async () => {
    @Injectable()
    class Both {
      constructor(
        @InjectPrawnwire() readonly main: Prawnwire,
        @InjectPrawnwire('billing') readonly billing: Prawnwire,
      ) {}
    }
    @Module({ imports: [PrawnwireModule.forFeature('billing', { apiKey: 'pw_test_billing', baseUrl: mock.url })], providers: [Both] })
    class FeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [PrawnwireModule.forRoot({ apiKey: 'pw_test_root', baseUrl: mock.url, isGlobal: true }), FeatureModule],
    }).compile()
    const { main, billing } = moduleRef.get(Both)
    expect(billing).not.toBe(main)

    await main.emails.send(message)
    await billing.emails.send(message)
    expect(mock.requests.map((r) => r.headers.authorization)).toEqual(['Bearer pw_test_root', 'Bearer pw_test_billing'])
  })

  it('builds a named client from a factory', async () => {
    @Injectable()
    class Settings {
      readonly key = 'pw_test_support'
    }
    @Module({ providers: [Settings], exports: [Settings] })
    class SettingsModule {}
    @Injectable()
    class Support {
      constructor(@InjectPrawnwire('support') readonly client: Prawnwire) {}
    }
    @Module({
      imports: [
        PrawnwireModule.forFeatureAsync('support', {
          imports: [SettingsModule],
          inject: [Settings],
          useFactory: (settings: Settings) => ({ apiKey: settings.key, baseUrl: mock.url }),
        }),
      ],
      providers: [Support],
    })
    class SupportModule {}

    const moduleRef = await Test.createTestingModule({ imports: [SupportModule] }).compile()
    await moduleRef.get(Support).client.emails.send(message)
    expect(mock.requests[0]?.headers.authorization).toBe('Bearer pw_test_support')
  })
})
