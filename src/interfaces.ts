import type { PrawnwireOptions } from 'prawnwire'

/** How a client is made. Everything the `prawnwire` client takes, and the key. */
export interface PrawnwireClientOptions extends PrawnwireOptions {
  /** A `pw_live_...` or `pw_test_...` key. Defaults to the `PRAWNWIRE_API_KEY` environment variable. */
  apiKey?: string
}

/** What `PrawnwireModule.forRoot` takes. */
export interface PrawnwireModuleOptions extends PrawnwireClientOptions {
  /** The `whsec_...` secret that `PrawnwireWebhookGuard` checks signatures with. */
  webhookSecret?: string
  /** The most seconds a signed time may differ from now. Defaults to 300. */
  webhookToleranceSeconds?: number
}

/** What `@PrawnwireWebhook()` takes. Each value overrides the one of the module for that route or controller. */
export interface PrawnwireWebhookOptions {
  secret?: string
  toleranceSeconds?: number
}
