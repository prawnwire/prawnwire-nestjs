import { BadRequestException, type ExecutionContext, SetMetadata, UseGuards, applyDecorators, createParamDecorator } from '@nestjs/common'
import type { WebhookEvent } from 'prawnwire'
import { PRAWNWIRE_WEBHOOK_METADATA } from './constants'
import type { PrawnwireWebhookOptions } from './interfaces'
import { PrawnwireWebhookGuard, type WebhookRequest } from './webhook.guard'

/**
 * Guard a route, or a whole controller, with `PrawnwireWebhookGuard`. The options override the module's webhook secret
 * and tolerance, which is how two endpoints with two secrets (Newsletters hooks and agent webhooks) live in one app.
 *
 * @example
 * \@Post('agent')
 * \@PrawnwireWebhook({ secret: process.env.AGENT_WEBHOOK_SECRET })
 * handle(\@PrawnwireEvent() event: WebhookEvent) {}
 */
export const PrawnwireWebhook = (options: PrawnwireWebhookOptions = {}): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(PRAWNWIRE_WEBHOOK_METADATA, options), UseGuards(PrawnwireWebhookGuard))

/**
 * The event of a webhook request, parsed from the raw body. Use it behind `PrawnwireWebhookGuard`. Its `id` is the same on
 * every retry, so keep the ids you handled and ignore one you have seen.
 */
export const PrawnwireEvent = createParamDecorator((_data: unknown, context: ExecutionContext): WebhookEvent => {
  const { rawBody } = context.switchToHttp().getRequest<WebhookRequest>()
  if (rawBody === undefined) throw new BadRequestException('The raw request body is not available.')
  try {
    const text = typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody)
    return JSON.parse(text) as WebhookEvent
  } catch {
    throw new BadRequestException('The webhook body is not JSON.')
  }
})
