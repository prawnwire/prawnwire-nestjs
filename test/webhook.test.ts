import 'reflect-metadata'
import { createHmac } from 'node:crypto'
import { Body, Controller, Post, UseGuards, type INestApplication, type Type } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { WebhookEvent } from 'prawnwire'
import { afterEach, describe, expect, it } from 'vitest'
import { PrawnwireEvent, PrawnwireModule, PrawnwireWebhook, PrawnwireWebhookGuard } from '../src/index'

const MODULE_SECRET = 'whsec_module_secret_0123456789abcdef'
const ROUTE_SECRET = 'whsec_route_secret_0123456789abcdef'

const event: WebhookEvent = {
  id: 'evt_1842',
  type: 'agent.message.received',
  createdAt: '2026-12-10T09:31:04.000Z',
  orgId: '0b7f3c1e-5a2d-4c8e-9f10-6d3e2a1b4c5d',
  data: { detail: { mailbox: 'walk-3@example.com', messageId: 'aW5ib3g6MTc2NDQ5ODAwMDoxMjM', subject: 'Caf\u00e9 \u20ac' } },
}
// Spaces and an escaped character that JSON.stringify would not write: only the raw bytes carry this signature.
const rawBody = '{ "id" : "evt_1842", "type":"agent.message.received",\n "createdAt":"2026-12-10T09:31:04.000Z", "orgId":"0b7f3c1e-5a2d-4c8e-9f10-6d3e2a1b4c5d", "data":{"detail":{"subject":"Caf\\u00e9 \u20ac"}} }'

const now = () => Math.floor(Date.now() / 1000)
const sign = (secret: string, t: number, body: string) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`

@Controller('hooks')
class HooksController {
  @Post('guarded')
  @UseGuards(PrawnwireWebhookGuard)
  guarded(@PrawnwireEvent() received: WebhookEvent, @Body() body: { id: string }) {
    return { id: received.id, type: received.type, bodyId: body.id }
  }

  @Post('decorated')
  @PrawnwireWebhook()
  decorated(@PrawnwireEvent() received: WebhookEvent) {
    return { id: received.id }
  }

  @Post('route-secret')
  @PrawnwireWebhook({ secret: ROUTE_SECRET, toleranceSeconds: 10 })
  routeSecret(@PrawnwireEvent() received: WebhookEvent) {
    return { id: received.id }
  }
}

let app: INestApplication | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

async function start(imports: Type[] | any[], rawBodyOption = true): Promise<string> {
  const moduleRef = await Test.createTestingModule({ imports, controllers: [HooksController] }).compile()
  app = moduleRef.createNestApplication(rawBodyOption ? { rawBody: true } : {})
  await app.listen(0, '127.0.0.1')
  const address = app.getHttpServer().address() as { port: number }
  return `http://127.0.0.1:${address.port}/hooks`
}

const post = (url: string, body: string, signature?: string) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(signature ? { 'prawnwire-signature': signature } : {}) }, body })

describe('PrawnwireWebhookGuard with the module secret', () => {
  const withSecret = () => [PrawnwireModule.forRoot({ apiKey: 'pw_test_guard', webhookSecret: MODULE_SECRET })]

  it('lets a correctly signed request through and gives the handler the event', async () => {
    const base = await start(withSecret())
    const response = await post(`${base}/guarded`, rawBody, sign(MODULE_SECRET, now(), rawBody))
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ id: 'evt_1842', type: 'agent.message.received', bodyId: 'evt_1842' })
  })

  it('checks the bytes as they arrived, not a re-serialised body', async () => {
    const base = await start(withSecret())
    const reserialised = JSON.stringify(JSON.parse(rawBody))
    expect(reserialised).not.toBe(rawBody)
    const response = await post(`${base}/guarded`, rawBody, sign(MODULE_SECRET, now(), reserialised))
    expect(response.status).toBe(401)
  })

  it('refuses a changed body, a wrong secret, a missing header and a malformed header', async () => {
    const base = await start(withSecret())
    const signature = sign(MODULE_SECRET, now(), rawBody)
    expect((await post(`${base}/guarded`, rawBody.replace('evt_1842', 'evt_9999'), signature)).status).toBe(401)
    expect((await post(`${base}/guarded`, rawBody, sign(ROUTE_SECRET, now(), rawBody))).status).toBe(401)
    expect((await post(`${base}/guarded`, rawBody)).status).toBe(401)
    expect((await post(`${base}/guarded`, rawBody, 'not-a-signature')).status).toBe(401)
  })

  it('refuses a signature outside the tolerance, and uses the tolerance of the route when it has one', async () => {
    const base = await start([PrawnwireModule.forRoot({ apiKey: 'pw_test_guard', webhookSecret: MODULE_SECRET, webhookToleranceSeconds: 60 })])
    expect((await post(`${base}/decorated`, rawBody, sign(MODULE_SECRET, now() - 30, rawBody))).status).toBe(201)
    expect((await post(`${base}/decorated`, rawBody, sign(MODULE_SECRET, now() - 120, rawBody))).status).toBe(401)
    expect((await post(`${base}/decorated`, rawBody, sign(MODULE_SECRET, now() + 120, rawBody))).status).toBe(401)
    expect((await post(`${base}/route-secret`, rawBody, sign(ROUTE_SECRET, now() - 30, rawBody))).status).toBe(401)
  })

  it('uses the secret given to @PrawnwireWebhook for that route only', async () => {
    const base = await start(withSecret())
    expect((await post(`${base}/route-secret`, rawBody, sign(ROUTE_SECRET, now(), rawBody))).status).toBe(201)
    expect((await post(`${base}/route-secret`, rawBody, sign(MODULE_SECRET, now(), rawBody))).status).toBe(401)
    expect((await post(`${base}/decorated`, rawBody, sign(MODULE_SECRET, now(), rawBody))).status).toBe(201)
    expect((await post(`${base}/decorated`, rawBody, sign(ROUTE_SECRET, now(), rawBody))).status).toBe(401)
  })
})

describe('PrawnwireWebhookGuard misconfiguration never lets a request through', () => {
  it('answers 500 when the application was made without rawBody', async () => {
    const base = await start([PrawnwireModule.forRoot({ apiKey: 'pw_test_guard', webhookSecret: MODULE_SECRET })], false)
    const response = await post(`${base}/guarded`, rawBody, sign(MODULE_SECRET, now(), rawBody))
    expect(response.status).toBe(500)
  })

  it('answers 500 when no secret is configured anywhere', async () => {
    const base = await start([PrawnwireModule.forRoot({ apiKey: 'pw_test_guard' })])
    const response = await post(`${base}/guarded`, rawBody, sign(MODULE_SECRET, now(), rawBody))
    expect(response.status).toBe(500)
  })

  it('works with only a route secret and no module', async () => {
    const base = await start([])
    expect((await post(`${base}/route-secret`, rawBody, sign(ROUTE_SECRET, now(), rawBody))).status).toBe(201)
    expect((await post(`${base}/guarded`, rawBody, sign(ROUTE_SECRET, now(), rawBody))).status).toBe(500)
  })
})
