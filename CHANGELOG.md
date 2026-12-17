## [0.11.0-dev.5](https://github.com/SplendidChip758/llama-paddock/compare/v0.11.0-dev.4...v0.11.0-dev.5) (2026-12-17)

### Features

* **dashboard:** add gateway host groups, routing rules and key limits ([#227](https://github.com/SplendidChip758/llama-paddock/issues/227)) ([bf94d6d](https://github.com/SplendidChip758/llama-paddock/commit/bf94d6def7a7ab70d7101b31f14cf9dd262b8d6f)), closes [#25](https://github.com/SplendidChip758/llama-paddock/issues/25)

## [0.11.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.11.0-dev.3...v0.11.0-dev.4) (2026-12-17)

### Features

* **dashboard:** count gateway usage per key, and limit keys to models ([#226](https://github.com/SplendidChip758/llama-paddock/issues/226)) ([ea95fbb](https://github.com/SplendidChip758/llama-paddock/commit/ea95fbb2e8f682ab3df429f37918bb815bb82352)), closes [#26](https://github.com/SplendidChip758/llama-paddock/issues/26)

## [0.11.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.11.0-dev.2...v0.11.0-dev.3) (2026-12-15)

### Features

* **dashboard:** balance gateway requests over hosts, with failover ([#224](https://github.com/SplendidChip758/llama-paddock/issues/224)) ([b386cb4](https://github.com/SplendidChip758/llama-paddock/commit/b386cb4e3bc61f7ee6bdb0d98ceb818fb7deecff)), closes [#24](https://github.com/SplendidChip758/llama-paddock/issues/24)

## [0.11.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.11.0-dev.1...v0.11.0-dev.2) (2026-12-15)

### Features

* **dashboard:** add gateway model aliases and a Gateway page ([#223](https://github.com/SplendidChip758/llama-paddock/issues/223)) ([79bd362](https://github.com/SplendidChip758/llama-paddock/commit/79bd3622616cadadd4b4d8edcb1c600b35efbe63)), closes [#23](https://github.com/SplendidChip758/llama-paddock/issues/23)

### Bug Fixes

* **deps:** bump next from 16.4.6 to 16.5.1 in /dashboard in the dashboard-minor-patch group across 1 directory ([#221](https://github.com/SplendidChip758/llama-paddock/issues/221)) ([4bb4b2d](https://github.com/SplendidChip758/llama-paddock/commit/4bb4b2d2f327f8255529a65b88c31eadb3f4efa6))

## [0.11.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0...v0.11.0-dev.1) (2026-12-13)

### Features

* **dashboard:** add an OpenAI-compatible gateway at /v1 ([#222](https://github.com/SplendidChip758/llama-paddock/issues/222)) ([c77c798](https://github.com/SplendidChip758/llama-paddock/commit/c77c798d612cd8290a7c8111ed8a7599e2e4f668)), closes [#22](https://github.com/SplendidChip758/llama-paddock/issues/22) [#26](https://github.com/SplendidChip758/llama-paddock/issues/26)

## [0.10.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0...v0.10.0) (2026-12-06)

### Features

* add paddock-backup for full backups and restore ([#191](https://github.com/SplendidChip758/llama-paddock/issues/191)) ([a4eb6fc](https://github.com/SplendidChip758/llama-paddock/commit/a4eb6fc7122b88b277e3cd5c08737cbe916f6a91)), closes [#48](https://github.com/SplendidChip758/llama-paddock/issues/48) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87)
* **dashboard:** dismiss a security check without a note ([#189](https://github.com/SplendidChip758/llama-paddock/issues/189)) ([6e01b09](https://github.com/SplendidChip758/llama-paddock/commit/6e01b09e2b89f5871432ac3f297b364b4fe2cc13))
* **dashboard:** export and import the configuration ([#194](https://github.com/SplendidChip758/llama-paddock/issues/194)) ([ab22cb0](https://github.com/SplendidChip758/llama-paddock/commit/ab22cb08b770c3d0064c45458f6e5c7e40d99c00)), closes [#87](https://github.com/SplendidChip758/llama-paddock/issues/87) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87)
* **dashboard:** flag outdated agents and update them from the dashboard ([#190](https://github.com/SplendidChip758/llama-paddock/issues/190)) ([de466c3](https://github.com/SplendidChip758/llama-paddock/commit/de466c3efd6fbf446711904bd67fae8e22a7d36a)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15)
* **dashboard:** recognize Windows agent releases that ship the setup ([#199](https://github.com/SplendidChip758/llama-paddock/issues/199)) ([08a5a9d](https://github.com/SplendidChip758/llama-paddock/commit/08a5a9d171e99693b43d7b31523b4c127b0544c2)), closes [#18](https://github.com/SplendidChip758/llama-paddock/issues/18)
* **dashboard:** sort, collapse and limit the GPU process list ([#202](https://github.com/SplendidChip758/llama-paddock/issues/202)) ([20c96e6](https://github.com/SplendidChip758/llama-paddock/commit/20c96e6c166c4a49d747912e83bde514ccb7066c))
* **dashboard:** update Windows agents from the dashboard ([#203](https://github.com/SplendidChip758/llama-paddock/issues/203)) ([d87019f](https://github.com/SplendidChip758/llama-paddock/commit/d87019fd1af46230c5b6bc941a1d79dbf1dd09a1)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15)
* **install:** install agents from the llama-paddock-agent releases ([#188](https://github.com/SplendidChip758/llama-paddock/issues/188)) ([a78703e](https://github.com/SplendidChip758/llama-paddock/commit/a78703efcc7689ea8df97f2f66de618edd75ca49)), closes [#59](https://github.com/SplendidChip758/llama-paddock/issues/59) [SplendidChip758/llama-paddock-agent#4](https://github.com/SplendidChip758/llama-paddock-agent/issues/4)
* **install:** roll back a Linux agent update that doesn't start ([#208](https://github.com/SplendidChip758/llama-paddock/issues/208)) ([3259315](https://github.com/SplendidChip758/llama-paddock/commit/3259315e67d4d6717824067f16bc7207eabf472a)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)
* report and check the agent protocol version ([#187](https://github.com/SplendidChip758/llama-paddock/issues/187)) ([8678206](https://github.com/SplendidChip758/llama-paddock/commit/86782061c1a15b96d5bb59ce62f02e9c007d64dd)), closes [#59](https://github.com/SplendidChip758/llama-paddock/issues/59)
* roll back, switch channel and auto-update from the dashboard ([#195](https://github.com/SplendidChip758/llama-paddock/issues/195)) ([ae880f9](https://github.com/SplendidChip758/llama-paddock/commit/ae880f9eca632c00fa721e1c4d6756a9725b275d)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48) [#193](https://github.com/SplendidChip758/llama-paddock/issues/193) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48)
* update the dashboard from the UI ([#193](https://github.com/SplendidChip758/llama-paddock/issues/193)) ([e4ea339](https://github.com/SplendidChip758/llama-paddock/commit/e4ea339b80e3a2da8dff71a7f3693ab242475605)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48)

### Bug Fixes

* **dashboard:** keep polling when one host's poll fails or hangs ([#201](https://github.com/SplendidChip758/llama-paddock/issues/201)) ([1f4c495](https://github.com/SplendidChip758/llama-paddock/commit/1f4c49599556d500a1ba792142014eb1297b9760))
* **dashboard:** say "active" instead of "firing" for alerts ([#212](https://github.com/SplendidChip758/llama-paddock/issues/212)) ([ade1ab6](https://github.com/SplendidChip758/llama-paddock/commit/ade1ab6480fdc2a8211d0d98043b10bd07de67d7))
* **dashboard:** show when the database can't save, instead of only logging it ([#210](https://github.com/SplendidChip758/llama-paddock/issues/210)) ([0e58b2e](https://github.com/SplendidChip758/llama-paddock/commit/0e58b2e99d3ce5fc27290402e93b6e4fe3e2bd0e)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)
* **dashboard:** widen the model library drawer ([#211](https://github.com/SplendidChip758/llama-paddock/issues/211)) ([974e2cf](https://github.com/SplendidChip758/llama-paddock/commit/974e2cf84bd0b89603ccdba25e5ad5b47cddab35))
* **deps:** bump next from 16.4.3 to 16.4.5 in /dashboard in the dashboard-minor-patch group ([#196](https://github.com/SplendidChip758/llama-paddock/issues/196)) ([1878a3e](https://github.com/SplendidChip758/llama-paddock/commit/1878a3e4df5c6861d7a431682cfe4df1ed4797f1))
* **deps:** bump next from 16.4.5 to 16.4.6 in /dashboard in the dashboard-minor-patch group ([#206](https://github.com/SplendidChip758/llama-paddock/issues/206)) ([3e84f05](https://github.com/SplendidChip758/llama-paddock/commit/3e84f0594392b41d490cbfc98a0ca941ac87b68e))
* **install:** let a dashboard update wait for an automatic one ([#214](https://github.com/SplendidChip758/llama-paddock/issues/214)) ([e0b49ba](https://github.com/SplendidChip758/llama-paddock/commit/e0b49ba3107dcfb99ece187d4bf69cdbb50f6e14))
* **install:** refresh apt's package lists before installing Node.js ([#207](https://github.com/SplendidChip758/llama-paddock/issues/207)) ([061b971](https://github.com/SplendidChip758/llama-paddock/commit/061b971dcbe78751acbc21420ca369be26253258)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)
* **install:** stop root backups and rollbacks from following links ([#213](https://github.com/SplendidChip758/llama-paddock/issues/213)) ([d7b8733](https://github.com/SplendidChip758/llama-paddock/commit/d7b873343e01c5524939d4aec7725db263437126))
* **install:** take the agent from the repo at its release tag ([#192](https://github.com/SplendidChip758/llama-paddock/issues/192)) ([cd54748](https://github.com/SplendidChip758/llama-paddock/commit/cd547484df86d58c4fa235b753a7995ab7a3587d))

## [0.10.0-dev.19](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.18...v0.10.0-dev.19) (2026-11-27)

### Bug Fixes

* **install:** let a dashboard update wait for an automatic one ([#214](https://github.com/SplendidChip758/llama-paddock/issues/214)) ([e0b49ba](https://github.com/SplendidChip758/llama-paddock/commit/e0b49ba3107dcfb99ece187d4bf69cdbb50f6e14))

## [0.10.0-dev.18](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.17...v0.10.0-dev.18) (2026-11-27)

### Bug Fixes

* **install:** stop root backups and rollbacks from following links ([#213](https://github.com/SplendidChip758/llama-paddock/issues/213)) ([d7b8733](https://github.com/SplendidChip758/llama-paddock/commit/d7b873343e01c5524939d4aec7725db263437126))

## [0.10.0-dev.17](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.16...v0.10.0-dev.17) (2026-11-21)

### Bug Fixes

* **dashboard:** say "active" instead of "firing" for alerts ([#212](https://github.com/SplendidChip758/llama-paddock/issues/212)) ([ade1ab6](https://github.com/SplendidChip758/llama-paddock/commit/ade1ab6480fdc2a8211d0d98043b10bd07de67d7))

## [0.10.0-dev.16](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.15...v0.10.0-dev.16) (2026-11-21)

### Features

* **install:** roll back a Linux agent update that doesn't start ([#208](https://github.com/SplendidChip758/llama-paddock/issues/208)) ([3259315](https://github.com/SplendidChip758/llama-paddock/commit/3259315e67d4d6717824067f16bc7207eabf472a)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)

### Bug Fixes

* **dashboard:** show when the database can't save, instead of only logging it ([#210](https://github.com/SplendidChip758/llama-paddock/issues/210)) ([0e58b2e](https://github.com/SplendidChip758/llama-paddock/commit/0e58b2e99d3ce5fc27290402e93b6e4fe3e2bd0e)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)
* **dashboard:** widen the model library drawer ([#211](https://github.com/SplendidChip758/llama-paddock/issues/211)) ([974e2cf](https://github.com/SplendidChip758/llama-paddock/commit/974e2cf84bd0b89603ccdba25e5ad5b47cddab35))
* **install:** refresh apt's package lists before installing Node.js ([#207](https://github.com/SplendidChip758/llama-paddock/issues/207)) ([061b971](https://github.com/SplendidChip758/llama-paddock/commit/061b971dcbe78751acbc21420ca369be26253258)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34)

## [0.10.0-dev.15](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.14...v0.10.0-dev.15) (2026-11-20)

### Bug Fixes

* **deps:** bump next from 16.4.5 to 16.4.6 in /dashboard in the dashboard-minor-patch group ([#206](https://github.com/SplendidChip758/llama-paddock/issues/206)) ([3e84f05](https://github.com/SplendidChip758/llama-paddock/commit/3e84f0594392b41d490cbfc98a0ca941ac87b68e))

## [0.10.0-dev.14](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.13...v0.10.0-dev.14) (2026-11-16)

### Features

* **dashboard:** update Windows agents from the dashboard ([#203](https://github.com/SplendidChip758/llama-paddock/issues/203)) ([d87019f](https://github.com/SplendidChip758/llama-paddock/commit/d87019fd1af46230c5b6bc941a1d79dbf1dd09a1)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15)

## [0.10.0-dev.13](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.12...v0.10.0-dev.13) (2026-11-15)

### Features

* **dashboard:** sort, collapse and limit the GPU process list ([#202](https://github.com/SplendidChip758/llama-paddock/issues/202)) ([20c96e6](https://github.com/SplendidChip758/llama-paddock/commit/20c96e6c166c4a49d747912e83bde514ccb7066c))

## [0.10.0-dev.12](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.11...v0.10.0-dev.12) (2026-11-15)

### Bug Fixes

* **dashboard:** keep polling when one host's poll fails or hangs ([#201](https://github.com/SplendidChip758/llama-paddock/issues/201)) ([1f4c495](https://github.com/SplendidChip758/llama-paddock/commit/1f4c49599556d500a1ba792142014eb1297b9760))

## [0.10.0-dev.11](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.10...v0.10.0-dev.11) (2026-11-14)

### Features

* **dashboard:** recognize Windows agent releases that ship the setup ([#199](https://github.com/SplendidChip758/llama-paddock/issues/199)) ([08a5a9d](https://github.com/SplendidChip758/llama-paddock/commit/08a5a9d171e99693b43d7b31523b4c127b0544c2)), closes [#18](https://github.com/SplendidChip758/llama-paddock/issues/18)

## [0.10.0-dev.10](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.9...v0.10.0-dev.10) (2026-11-10)

### Bug Fixes

* **deps:** bump next from 16.4.3 to 16.4.5 in /dashboard in the dashboard-minor-patch group ([#196](https://github.com/SplendidChip758/llama-paddock/issues/196)) ([1878a3e](https://github.com/SplendidChip758/llama-paddock/commit/1878a3e4df5c6861d7a431682cfe4df1ed4797f1))

## [0.10.0-dev.9](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.8...v0.10.0-dev.9) (2026-11-10)

### Features

* roll back, switch channel and auto-update from the dashboard ([#195](https://github.com/SplendidChip758/llama-paddock/issues/195)) ([ae880f9](https://github.com/SplendidChip758/llama-paddock/commit/ae880f9eca632c00fa721e1c4d6756a9725b275d)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48) [#193](https://github.com/SplendidChip758/llama-paddock/issues/193) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48)

## [0.10.0-dev.8](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.7...v0.10.0-dev.8) (2026-11-10)

### Features

* update the dashboard from the UI ([#193](https://github.com/SplendidChip758/llama-paddock/issues/193)) ([e4ea339](https://github.com/SplendidChip758/llama-paddock/commit/e4ea339b80e3a2da8dff71a7f3693ab242475605)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15) [#48](https://github.com/SplendidChip758/llama-paddock/issues/48)

## [0.10.0-dev.7](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.6...v0.10.0-dev.7) (2026-11-09)

### Features

* **dashboard:** export and import the configuration ([#194](https://github.com/SplendidChip758/llama-paddock/issues/194)) ([ab22cb0](https://github.com/SplendidChip758/llama-paddock/commit/ab22cb08b770c3d0064c45458f6e5c7e40d99c00)), closes [#87](https://github.com/SplendidChip758/llama-paddock/issues/87) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87)

## [0.10.0-dev.6](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.5...v0.10.0-dev.6) (2026-11-09)

### Features

* add paddock-backup for full backups and restore ([#191](https://github.com/SplendidChip758/llama-paddock/issues/191)) ([a4eb6fc](https://github.com/SplendidChip758/llama-paddock/commit/a4eb6fc7122b88b277e3cd5c08737cbe916f6a91)), closes [#48](https://github.com/SplendidChip758/llama-paddock/issues/48) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87) [#87](https://github.com/SplendidChip758/llama-paddock/issues/87)

## [0.10.0-dev.5](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.4...v0.10.0-dev.5) (2026-11-09)

### Bug Fixes

* **install:** take the agent from the repo at its release tag ([#192](https://github.com/SplendidChip758/llama-paddock/issues/192)) ([cd54748](https://github.com/SplendidChip758/llama-paddock/commit/cd547484df86d58c4fa235b753a7995ab7a3587d))

## [0.10.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.3...v0.10.0-dev.4) (2026-11-09)

### Features

* **dashboard:** flag outdated agents and update them from the dashboard ([#190](https://github.com/SplendidChip758/llama-paddock/issues/190)) ([de466c3](https://github.com/SplendidChip758/llama-paddock/commit/de466c3efd6fbf446711904bd67fae8e22a7d36a)), closes [#15](https://github.com/SplendidChip758/llama-paddock/issues/15)

## [0.10.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.2...v0.10.0-dev.3) (2026-11-09)

### Features

* **dashboard:** dismiss a security check without a note ([#189](https://github.com/SplendidChip758/llama-paddock/issues/189)) ([6e01b09](https://github.com/SplendidChip758/llama-paddock/commit/6e01b09e2b89f5871432ac3f297b364b4fe2cc13))

## [0.10.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.10.0-dev.1...v0.10.0-dev.2) (2026-11-09)

### Features

* **install:** install agents from the llama-paddock-agent releases ([#188](https://github.com/SplendidChip758/llama-paddock/issues/188)) ([a78703e](https://github.com/SplendidChip758/llama-paddock/commit/a78703efcc7689ea8df97f2f66de618edd75ca49)), closes [#59](https://github.com/SplendidChip758/llama-paddock/issues/59) [SplendidChip758/llama-paddock-agent#4](https://github.com/SplendidChip758/llama-paddock-agent/issues/4)

## [0.10.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0...v0.10.0-dev.1) (2026-11-09)

### Features

* report and check the agent protocol version ([#187](https://github.com/SplendidChip758/llama-paddock/issues/187)) ([8678206](https://github.com/SplendidChip758/llama-paddock/commit/86782061c1a15b96d5bb59ce62f02e9c007d64dd)), closes [#59](https://github.com/SplendidChip758/llama-paddock/issues/59)

## [0.9.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0...v0.9.0) (2026-11-08)

### Features

* **dashboard:** add a test prompt page with tokens per second ([#127](https://github.com/SplendidChip758/llama-paddock/issues/127)) ([a2a5e73](https://github.com/SplendidChip758/llama-paddock/commit/a2a5e730c3285932fefd7221cae2dc85aa320f3f)), closes [#17](https://github.com/SplendidChip758/llama-paddock/issues/17)
* **dashboard:** add an audit log of who changed what ([#130](https://github.com/SplendidChip758/llama-paddock/issues/130)) ([f9a9bb7](https://github.com/SplendidChip758/llama-paddock/commit/f9a9bb74d02e06bf02d50afa81b4fe0578322fc4)), closes [#85](https://github.com/SplendidChip758/llama-paddock/issues/85)
* **dashboard:** add benchmarks with repeated runs and saved conditions ([#129](https://github.com/SplendidChip758/llama-paddock/issues/129)) ([f9d6298](https://github.com/SplendidChip758/llama-paddock/commit/f9d6298b5c79b529dd5226b5203a76a70921df9f)), closes [#17](https://github.com/SplendidChip758/llama-paddock/issues/17) [#17](https://github.com/SplendidChip758/llama-paddock/issues/17) [#32](https://github.com/SplendidChip758/llama-paddock/issues/32)
* **dashboard:** add scoped API tokens for scripts and integrations ([#128](https://github.com/SplendidChip758/llama-paddock/issues/128)) ([88ba0ce](https://github.com/SplendidChip758/llama-paddock/commit/88ba0ce4ac0b0d7d66992a2d50fd6667c78d0872)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#11](https://github.com/SplendidChip758/llama-paddock/issues/11) [#26](https://github.com/SplendidChip758/llama-paddock/issues/26) [#84](https://github.com/SplendidChip758/llama-paddock/issues/84)
* **dashboard:** add security checks for each host and the dashboard ([#131](https://github.com/SplendidChip758/llama-paddock/issues/131)) ([8ba8703](https://github.com/SplendidChip758/llama-paddock/commit/8ba87037e210327281317f285464c716b30b9797)), closes [#83](https://github.com/SplendidChip758/llama-paddock/issues/83)
* **dashboard:** add user accounts with admin and viewer roles ([#126](https://github.com/SplendidChip758/llama-paddock/issues/126)) ([c14f48f](https://github.com/SplendidChip758/llama-paddock/commit/c14f48f4f58325473d8f9f6b1c2b00ac2baa0c5b)), closes [#10](https://github.com/SplendidChip758/llama-paddock/issues/10)
* **dashboard:** adopt the brand palette and logo, keep the old look as Classic ([#139](https://github.com/SplendidChip758/llama-paddock/issues/139)) ([52c3efb](https://github.com/SplendidChip758/llama-paddock/commit/52c3efb55643e36976af6cd28772673c43e944d0)), closes [#37](https://github.com/SplendidChip758/llama-paddock/issues/37)
* **dashboard:** browse and search the Ollama library from the Models tab ([#133](https://github.com/SplendidChip758/llama-paddock/issues/133)) ([3157210](https://github.com/SplendidChip758/llama-paddock/commit/3157210e2c24f49b29f08b2df64b947a145c1b12)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30)
* **dashboard:** create a new model from scratch ([#134](https://github.com/SplendidChip758/llama-paddock/issues/134)) ([a5ac495](https://github.com/SplendidChip758/llama-paddock/commit/a5ac495c77e9b8749481b4a17e513622f661b7dd)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30) [#29](https://github.com/SplendidChip758/llama-paddock/issues/29)
* **dashboard:** estimate whether a model fits a host at a context ([#132](https://github.com/SplendidChip758/llama-paddock/issues/132)) ([7219bb4](https://github.com/SplendidChip758/llama-paddock/commit/7219bb468ed5341c3504f2e684accfd146f06dea)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31)
* **dashboard:** filter the model library by what fits on a host ([#135](https://github.com/SplendidChip758/llama-paddock/issues/135)) ([d53b719](https://github.com/SplendidChip758/llama-paddock/commit/d53b71914a96066b5d8165e3f6016b36c4e0091f)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30) [#29](https://github.com/SplendidChip758/llama-paddock/issues/29) [#33](https://github.com/SplendidChip758/llama-paddock/issues/33)
* **dashboard:** further UI refinements ([#143](https://github.com/SplendidChip758/llama-paddock/issues/143)) ([e0f9eda](https://github.com/SplendidChip758/llama-paddock/commit/e0f9edaf76134a7e747d967ee315ead6a06489d2))
* **dashboard:** more UI refinements ([#141](https://github.com/SplendidChip758/llama-paddock/issues/141)) ([d6b46a6](https://github.com/SplendidChip758/llama-paddock/commit/d6b46a6f36bfe99afbb90a49e72905201f16189e))
* **dashboard:** UI refinements ([#138](https://github.com/SplendidChip758/llama-paddock/issues/138)) ([f90d409](https://github.com/SplendidChip758/llama-paddock/commit/f90d409b3cc36f43960227d4b78f3fd8a6d32633))
* **install:** let both updaters switch between stable, dev and a tag ([#140](https://github.com/SplendidChip758/llama-paddock/issues/140)) ([e8abe1d](https://github.com/SplendidChip758/llama-paddock/commit/e8abe1d3a993b565dc25740e92d6faa03bd19f80))

### Bug Fixes

* **dashboard:** load more library results and tidy benchmark actions ([#144](https://github.com/SplendidChip758/llama-paddock/issues/144)) ([ec7b5a2](https://github.com/SplendidChip758/llama-paddock/commit/ec7b5a2820b0697b5e0e623cc121239eb415ae4d))
* **dashboard:** read model headers from the registries' storage again ([#137](https://github.com/SplendidChip758/llama-paddock/issues/137)) ([ac6d71c](https://github.com/SplendidChip758/llama-paddock/commit/ac6d71c8dbb083f3319ae7f990e74b0cddc8f14c))
* **install:** skip the update when already on the latest version ([#146](https://github.com/SplendidChip758/llama-paddock/issues/146)) ([08bdb49](https://github.com/SplendidChip758/llama-paddock/commit/08bdb491123663402c2b26661d0ea03346677e90))

## [0.9.0-dev.16](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.15...v0.9.0-dev.16) (2026-11-08)

### Bug Fixes

* **dashboard:** load more library results and tidy benchmark actions ([#144](https://github.com/SplendidChip758/llama-paddock/issues/144)) ([ec7b5a2](https://github.com/SplendidChip758/llama-paddock/commit/ec7b5a2820b0697b5e0e623cc121239eb415ae4d))

## [0.9.0-dev.15](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.14...v0.9.0-dev.15) (2026-11-08)

### Features

* **dashboard:** further UI refinements ([#143](https://github.com/SplendidChip758/llama-paddock/issues/143)) ([e0f9eda](https://github.com/SplendidChip758/llama-paddock/commit/e0f9edaf76134a7e747d967ee315ead6a06489d2))

## [0.9.0-dev.14](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.13...v0.9.0-dev.14) (2026-11-07)

### Features

* **dashboard:** more UI refinements ([#141](https://github.com/SplendidChip758/llama-paddock/issues/141)) ([d6b46a6](https://github.com/SplendidChip758/llama-paddock/commit/d6b46a6f36bfe99afbb90a49e72905201f16189e))
* **install:** let both updaters switch between stable, dev and a tag ([#140](https://github.com/SplendidChip758/llama-paddock/issues/140)) ([e8abe1d](https://github.com/SplendidChip758/llama-paddock/commit/e8abe1d3a993b565dc25740e92d6faa03bd19f80))

## [0.9.0-dev.13](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.12...v0.9.0-dev.13) (2026-11-07)

### Features

* **dashboard:** adopt the brand palette and logo, keep the old look as Classic ([#139](https://github.com/SplendidChip758/llama-paddock/issues/139)) ([52c3efb](https://github.com/SplendidChip758/llama-paddock/commit/52c3efb55643e36976af6cd28772673c43e944d0)), closes [#37](https://github.com/SplendidChip758/llama-paddock/issues/37)

## [0.9.0-dev.12](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.11...v0.9.0-dev.12) (2026-11-07)

### Features

* **dashboard:** UI refinements ([#138](https://github.com/SplendidChip758/llama-paddock/issues/138)) ([f90d409](https://github.com/SplendidChip758/llama-paddock/commit/f90d409b3cc36f43960227d4b78f3fd8a6d32633))

## [0.9.0-dev.11](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.10...v0.9.0-dev.11) (2026-11-06)

### Bug Fixes

* **dashboard:** read model headers from the registries' storage again ([#137](https://github.com/SplendidChip758/llama-paddock/issues/137)) ([ac6d71c](https://github.com/SplendidChip758/llama-paddock/commit/ac6d71c8dbb083f3319ae7f990e74b0cddc8f14c))

## [0.9.0-dev.10](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.9...v0.9.0-dev.10) (2026-11-06)

### Features

* **dashboard:** filter the model library by what fits on a host ([#135](https://github.com/SplendidChip758/llama-paddock/issues/135)) ([d53b719](https://github.com/SplendidChip758/llama-paddock/commit/d53b71914a96066b5d8165e3f6016b36c4e0091f)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30) [#29](https://github.com/SplendidChip758/llama-paddock/issues/29) [#33](https://github.com/SplendidChip758/llama-paddock/issues/33)

## [0.9.0-dev.9](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.8...v0.9.0-dev.9) (2026-11-06)

### Features

* **dashboard:** create a new model from scratch ([#134](https://github.com/SplendidChip758/llama-paddock/issues/134)) ([a5ac495](https://github.com/SplendidChip758/llama-paddock/commit/a5ac495c77e9b8749481b4a17e513622f661b7dd)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30) [#29](https://github.com/SplendidChip758/llama-paddock/issues/29)

## [0.9.0-dev.8](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.7...v0.9.0-dev.8) (2026-11-06)

### Features

* **dashboard:** browse and search the Ollama library from the Models tab ([#133](https://github.com/SplendidChip758/llama-paddock/issues/133)) ([3157210](https://github.com/SplendidChip758/llama-paddock/commit/3157210e2c24f49b29f08b2df64b947a145c1b12)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#30](https://github.com/SplendidChip758/llama-paddock/issues/30)

## [0.9.0-dev.7](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.6...v0.9.0-dev.7) (2026-11-06)

### Features

* **dashboard:** estimate whether a model fits a host at a context ([#132](https://github.com/SplendidChip758/llama-paddock/issues/132)) ([7219bb4](https://github.com/SplendidChip758/llama-paddock/commit/7219bb468ed5341c3504f2e684accfd146f06dea)), closes [#31](https://github.com/SplendidChip758/llama-paddock/issues/31) [#31](https://github.com/SplendidChip758/llama-paddock/issues/31)

## [0.9.0-dev.6](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.5...v0.9.0-dev.6) (2026-11-06)

### Features

* **dashboard:** add security checks for each host and the dashboard ([#131](https://github.com/SplendidChip758/llama-paddock/issues/131)) ([8ba8703](https://github.com/SplendidChip758/llama-paddock/commit/8ba87037e210327281317f285464c716b30b9797)), closes [#83](https://github.com/SplendidChip758/llama-paddock/issues/83)

## [0.9.0-dev.5](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.4...v0.9.0-dev.5) (2026-11-05)

### Features

* **dashboard:** add an audit log of who changed what ([#130](https://github.com/SplendidChip758/llama-paddock/issues/130)) ([f9a9bb7](https://github.com/SplendidChip758/llama-paddock/commit/f9a9bb74d02e06bf02d50afa81b4fe0578322fc4)), closes [#85](https://github.com/SplendidChip758/llama-paddock/issues/85)

## [0.9.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.3...v0.9.0-dev.4) (2026-11-05)

### Features

* **dashboard:** add benchmarks with repeated runs and saved conditions ([#129](https://github.com/SplendidChip758/llama-paddock/issues/129)) ([f9d6298](https://github.com/SplendidChip758/llama-paddock/commit/f9d6298b5c79b529dd5226b5203a76a70921df9f)), closes [#17](https://github.com/SplendidChip758/llama-paddock/issues/17) [#17](https://github.com/SplendidChip758/llama-paddock/issues/17) [#32](https://github.com/SplendidChip758/llama-paddock/issues/32)

## [0.9.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.2...v0.9.0-dev.3) (2026-11-05)

### Features

* **dashboard:** add scoped API tokens for scripts and integrations ([#128](https://github.com/SplendidChip758/llama-paddock/issues/128)) ([88ba0ce](https://github.com/SplendidChip758/llama-paddock/commit/88ba0ce4ac0b0d7d66992a2d50fd6667c78d0872)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#11](https://github.com/SplendidChip758/llama-paddock/issues/11) [#26](https://github.com/SplendidChip758/llama-paddock/issues/26) [#84](https://github.com/SplendidChip758/llama-paddock/issues/84)

## [0.9.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.9.0-dev.1...v0.9.0-dev.2) (2026-11-05)

### Features

* **dashboard:** add a test prompt page with tokens per second ([#127](https://github.com/SplendidChip758/llama-paddock/issues/127)) ([a2a5e73](https://github.com/SplendidChip758/llama-paddock/commit/a2a5e730c3285932fefd7221cae2dc85aa320f3f)), closes [#17](https://github.com/SplendidChip758/llama-paddock/issues/17)

## [0.9.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0...v0.9.0-dev.1) (2026-11-05)

### Features

* **dashboard:** add user accounts with admin and viewer roles ([#126](https://github.com/SplendidChip758/llama-paddock/issues/126)) ([c14f48f](https://github.com/SplendidChip758/llama-paddock/commit/c14f48f4f58325473d8f9f6b1c2b00ac2baa0c5b)), closes [#10](https://github.com/SplendidChip758/llama-paddock/issues/10)

## [0.8.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0...v0.8.0) (2026-11-05)

### Features

* add a request log for each host ([#111](https://github.com/SplendidChip758/llama-paddock/issues/111)) ([4794d5e](https://github.com/SplendidChip758/llama-paddock/commit/4794d5e0994528b057f57db4420e09c2c56373dc)), closes [#73](https://github.com/SplendidChip758/llama-paddock/issues/73)
* **dashboard:** add a Diagnostics tab for GPU, context and reload checks ([#116](https://github.com/SplendidChip758/llama-paddock/issues/116)) ([125e99b](https://github.com/SplendidChip758/llama-paddock/commit/125e99bd66ebcb6fbbefe9db917c60e718a790a3))
* **dashboard:** add alert history, silences and host uptime ([#108](https://github.com/SplendidChip758/llama-paddock/issues/108)) ([52a3aa3](https://github.com/SplendidChip758/llama-paddock/commit/52a3aa35a2678fb1ad1542fd3619ca96fe54a983)), closes [#8](https://github.com/SplendidChip758/llama-paddock/issues/8) [#9](https://github.com/SplendidChip758/llama-paddock/issues/9)
* **dashboard:** add alert rules engine ([#106](https://github.com/SplendidChip758/llama-paddock/issues/106)) ([3197a41](https://github.com/SplendidChip758/llama-paddock/commit/3197a41d2200486e823879bf072a65a73514f602)), closes [#28](https://github.com/SplendidChip758/llama-paddock/issues/28) [#8](https://github.com/SplendidChip758/llama-paddock/issues/8) [#9](https://github.com/SplendidChip758/llama-paddock/issues/9) [#7](https://github.com/SplendidChip758/llama-paddock/issues/7)
* **dashboard:** move host alerts into a header pill and page the request log ([#115](https://github.com/SplendidChip758/llama-paddock/issues/115)) ([e83686e](https://github.com/SplendidChip758/llama-paddock/commit/e83686e1bdaa8b60cdb427e6e14c4309d519f18f)), closes [#9](https://github.com/SplendidChip758/llama-paddock/issues/9) [#73](https://github.com/SplendidChip758/llama-paddock/issues/73)
* **dashboard:** send alerts to webhook, Discord, Slack and email ([#107](https://github.com/SplendidChip758/llama-paddock/issues/107)) ([d8ac501](https://github.com/SplendidChip758/llama-paddock/commit/d8ac5014645aaa74394596c133ccbfab8c7172f5)), closes [#8](https://github.com/SplendidChip758/llama-paddock/issues/8)
* **dashboard:** show GPU/CPU split on fleet overview and models tab ([#105](https://github.com/SplendidChip758/llama-paddock/issues/105)) ([ca71d99](https://github.com/SplendidChip758/llama-paddock/commit/ca71d994cae8696c8f50140e2efe8a044ca7b4a4)), closes [#28](https://github.com/SplendidChip758/llama-paddock/issues/28)
* detect when Ollama loses the GPU ([#109](https://github.com/SplendidChip758/llama-paddock/issues/109)) ([4dc2795](https://github.com/SplendidChip758/llama-paddock/commit/4dc279534f5947d4fd58d099fb798dffe4532bc4)), closes [#71](https://github.com/SplendidChip758/llama-paddock/issues/71)
* warn about cut-off context and constant model reloads ([#110](https://github.com/SplendidChip758/llama-paddock/issues/110)) ([604ffc1](https://github.com/SplendidChip758/llama-paddock/commit/604ffc101eb225eb7aa0fbab8d4e07d355df17fe)), closes [#71](https://github.com/SplendidChip758/llama-paddock/issues/71) [#72](https://github.com/SplendidChip758/llama-paddock/issues/72)

### Bug Fixes

* **agent:** keep requests logged in the second a read ended ([#114](https://github.com/SplendidChip758/llama-paddock/issues/114)) ([3fd3066](https://github.com/SplendidChip758/llama-paddock/commit/3fd306669596389b125ef7f749fdbeac92fd397f))
* **dashboard:** remove the scrollbar beside the host tabs ([#121](https://github.com/SplendidChip758/llama-paddock/issues/121)) ([eed2e3c](https://github.com/SplendidChip758/llama-paddock/commit/eed2e3c89f2c0f771cf0e273779e7b9d441bb263))
* **install:** install the newest prerelease on the dev channel ([#120](https://github.com/SplendidChip758/llama-paddock/issues/120)) ([e001b88](https://github.com/SplendidChip758/llama-paddock/commit/e001b88d2a1a35f060a9b671c730eaafbe308558))

## [0.8.0-dev.11](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.10...v0.8.0-dev.11) (2026-11-05)

### Bug Fixes

* **dashboard:** remove the scrollbar beside the host tabs ([#121](https://github.com/SplendidChip758/llama-paddock/issues/121)) ([eed2e3c](https://github.com/SplendidChip758/llama-paddock/commit/eed2e3c89f2c0f771cf0e273779e7b9d441bb263))
* **install:** install the newest prerelease on the dev channel ([#120](https://github.com/SplendidChip758/llama-paddock/issues/120)) ([e001b88](https://github.com/SplendidChip758/llama-paddock/commit/e001b88d2a1a35f060a9b671c730eaafbe308558))

## [0.8.0-dev.10](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.9...v0.8.0-dev.10) (2026-11-04)

### Features

* **dashboard:** add a Diagnostics tab for GPU, context and reload checks ([#116](https://github.com/SplendidChip758/llama-paddock/issues/116)) ([125e99b](https://github.com/SplendidChip758/llama-paddock/commit/125e99bd66ebcb6fbbefe9db917c60e718a790a3))

## [0.8.0-dev.9](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.8...v0.8.0-dev.9) (2026-11-04)

### Features

* **dashboard:** move host alerts into a header pill and page the request log ([#115](https://github.com/SplendidChip758/llama-paddock/issues/115)) ([e83686e](https://github.com/SplendidChip758/llama-paddock/commit/e83686e1bdaa8b60cdb427e6e14c4309d519f18f)), closes [#9](https://github.com/SplendidChip758/llama-paddock/issues/9) [#73](https://github.com/SplendidChip758/llama-paddock/issues/73)

## [0.8.0-dev.8](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.7...v0.8.0-dev.8) (2026-11-04)

### Bug Fixes

* **agent:** keep requests logged in the second a read ended ([#114](https://github.com/SplendidChip758/llama-paddock/issues/114)) ([3fd3066](https://github.com/SplendidChip758/llama-paddock/commit/3fd306669596389b125ef7f749fdbeac92fd397f))

## [0.8.0-dev.7](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.6...v0.8.0-dev.7) (2026-11-03)

### Features

* add a request log for each host ([#111](https://github.com/SplendidChip758/llama-paddock/issues/111)) ([4794d5e](https://github.com/SplendidChip758/llama-paddock/commit/4794d5e0994528b057f57db4420e09c2c56373dc)), closes [#73](https://github.com/SplendidChip758/llama-paddock/issues/73)

## [0.8.0-dev.6](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.5...v0.8.0-dev.6) (2026-11-03)

### Features

* warn about cut-off context and constant model reloads ([#110](https://github.com/SplendidChip758/llama-paddock/issues/110)) ([604ffc1](https://github.com/SplendidChip758/llama-paddock/commit/604ffc101eb225eb7aa0fbab8d4e07d355df17fe)), closes [#71](https://github.com/SplendidChip758/llama-paddock/issues/71) [#72](https://github.com/SplendidChip758/llama-paddock/issues/72)

## [0.8.0-dev.5](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.4...v0.8.0-dev.5) (2026-11-03)

### Features

* detect when Ollama loses the GPU ([#109](https://github.com/SplendidChip758/llama-paddock/issues/109)) ([4dc2795](https://github.com/SplendidChip758/llama-paddock/commit/4dc279534f5947d4fd58d099fb798dffe4532bc4)), closes [#71](https://github.com/SplendidChip758/llama-paddock/issues/71)

## [0.8.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.3...v0.8.0-dev.4) (2026-11-02)

### Features

* **dashboard:** send alerts to webhook, Discord, Slack and email ([#107](https://github.com/SplendidChip758/llama-paddock/issues/107)) ([d8ac501](https://github.com/SplendidChip758/llama-paddock/commit/d8ac5014645aaa74394596c133ccbfab8c7172f5)), closes [#8](https://github.com/SplendidChip758/llama-paddock/issues/8)

## [0.8.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.2...v0.8.0-dev.3) (2026-11-02)

### Features

* **dashboard:** add alert history, silences and host uptime ([#108](https://github.com/SplendidChip758/llama-paddock/issues/108)) ([52a3aa3](https://github.com/SplendidChip758/llama-paddock/commit/52a3aa35a2678fb1ad1542fd3619ca96fe54a983)), closes [#8](https://github.com/SplendidChip758/llama-paddock/issues/8) [#9](https://github.com/SplendidChip758/llama-paddock/issues/9)

## [0.8.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.8.0-dev.1...v0.8.0-dev.2) (2026-11-02)

### Features

* **dashboard:** add alert rules engine ([#106](https://github.com/SplendidChip758/llama-paddock/issues/106)) ([3197a41](https://github.com/SplendidChip758/llama-paddock/commit/3197a41d2200486e823879bf072a65a73514f602)), closes [#28](https://github.com/SplendidChip758/llama-paddock/issues/28) [#8](https://github.com/SplendidChip758/llama-paddock/issues/8) [#9](https://github.com/SplendidChip758/llama-paddock/issues/9) [#7](https://github.com/SplendidChip758/llama-paddock/issues/7)

## [0.8.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0...v0.8.0-dev.1) (2026-11-02)

### Features

* **dashboard:** show GPU/CPU split on fleet overview and models tab ([#105](https://github.com/SplendidChip758/llama-paddock/issues/105)) ([ca71d99](https://github.com/SplendidChip758/llama-paddock/commit/ca71d994cae8696c8f50140e2efe8a044ca7b4a4)), closes [#28](https://github.com/SplendidChip758/llama-paddock/issues/28)

## [0.7.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.6.0...v0.7.0) (2026-11-01)

### Features

* **agent-windows:** attach the windows agent as a zip to releases ([#102](https://github.com/SplendidChip758/llama-paddock/issues/102)) ([c19efa7](https://github.com/SplendidChip758/llama-paddock/commit/c19efa7dd94e591aec0a6bc3c71340eb80ac00c4))
* **dashboard:** add a Prometheus /metrics endpoint ([#94](https://github.com/SplendidChip758/llama-paddock/issues/94)) ([2cfe8a6](https://github.com/SplendidChip758/llama-paddock/commit/2cfe8a6d05f7c29cb6ca3e8cf6331009562daf17)), closes [#6](https://github.com/SplendidChip758/llama-paddock/issues/6)
* **dashboard:** record host availability and model load events ([#100](https://github.com/SplendidChip758/llama-paddock/issues/100)) ([e56e3ff](https://github.com/SplendidChip758/llama-paddock/commit/e56e3ff6f3703997d810ca28d66831e787aad8a0)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#95](https://github.com/SplendidChip758/llama-paddock/issues/95)
* **dashboard:** support Ollama instances that need an API key ([#93](https://github.com/SplendidChip758/llama-paddock/issues/93)) ([72daf5a](https://github.com/SplendidChip758/llama-paddock/commit/72daf5adc0caa6cb62df2cf416cdb2fc9aa4dc95)), closes [#5](https://github.com/SplendidChip758/llama-paddock/issues/5)
* encrypt dashboard-to-agent traffic with TLS ([#101](https://github.com/SplendidChip758/llama-paddock/issues/101)) ([d4fc103](https://github.com/SplendidChip758/llama-paddock/commit/d4fc103ef9f2ab2c2bfbfffd6aff97bb25cc5f59)), closes [#68](https://github.com/SplendidChip758/llama-paddock/issues/68)

### Bug Fixes

* **dashboard:** call the Ollama key a proxy key and document proxy setups ([#97](https://github.com/SplendidChip758/llama-paddock/issues/97)) ([1f6cfbb](https://github.com/SplendidChip758/llama-paddock/commit/1f6cfbbe676c4d98d67da8dc664bc9f8bf39c8f0)), closes [#5](https://github.com/SplendidChip758/llama-paddock/issues/5)
* **dashboard:** repair help links and clarify administration docs ([#99](https://github.com/SplendidChip758/llama-paddock/issues/99)) ([13912e8](https://github.com/SplendidChip758/llama-paddock/commit/13912e8d2333a99a2f437e27a9ce11f4da580ef6))

## [0.7.0-dev.7](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.6...v0.7.0-dev.7) (2026-11-01)

### Features

* **agent-windows:** attach the windows agent as a zip to releases ([#102](https://github.com/SplendidChip758/llama-paddock/issues/102)) ([c19efa7](https://github.com/SplendidChip758/llama-paddock/commit/c19efa7dd94e591aec0a6bc3c71340eb80ac00c4))

## [0.7.0-dev.6](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.5...v0.7.0-dev.6) (2026-10-31)

### Features

* encrypt dashboard-to-agent traffic with TLS ([#101](https://github.com/SplendidChip758/llama-paddock/issues/101)) ([d4fc103](https://github.com/SplendidChip758/llama-paddock/commit/d4fc103ef9f2ab2c2bfbfffd6aff97bb25cc5f59)), closes [#68](https://github.com/SplendidChip758/llama-paddock/issues/68)

## [0.7.0-dev.5](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.4...v0.7.0-dev.5) (2026-10-30)

### Features

* **dashboard:** record host availability and model load events ([#100](https://github.com/SplendidChip758/llama-paddock/issues/100)) ([e56e3ff](https://github.com/SplendidChip758/llama-paddock/commit/e56e3ff6f3703997d810ca28d66831e787aad8a0)), closes [#34](https://github.com/SplendidChip758/llama-paddock/issues/34) [#95](https://github.com/SplendidChip758/llama-paddock/issues/95)

## [0.7.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.3...v0.7.0-dev.4) (2026-10-30)

### Bug Fixes

* **dashboard:** repair help links and clarify administration docs ([#99](https://github.com/SplendidChip758/llama-paddock/issues/99)) ([13912e8](https://github.com/SplendidChip758/llama-paddock/commit/13912e8d2333a99a2f437e27a9ce11f4da580ef6))

## [0.7.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.2...v0.7.0-dev.3) (2026-10-30)

### Bug Fixes

* **dashboard:** call the Ollama key a proxy key and document proxy setups ([#97](https://github.com/SplendidChip758/llama-paddock/issues/97)) ([1f6cfbb](https://github.com/SplendidChip758/llama-paddock/commit/1f6cfbbe676c4d98d67da8dc664bc9f8bf39c8f0)), closes [#5](https://github.com/SplendidChip758/llama-paddock/issues/5)

## [0.7.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.7.0-dev.1...v0.7.0-dev.2) (2026-10-30)

### Features

* **dashboard:** add a Prometheus /metrics endpoint ([#94](https://github.com/SplendidChip758/llama-paddock/issues/94)) ([2cfe8a6](https://github.com/SplendidChip758/llama-paddock/commit/2cfe8a6d05f7c29cb6ca3e8cf6331009562daf17)), closes [#6](https://github.com/SplendidChip758/llama-paddock/issues/6)

## [0.7.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.6.0...v0.7.0-dev.1) (2026-10-30)

### Features

* **dashboard:** support Ollama instances that need an API key ([#93](https://github.com/SplendidChip758/llama-paddock/issues/93)) ([72daf5a](https://github.com/SplendidChip758/llama-paddock/commit/72daf5adc0caa6cb62df2cf416cdb2fc9aa4dc95)), closes [#5](https://github.com/SplendidChip758/llama-paddock/issues/5)

## [0.6.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.5.0...v0.6.0) (2026-10-30)

### Features

* **dashboard:** add long-range history charts to the Monitor tab ([#63](https://github.com/SplendidChip758/llama-paddock/issues/63)) ([37a20b7](https://github.com/SplendidChip758/llama-paddock/commit/37a20b777a8cea81566624dad3145483c7da0e83)), closes [#4](https://github.com/SplendidChip758/llama-paddock/issues/4) [#4](https://github.com/SplendidChip758/llama-paddock/issues/4)
* **dashboard:** show the dashboard and agent versions ([#70](https://github.com/SplendidChip758/llama-paddock/issues/70)) ([fcb7ed7](https://github.com/SplendidChip758/llama-paddock/commit/fcb7ed76448ce0e0faa2e3fe3bad81984a19779e)), closes [#4](https://github.com/SplendidChip758/llama-paddock/issues/4) [#47](https://github.com/SplendidChip758/llama-paddock/issues/47)

### Bug Fixes

* **dashboard:** refuse cross-origin API requests and send security headers ([#81](https://github.com/SplendidChip758/llama-paddock/issues/81)) ([d4607c4](https://github.com/SplendidChip758/llama-paddock/commit/d4607c4e340e541991be8c95d42ada8bcb9d7364))
* harden the login lockout and restrict the agent environment editor ([#80](https://github.com/SplendidChip758/llama-paddock/issues/80)) ([177ac81](https://github.com/SplendidChip758/llama-paddock/commit/177ac81cbf596246d11fcb5846bbb70bc74b18ce))
* **install:** quiet the distro's login text only in a new CT ([#61](https://github.com/SplendidChip758/llama-paddock/issues/61)) ([14fef21](https://github.com/SplendidChip758/llama-paddock/commit/14fef2196f2d243e5e786872c56c53eda09c113a))
* **install:** refresh the login banner on updates ([#58](https://github.com/SplendidChip758/llama-paddock/issues/58)) ([e944987](https://github.com/SplendidChip758/llama-paddock/commit/e944987e1b8f3484cbd16cfba63c269026b05f63))

## [0.6.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.6.0-dev.3...v0.6.0-dev.4) (2026-10-29)

### Bug Fixes

* **dashboard:** refuse cross-origin API requests and send security headers ([#81](https://github.com/SplendidChip758/llama-paddock/issues/81)) ([d4607c4](https://github.com/SplendidChip758/llama-paddock/commit/d4607c4e340e541991be8c95d42ada8bcb9d7364))

## [0.6.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.6.0-dev.2...v0.6.0-dev.3) (2026-10-29)

### Bug Fixes

* harden the login lockout and restrict the agent environment editor ([#80](https://github.com/SplendidChip758/llama-paddock/issues/80)) ([177ac81](https://github.com/SplendidChip758/llama-paddock/commit/177ac81cbf596246d11fcb5846bbb70bc74b18ce))

## [0.6.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.6.0-dev.1...v0.6.0-dev.2) (2026-10-29)

### Features

* **dashboard:** show the dashboard and agent versions ([#70](https://github.com/SplendidChip758/llama-paddock/issues/70)) ([fcb7ed7](https://github.com/SplendidChip758/llama-paddock/commit/fcb7ed76448ce0e0faa2e3fe3bad81984a19779e)), closes [#4](https://github.com/SplendidChip758/llama-paddock/issues/4) [#47](https://github.com/SplendidChip758/llama-paddock/issues/47)

## [0.6.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.5.0...v0.6.0-dev.1) (2026-10-29)

### Features

* **dashboard:** add long-range history charts to the Monitor tab ([#63](https://github.com/SplendidChip758/llama-paddock/issues/63)) ([37a20b7](https://github.com/SplendidChip758/llama-paddock/commit/37a20b777a8cea81566624dad3145483c7da0e83)), closes [#4](https://github.com/SplendidChip758/llama-paddock/issues/4) [#4](https://github.com/SplendidChip758/llama-paddock/issues/4)

### Bug Fixes

* **install:** quiet the distro's login text only in a new CT ([#61](https://github.com/SplendidChip758/llama-paddock/issues/61)) ([14fef21](https://github.com/SplendidChip758/llama-paddock/commit/14fef2196f2d243e5e786872c56c53eda09c113a))
* **install:** refresh the login banner on updates ([#58](https://github.com/SplendidChip758/llama-paddock/issues/58)) ([e944987](https://github.com/SplendidChip758/llama-paddock/commit/e944987e1b8f3484cbd16cfba63c269026b05f63))

## [0.5.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.4.0...v0.5.0) (2026-10-29)

### Features

* **dashboard:** persist metric history and jobs in SQLite ([182d025](https://github.com/SplendidChip758/llama-paddock/commit/182d0256eb8a0258adb8586e38b5edb2e4bc18df)), closes [#3](https://github.com/SplendidChip758/llama-paddock/issues/3)
* **install:** add a login banner and Proxmox notes to the dashboard CT ([2d6451d](https://github.com/SplendidChip758/llama-paddock/commit/2d6451d37be8658d841d46586ddc7c2595509064))
* **install:** add a prerelease installer with a disclaimer ([9bf2cde](https://github.com/SplendidChip758/llama-paddock/commit/9bf2cde0c5e802739c5dc177998353349eee7a3d))
* **install:** offer to let the dashboard reach Ollama ([#57](https://github.com/SplendidChip758/llama-paddock/issues/57)) ([186f09d](https://github.com/SplendidChip758/llama-paddock/commit/186f09d9e7f98f797c3a0dd6377d46185a0cc5cf))

### Bug Fixes

* **agent-linux:** find nvidia-smi on WSL ([#56](https://github.com/SplendidChip758/llama-paddock/issues/56)) ([b4af67a](https://github.com/SplendidChip758/llama-paddock/commit/b4af67a6881fced01181064f0d9ae160d77c0aa2))
* **agent-windows:** start when agent.json has a UTF-8 BOM ([#55](https://github.com/SplendidChip758/llama-paddock/issues/55)) ([84fb0a3](https://github.com/SplendidChip758/llama-paddock/commit/84fb0a3a95091092ed58d9adb5457835b0990b4c))
* **install:** align the login banner and skip Ubuntu's legal notice ([#53](https://github.com/SplendidChip758/llama-paddock/issues/53)) ([be20e9c](https://github.com/SplendidChip758/llama-paddock/commit/be20e9cc907d0176e5a5b5ad166c2321432bcfba))
* **install:** describe bridges by their ports, not the host's IP ([21f7e9a](https://github.com/SplendidChip758/llama-paddock/commit/21f7e9ae0b5bf4d59f44e887b61fd71aa29651ca))
* **install:** size the CT notes logo and use the console login mode ([f64df57](https://github.com/SplendidChip758/llama-paddock/commit/f64df578df03fc55dfd5a7af0b9bfa89e8b7df76))

## [0.5.0-dev.4](https://github.com/SplendidChip758/llama-paddock/compare/v0.5.0-dev.3...v0.5.0-dev.4) (2026-10-28)

### Bug Fixes

* **agent-linux:** find nvidia-smi on WSL ([#56](https://github.com/SplendidChip758/llama-paddock/issues/56)) ([b4af67a](https://github.com/SplendidChip758/llama-paddock/commit/b4af67a6881fced01181064f0d9ae160d77c0aa2))

## [0.5.0-dev.3](https://github.com/SplendidChip758/llama-paddock/compare/v0.5.0-dev.2...v0.5.0-dev.3) (2026-10-28)

### Bug Fixes

* **agent-windows:** start when agent.json has a UTF-8 BOM ([#55](https://github.com/SplendidChip758/llama-paddock/issues/55)) ([84fb0a3](https://github.com/SplendidChip758/llama-paddock/commit/84fb0a3a95091092ed58d9adb5457835b0990b4c))
* **install:** align the login banner and skip Ubuntu's legal notice ([#53](https://github.com/SplendidChip758/llama-paddock/issues/53)) ([be20e9c](https://github.com/SplendidChip758/llama-paddock/commit/be20e9cc907d0176e5a5b5ad166c2321432bcfba))

## [0.5.0-dev.2](https://github.com/SplendidChip758/llama-paddock/compare/v0.5.0-dev.1...v0.5.0-dev.2) (2026-10-28)

### Features

* **install:** add a login banner and Proxmox notes to the dashboard CT ([2d6451d](https://github.com/SplendidChip758/llama-paddock/commit/2d6451d37be8658d841d46586ddc7c2595509064))
* **install:** add a prerelease installer with a disclaimer ([9bf2cde](https://github.com/SplendidChip758/llama-paddock/commit/9bf2cde0c5e802739c5dc177998353349eee7a3d))

### Bug Fixes

* **install:** describe bridges by their ports, not the host's IP ([21f7e9a](https://github.com/SplendidChip758/llama-paddock/commit/21f7e9ae0b5bf4d59f44e887b61fd71aa29651ca))
* **install:** size the CT notes logo and use the console login mode ([f64df57](https://github.com/SplendidChip758/llama-paddock/commit/f64df578df03fc55dfd5a7af0b9bfa89e8b7df76))

## [0.5.0-dev.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.4.0...v0.5.0-dev.1) (2026-10-28)

### Features

* **dashboard:** persist metric history and jobs in SQLite ([182d025](https://github.com/SplendidChip758/llama-paddock/commit/182d0256eb8a0258adb8586e38b5edb2e4bc18df)), closes [#3](https://github.com/SplendidChip758/llama-paddock/issues/3)

## [0.4.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.3.0...v0.4.0) (2026-10-27)

### Features

* **install:** add uninstallers for the agent and dashboard ([d81a60a](https://github.com/SplendidChip758/llama-paddock/commit/d81a60a17b5e023031142270f1f48f81e7422cd2))

### Bug Fixes

* improve URL validation and user feedback in HostEditor component ([5af2060](https://github.com/SplendidChip758/llama-paddock/commit/5af2060be7875c81d807a9bff22f6b2a60b6e552))

## [0.3.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.2.0...v0.3.0) (2026-10-27)

### Features

* add dev branch for prereleases and update release workflow ([37ac732](https://github.com/SplendidChip758/llama-paddock/commit/37ac7328ac88ca1c26ddc12eef9b689372a0203d))

## [0.2.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.1.1...v0.2.0) (2026-10-27)

### Features

* add hosts from the UI and a sign-in page ([39d42f6](https://github.com/SplendidChip758/llama-paddock/commit/39d42f6b401f24e0d1f0c825ce6369e024712d5c))
* **install:** choose Ubuntu LTS (default) or Debian for the Proxmox LXC ([6b9e6a7](https://github.com/SplendidChip758/llama-paddock/commit/6b9e6a7bc90c95efb252bca16e5469d3566a1f97))

### Bug Fixes

* **install:** silence locale and NodeSource noise in Proxmox installs ([e01907e](https://github.com/SplendidChip758/llama-paddock/commit/e01907ebb2285243d16b4d454fedfe3cf5dfcefb))

## [0.1.1](https://github.com/SplendidChip758/llama-paddock/compare/v0.1.0...v0.1.1) (2026-10-27)

### Bug Fixes

* **dashboard:** report the real version from /api/healthz ([a40dfc3](https://github.com/SplendidChip758/llama-paddock/commit/a40dfc3516035d76826d4844d5a5ded3de26c78e))

## [0.1.0](https://github.com/SplendidChip758/llama-paddock/compare/v0.0.0...v0.1.0) (2026-10-27)

### Features

* add initial implementation of llama-paddock agent and dashboard installers ([d65a584](https://github.com/SplendidChip758/llama-paddock/commit/d65a5841b7b9879a609a5ae3e9963802bcc635a5))
