import { Inject } from '@nestjs/common'
import { getPrawnwireToken } from './constants'

/**
 * Inject a `Prawnwire` client. Without a name it is the client of `forRoot` or `forRootAsync`; with one it is the client
 * that `forFeature` registered under that name.
 */
export const InjectPrawnwire = (name?: string): ParameterDecorator & PropertyDecorator => Inject(getPrawnwireToken(name))
