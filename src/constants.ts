/** The injection token of the default client. A named client (see `PrawnwireModule.forFeature`) has its own token. */
export const PRAWNWIRE_CLIENT = 'PRAWNWIRE_CLIENT'

/** The injection token of the client with this name, or of the default client when no name is given. */
export const getPrawnwireToken = (name?: string): string => (name === undefined ? PRAWNWIRE_CLIENT : `${PRAWNWIRE_CLIENT}:${name}`)

/** Metadata key under which `@PrawnwireWebhook()` stores its options. */
export const PRAWNWIRE_WEBHOOK_METADATA = 'prawnwire:webhook'
