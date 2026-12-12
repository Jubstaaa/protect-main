# Changelog

## [1.5.0](https://github.com/Jubstaaa/protect-main/compare/v1.4.0...v1.5.0) (2026-12-12)


### Features

* block tag creation for non-release actors and remove replaced rulesets ([#81](https://github.com/Jubstaaa/protect-main/issues/81)) ([5bcc3c5](https://github.com/Jubstaaa/protect-main/commit/5bcc3c56d665e720b5db89ea1dbe6b7b27945018))


### Bug Fixes

* request only the permissions the ruleset App grants ([#79](https://github.com/Jubstaaa/protect-main/issues/79)) ([49fea08](https://github.com/Jubstaaa/protect-main/commit/49fea08ac59e6c613b84f7f6406229daee8bf4de))

## [1.4.0](https://github.com/Jubstaaa/protect-main/compare/v1.3.2...v1.4.0) (2026-12-11)


### Features

* protect tags and keep base rules where a required check is missing ([#74](https://github.com/Jubstaaa/protect-main/issues/74)) ([6a3ac15](https://github.com/Jubstaaa/protect-main/commit/6a3ac15e65ca24948c55fc85efb614364c5b2029))
* run local development in Docker ([#64](https://github.com/Jubstaaa/protect-main/issues/64)) ([19a21fe](https://github.com/Jubstaaa/protect-main/commit/19a21fe93dca9719103f478a56584b8839be5bf6))

## [1.3.2](https://github.com/Jubstaaa/protect-main/compare/v1.3.1...v1.3.2) (2026-12-05)


### Bug Fixes

* **deps:** move cross-spawn past GHSA-w3gc-668g-rf8f ([#47](https://github.com/Jubstaaa/protect-main/issues/47)) ([faf23d0](https://github.com/Jubstaaa/protect-main/commit/faf23d0bfaa946f96bd12ebf0a109b74ba501c0f))
* **deps:** update cross-spawn to 7.1 for GHSA-ghv9-86vm-4v8m ([#39](https://github.com/Jubstaaa/protect-main/issues/39)) ([bc2c710](https://github.com/Jubstaaa/protect-main/commit/bc2c7102b75a330557c09972bfecb6f919d4187c))

## [1.3.1](https://github.com/Jubstaaa/protect-main/compare/v1.3.0...v1.3.1) (2026-11-29)


### Bug Fixes

* report already-applied changes on a mid-run failure ([#35](https://github.com/Jubstaaa/protect-main/issues/35)) ([9439d38](https://github.com/Jubstaaa/protect-main/commit/9439d382718ad6c286ebbfa3ab4ec766fc3fff0d))

## [1.3.0](https://github.com/Jubstaaa/protect-main/compare/v1.2.1...v1.3.0) (2026-11-29)


### Features

* enforce repository features, security features and Actions hardening ([#33](https://github.com/Jubstaaa/protect-main/issues/33)) ([8aab80b](https://github.com/Jubstaaa/protect-main/commit/8aab80b69002bff440605b5aa132cc2903f8b11b))

## [1.2.1](https://github.com/Jubstaaa/protect-main/compare/v1.2.0...v1.2.1) (2026-11-29)


### Bug Fixes

* verify checks without the commits endpoint ([#27](https://github.com/Jubstaaa/protect-main/issues/27)) ([da73cb8](https://github.com/Jubstaaa/protect-main/commit/da73cb84a936748b6d1bb5a3d178c599010c5280))

## [1.2.0](https://github.com/Jubstaaa/protect-main/compare/v1.1.1...v1.2.0) (2026-11-29)


### Features

* enforce repository settings and branch cleanup ([#19](https://github.com/Jubstaaa/protect-main/issues/19)) ([c0d26b3](https://github.com/Jubstaaa/protect-main/commit/c0d26b33d646eb3b5f7d925407ae0add5fe64339))
* make the required checks a static standard ([#25](https://github.com/Jubstaaa/protect-main/issues/25)) ([ae0b4ee](https://github.com/Jubstaaa/protect-main/commit/ae0b4eef44689336e79d8192aabcb74c183320c9))


### Bug Fixes

* share one option resolver between the action and the CLI ([#22](https://github.com/Jubstaaa/protect-main/issues/22)) ([4e59101](https://github.com/Jubstaaa/protect-main/commit/4e59101303f46134f52c9b804df5c096895b0bee))

## [1.1.1](https://github.com/Jubstaaa/protect-main/compare/v1.1.0...v1.1.1) (2026-11-28)


### Bug Fixes

* show the App token and the Actions permission in the README ([#9](https://github.com/Jubstaaa/protect-main/issues/9)) ([e6f9e58](https://github.com/Jubstaaa/protect-main/commit/e6f9e58913a3e7919e4b8a4a0bb7432816b9dfcb))

## [1.1.0](https://github.com/Jubstaaa/protect-main/compare/v1.0.0...v1.1.0) (2026-11-28)


### Features

* rewrite in TypeScript and never name a private repository ([#1](https://github.com/Jubstaaa/protect-main/issues/1)) ([1754210](https://github.com/Jubstaaa/protect-main/commit/17542107a0707d60b5b930f1f6611417b1638b67))


### Bug Fixes

* list the installation's repositories when running as an App ([#7](https://github.com/Jubstaaa/protect-main/issues/7)) ([18728f7](https://github.com/Jubstaaa/protect-main/commit/18728f7406648ae9eaa5baf00102d88538a74df1))
* read job names from the Actions API, and report a repository it cannot read ([#4](https://github.com/Jubstaaa/protect-main/issues/4)) ([d3fbb34](https://github.com/Jubstaaa/protect-main/commit/d3fbb34b3904c397b70394d16a97baa8150ddc1b))
