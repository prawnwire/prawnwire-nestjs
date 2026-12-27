# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-27

Requires `prawnwire` 0.4.0 or newer.

### Added

- `PrawnwireService.sendWithTemplate` and `sendBatchWithTemplates`.
- The client behind the service has the new resources of `prawnwire` 0.4.0: `templates`, `events`, `segments`, `forms`, `goals`, `folders`,
  `campaigns`, `flows`, `newsletters`, `themes`, `footers`, `components`, `assets` and `sendingAddresses`.

## [0.1.0] - 2026-12-11

### Added

- `PrawnwireModule.forRoot` and `forRootAsync` (`useFactory`, `useClass`, `useExisting`), with `isGlobal`.
- `PrawnwireModule.forFeature` and `forFeatureAsync` for named extra clients, and `@InjectPrawnwire(name?)`.
- `PrawnwireService`: the `prawnwire` client as `client`, with `send` and `sendBatch`.
- `PrawnwireWebhookGuard`, `@PrawnwireWebhook({ secret, toleranceSeconds })` and `@PrawnwireEvent()`: verify
  `Prawnwire-Signature` on the raw request body, and read the event.
- NestJS 10 and 11 as peer dependencies; ESM and CommonJS builds.
