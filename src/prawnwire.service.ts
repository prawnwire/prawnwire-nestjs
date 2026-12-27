import { Inject, Injectable } from '@nestjs/common'
import type { BatchResult, EmailMessage, Prawnwire, SendResult, TemplateMessage } from 'prawnwire'
import { PRAWNWIRE_CLIENT } from './constants'

/** The Prawnwire client as a Nest provider. */
@Injectable()
export class PrawnwireService {
  /** The `prawnwire` client, with every resource: `client.emails`, `client.contacts`, `client.agentMailboxes` and the rest. */
  readonly client: Prawnwire

  constructor(@Inject(PRAWNWIRE_CLIENT) client: Prawnwire) {
    this.client = client
  }

  /** Send one message. The same as `client.emails.send`. */
  send(message: EmailMessage): Promise<SendResult> {
    return this.client.emails.send(message)
  }

  /** Send up to 500 messages in one request. The same as `client.emails.sendBatch`. */
  sendBatch(messages: readonly EmailMessage[]): Promise<BatchResult[]> {
    return this.client.emails.sendBatch(messages)
  }

  /** Send one message with a template. The same as `client.emails.sendWithTemplate`. */
  sendWithTemplate(message: TemplateMessage): Promise<SendResult> {
    return this.client.emails.sendWithTemplate(message)
  }

  /** Send up to 500 template messages in one request. The same as `client.emails.sendBatchWithTemplates`. */
  sendBatchWithTemplates(messages: readonly TemplateMessage[]): Promise<BatchResult[]> {
    return this.client.emails.sendBatchWithTemplates(messages)
  }
}
