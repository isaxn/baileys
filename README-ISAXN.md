# Isaxn/bailyes 7.2.2

Install from repository root: `npm install github:Isaxn/bailyes` (after upload), or `npm install ./bailyes` locally. Node >=20.

```js
import makeWASocket, { proto, nativeProto, waProto, getProto } from '@isaxn/bailyes';
const codec = getProto('Message', 'wa');
const bytes = codec.encode(codec.fromObject({ conversation: 'hello' })).finish();
```

`proto` supplements missing top-level types. `getProto(path)` resolves missing nested types from WAProto; `waProto` provides the full supplemental namespace. Existing native codecs are not replaced or field-merged. New fields in an existing message require explicit WA codec usage; native socket encoding may omit them. TypeScript `proto` retains native declarations; use `waProto` for typed supplemental types.

Bundled WPPConnect WAProto 2.3000.1059074161 (Apache-2.0), original Baileys MIT. The supplied baileys-core is included separately in the delivery ZIP; npm dependency remains baileys-core ^0.6.1. No upstream build sources were supplied; removed build scripts requiring missing sources. Run `npm install` and `npm test` before deployment.
