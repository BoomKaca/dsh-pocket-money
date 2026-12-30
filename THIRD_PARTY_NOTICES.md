# Third-party notices / 第三方声明

This file lists the third-party components, code, data and tooling actually used by **零花钱 / Pocket Money** (`dsh-pocket-money`), together with attribution, license texts and modification notes. License texts are reproduced in their original English. Names and marks are used for attribution only; no endorsement by the original authors, DeepSeek or any listed project is implied.

本文件列出本插件实际使用的第三方组件、代码、数据和工具，以及归属、许可证原文与修改说明。许可证文本保留英文原文；名称与标识仅用于说明来源，不表示原作者、DeepSeek 或任何列出的项目对本插件提供背书。

## 1. DeepSeek Harness and official DSH packages

- Name: DeepSeek Harness (`@deepseek-ai/dsh`, `@deepseek-ai/dsh-client-ui-primitives`, and the official plugin slots/services used by the plugin).
- Author / maintainer: DeepSeek.
- Source: [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness).
- License: MIT, Copyright (c) 2026 DeepSeek.
- Use: runtime host; the plugin imports the official `BrandWordmark` component from `@deepseek-ai/dsh-client-ui-primitives/client` and uses the public DSH slot, locale, account, Platform and route services. DSH source is not bundled in this repository.
- Modified: No. The official component and services are used as provided.

```text
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. DeepSeek official pricing documentation / peak rules

- Name: DeepSeek official Models & Pricing page.
- Author / maintainer: DeepSeek.
- Source: [https://api-docs.deepseek.com/zh-cn/quick_start/pricing/](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/).
- License: Official DeepSeek documentation; this page is not part of the MIT-licensed DSH repository, and no open-source license is asserted for the page in this repository. Copyright belongs to DeepSeek.
- Use: the Host fetches the page at runtime and parses the weekday peak-window sentence into structured rules. No page text is copied into this repository or bundled with the plugin.
- Modified: No; parsed at runtime only.

## 3. holiday-cn

- Name: holiday-cn.
- Author / maintainer: NateScarlet.
- Source: [NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn).
- License: MIT, Copyright (c) 2019 NateScarlet.
- Use: runtime holiday data source (the Host tries the jsDelivr and GitHub mirrors listed in `index.js`); the built-in `lib/calendar/2025.json`, `2026.json` and `2027.json` files are derived snapshots from the corresponding holiday-cn `2025.json`, `2026.json` and `2027.json` files.
- Modified: Yes. The built-in snapshots keep only entries where `isOffDay` is true and project each entry to `{ date, name }`; the `isOffDay` flag, workday entries and source metadata (`$schema`, `$id`, `papers` and other fields) are removed. Verified against holiday-cn `master` on 2026-12-31: the built-in files are exactly the off-day projections (2025: 33 source days → 28 off-days; 2026: 39 → 33; 2027: 34 → 29).
- Source SHA-256 values used for that verification:
  - `2025.json`: `33e3023d3af27e158d31196a3cc5096aa089ecd5cd33280fb0b92cd9c9d180c9`
  - `2026.json`: `0dcfd8004351e132ce15e8444de4df123265b3f490f7e2f8346631122cb5b709`
  - `2027.json`: `1dec7120abb4c328cc88bf596ac5ef448b5d674c1840fa244b2da4a303c1bb9d`
- The runtime refresh continues to fetch current holiday-cn data from its mirrors; these hashes identify the source state compared with the built-in snapshots.

```text
MIT License

Copyright (c) 2019 NateScarlet

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 4. dsh-peak-light 0.2.0

- Name: dsh-peak-light (peak/off-peak pricing light for the DSH sidebar).
- Author / maintainer: chenwei2000007.
- Source: [chenwei2000007/dsh-peak-light](https://github.com/chenwei2000007/dsh-peak-light), package `dsh-peak-light@0.2.0` (MIT).
- License: MIT, Copyright (c) 2026 chenwei2000007.
- Use / modifications: the current plugin adapts parts of dsh-peak-light's MIT-licensed design and code: the `sidebar.brand.name` / `BrandWordmark` integration pattern, the breathing-dot styling (size, glow, pulse, off-peak colour, reduced-motion rule) and the Beijing-time/peak-window/next-switch/countdown helpers. The current implementation changes the CSS class prefix to `pm-`, changes the peak colour to orange, adds the balance source model, the unified panel, conversation cost and Host-side rules/usage logic, and adapts the helpers to the current DSH APIs. The original copyright and permission notice are retained below.
- No endorsement by the original author is implied.

```text
MIT License

Copyright (c) 2026 chenwei2000007

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 5. dsh-quota-inline 0.1.2

- Name: dsh-quota-inline (inline quota badge in the DSH composer tool row).
- Author / maintainer: pidongqianqian.
- Source: [pidongqianqian/dsh-quota-inline](https://github.com/pidongqianqian/dsh-quota-inline), package `dsh-quota-inline@0.1.2` (MIT).
- License: MIT, Copyright (c) 2026 pidongqianqian.
- Use / modifications: the current plugin adapts the `symbolFor` currency-symbol helper and the shape of the account metadata helper from dsh-quota-inline, and its compact-reading-in-the-composer-row concept was a design precedent for the conversation-cost entry. The current implementation adapts these for the conversation-cost pill and per-turn popup, rewrites the Host logic for this plugin's balance/usage/session-cost features, and does not use dsh-quota-inline's image assets. The original copyright and permission notice are retained below.
- No endorsement by the original author is implied.

```text
MIT License

Copyright (c) 2026 pidongqianqian

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 6. React and ReactDOM

- Name: React and ReactDOM.
- Author / maintainer: Meta Platforms, Inc. and contributors (React copyright held by Facebook, Inc. and its affiliates).
- Source: [facebook/react](https://github.com/facebook/react).
- License: MIT, Copyright (c) Facebook, Inc. and its affiliates.
- Use: browser UI library supplied at runtime by DSH; this repository does not bundle it.
- Modified: No.

```text
MIT License

Copyright (c) Facebook, Inc. and its affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 7. GitHub Actions (CI only)

- Names: `actions/checkout` and `actions/setup-node`.
- Author / maintainer: GitHub, Inc. and contributors.
- Sources: [actions/checkout](https://github.com/actions/checkout), [actions/setup-node](https://github.com/actions/setup-node).
- License: MIT, Copyright (c) 2018 GitHub, Inc. and contributors.
- Use: CI checkout and Node.js setup in `.github/workflows/test.yml`, pinned to commit SHAs.
- Modified: No; not bundled with the plugin.

```text
The MIT License (MIT)

Copyright (c) 2018 GitHub, Inc. and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 8. Shields.io (documentation badge service, prior releases)

- Name: Shields.io (`badges/shields`).
- Author / maintainer: Shields.io and `badges/shields` contributors.
- Sources: [shields.io](https://shields.io), [badges/shields](https://github.com/badges/shields).
- License: Apache-2.0 for the `badges/shields` repository; see [LICENSE-APACHE](https://github.com/badges/shields/blob/4c2e465d106a384b654b80133222fa2e419f5504/LICENSE-APACHE).
- Use: the README in v0.2.0 and earlier referenced a remote MIT license badge generated by Shields.io. Since v0.2.1 the README uses the locally authored `docs/badges/license-mit.svg` and does not reference or load Shields.io. No Shields source code or generated badge asset is bundled in v0.2.1; historical v0.2.0 release assets are unchanged.
- Modified: No. Shields.io and its generated badge are not modified by this project.

## 9. Original project assets / 项目自有素材

The project's `icon.svg`, the inline `CoinIcon` in `client.js`, the locally authored MIT badge at `docs/badges/license-mit.svg`, the demo/preview environment used to render screenshots and the synthetic-data screenshots are original assets created for this project. No other third-party icons, images, fonts or screenshot assets are bundled. DeepSeek, DeepSeek Harness and related names and marks remain the property of their respective owners.
