# @prawnwire/nestjs

NestJS module for the [Prawnwire](https://prawnwire.com) email API. It gives your application an injectable
`PrawnwireService` that exposes the [`prawnwire`](https://www.npmjs.com/package/prawnwire) client, and a guard that checks the
signature of Prawnwire webhooks on the raw request body.

Works with NestJS 10 and 11 (peer dependencies), on Node 18 and newer. It ships ESM and CommonJS builds with type declarations.

```sh
npm install @prawnwire/nestjs prawnwire @nestjs/common @nestjs/core reflect-metadata rxjs
# or: pnpm add @prawnwire/nestjs prawnwire
```

## Register the module

```ts
import { Module } from '@nestjs/common'
import { PrawnwireModule } from '@prawnwire/nestjs'

@Module({
  imports: [
    PrawnwireModule.forRoot({
      apiKey: process.env.PRAWNWIRE_API_KEY, // optional: the client reads PRAWNWIRE_API_KEY when this is left out
      webhookSecret: process.env.PRAWNWIRE_WEBHOOK_SECRET, // only for the webhook guard
      isGlobal: true, // optional: use PrawnwireService in every module without importing this one
    }),
  ],
})
export class AppModule {}
```

The options are everything the `prawnwire` client takes (`baseUrl`, `timeoutMs`, `fetch`), plus `apiKey`,
`webhookSecret` and `webhookToleranceSeconds`. With no key in the options or the environment the application fails at
start-up with a `PrawnwireError` whose `code` is `missing_api_key`, not at the first request.

### Options from other providers

```ts
PrawnwireModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    apiKey: config.getOrThrow('PRAWNWIRE_API_KEY'),
    webhookSecret: config.get('PRAWNWIRE_WEBHOOK_SECRET'),
  }),
  isGlobal: true,
})
```

`useClass` and `useExisting` work too: the class has a `createPrawnwireOptions()` method that returns the options.

## Send and use the client

```ts
import { Injectable } from '@nestjs/common'
import { PrawnwireService } from '@prawnwire/nestjs'

@Injectable()
export class WelcomeMailer {
  constructor(private readonly prawnwire: PrawnwireService) {}

  async send(to: string) {
    const { messageId } = await this.prawnwire.send({
      from: 'Ada <ada@example.com>',
      to,
      subject: 'Welcome',
      text: 'Hi, welcome aboard.',
    })
    return messageId
  }

  contacts() {
    // the whole client: emails, contacts, lists, agentMailboxes, agentWebhooks and the rest
    return this.prawnwire.client.contacts.list({ status: 'subscribed' })
  }
}
```

`PrawnwireService` has `client` (the `Prawnwire` instance), `send(message)`, `sendBatch(messages)`, `sendWithTemplate(message)` and
`sendBatchWithTemplates(messages)`. To inject the client itself, use `@InjectPrawnwire()`:

```ts
constructor(@InjectPrawnwire() private readonly client: Prawnwire) {}
```

## Send with a template

Write a template once (`prawnwire.client.templates.create`, or in the Console), then send it with the values for each message:

```ts
await this.prawnwire.sendWithTemplate({
  from: 'Northwind <billing@example.com>',
  to: 'ada@example.com',
  templateAlias: 'receipt', // or templateId: 7
  templateModel: { name: 'Ada', receipt_id: 'R-7' },
})
```

The keys of `templateModel` are yours and are never renamed. The client also has `templates`, `events`, `campaigns`, `flows`, `segments`, `forms` and
the rest of the Newsletters API: see the [prawnwire package](https://github.com/prawnwire/prawnwire-node#readme).

## More than one key: `forFeature`

Register extra clients by name, for a second organization or a key with other scopes. They sit next to the default client.

```ts
@Module({
  imports: [
    PrawnwireModule.forFeature('billing', { apiKey: process.env.BILLING_PRAWNWIRE_KEY }),
    // or with a factory: PrawnwireModule.forFeatureAsync('billing', { inject: [ConfigService], useFactory: ... })
  ],
  providers: [InvoiceMailer],
})
export class BillingModule {}

@Injectable()
export class InvoiceMailer {
  constructor(@InjectPrawnwire('billing') private readonly billing: Prawnwire) {}
}
```

## Verify webhooks

Prawnwire signs every webhook delivery with `Prawnwire-Signature`. The signature covers the body exactly as it was sent, so
create the application with the raw body kept:

```ts
const app = await NestFactory.create(AppModule, { rawBody: true })
```

Then guard the route:

```ts
import { Controller, Post } from '@nestjs/common'
import type { WebhookEvent } from 'prawnwire'
import { PrawnwireEvent, PrawnwireWebhook } from '@prawnwire/nestjs'

@Controller('webhooks')
export class WebhooksController {
  @Post('prawnwire')
  @PrawnwireWebhook() // checks the signature with the webhookSecret of the module; 401 when it is not valid
  handle(@PrawnwireEvent() event: WebhookEvent) {
    // event.id is the same on every retry: keep the ids you handled and ignore one you have seen
    return { received: event.id }
  }
}
```

`@PrawnwireWebhook()` is `@UseGuards(PrawnwireWebhookGuard)` plus options. Give it `{ secret, toleranceSeconds }` to override
the module's values for one route or controller, which is how you serve Newsletters hooks and agent webhooks, each with its
own secret, in one application. `@PrawnwireEvent()` gives the handler the event parsed from the raw body.

The guard fails closed: a bad or missing signature is 401, and an application with no secret or without `rawBody: true` answers
500 and never lets a request through. A module with no `webhookSecret` still works for the routes that name their own `secret`.
The guard is plain `request.rawBody` and `request.headers`, so it works with the Express and Fastify adapters; the tests here
run on Express.

## Tests of your own code

`PrawnwireService` is a normal provider, so replace it in `Test.createTestingModule(...).overrideProvider(PrawnwireService)`, or
point the module at a local server with `baseUrl` and a `pw_test_` key.

## For maintainers

- This package needs `prawnwire` 0.3.0 or newer (the contact, hook and webhook calls). **Publish the Node SDK 0.3.0 to npm
  first.** Until then the dev dependency is a local tarball (`file:../prawnwire-node/prawnwire-0.3.0.tgz`, made with
  `npm pack` in the SDK) and there is no lockfile. After 0.3.0 is on npm: change the dev dependency to `^0.3.0`, run
  `pnpm install`, commit `pnpm-lock.yaml`, and switch the workflows to `--frozen-lockfile`.
- The workflows test NestJS 10 and 11. NestJS 12 is not covered yet.
- `pnpm run typecheck`, `pnpm test` (at most 3 workers) and `pnpm run build` are the checks. Releases are published from a `v*`
  tag by `.github/workflows/release.yml`.

## License

MIT
