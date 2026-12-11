import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  InternalServerErrorException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { webhooks } from 'prawnwire'
import { PRAWNWIRE_WEBHOOK_METADATA } from './constants'
import type { PrawnwireModuleOptions, PrawnwireWebhookOptions } from './interfaces'
import { MODULE_OPTIONS_TOKEN } from './module-definition'

/** The slice of an Express or Fastify request the guard reads. */
export interface WebhookRequest {
  /** Set by Nest when the application is made with `{ rawBody: true }`. */
  rawBody?: Uint8Array | string
  headers: Record<string, string | string[] | undefined>
}

export const SIGNATURE_HEADER = 'prawnwire-signature'

/**
 * Lets a request through only when its `Prawnwire-Signature` header is a valid signature of the raw body. It checks the
 * bytes as they arrived, so make the application with `NestFactory.create(AppModule, { rawBody: true })`. A request
 * without a valid signature gets 401. A server that has no secret, or no raw body, answers 500 and never lets anything through.
 *
 * The secret is `webhookSecret` of `PrawnwireModule.forRoot`, or the one given to `@PrawnwireWebhook({ secret })`.
 */
@Injectable()
export class PrawnwireWebhookGuard implements CanActivate {
  readonly #reflector: Reflector
  readonly #options: PrawnwireModuleOptions | undefined

  constructor(
    @Inject(Reflector) reflector: Reflector,
    @Optional() @Inject(MODULE_OPTIONS_TOKEN) options?: PrawnwireModuleOptions,
  ) {
    this.#reflector = reflector
    this.#options = options
  }

  canActivate(context: ExecutionContext): boolean {
    const route = this.#reflector.getAllAndOverride<PrawnwireWebhookOptions | undefined>(PRAWNWIRE_WEBHOOK_METADATA, [
      context.getHandler(),
      context.getClass(),
    ])
    const secret = route?.secret ?? this.#options?.webhookSecret
    if (!secret) {
      throw new InternalServerErrorException('No Prawnwire webhook secret is configured.')
    }

    const request = context.switchToHttp().getRequest<WebhookRequest>()
    if (request.rawBody === undefined) {
      throw new InternalServerErrorException('The raw request body is not available. Create the application with { rawBody: true }.')
    }
    const header = request.headers[SIGNATURE_HEADER]
    if (typeof header !== 'string') {
      throw new UnauthorizedException('Missing Prawnwire-Signature header.')
    }

    const toleranceSeconds = route?.toleranceSeconds ?? this.#options?.webhookToleranceSeconds
    const valid = webhooks.verifySignature(request.rawBody, header, secret, toleranceSeconds === undefined ? {} : { toleranceSeconds })
    if (!valid) throw new UnauthorizedException('Invalid Prawnwire webhook signature.')
    return true
  }
}
