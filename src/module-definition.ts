import { ConfigurableModuleBuilder } from '@nestjs/common'
import type { PrawnwireModuleOptions } from './interfaces'

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN, OPTIONS_TYPE, ASYNC_OPTIONS_TYPE } =
  new ConfigurableModuleBuilder<PrawnwireModuleOptions>()
    .setClassMethodName('forRoot')
    .setFactoryMethodName('createPrawnwireOptions')
    .setExtras({ isGlobal: false }, (definition, extras) => ({ ...definition, global: extras.isGlobal }))
    .build()
