# Isaxn/bailyes 7.2.2 — integrated preview

Node.js 22.12+ (CommonJS require of ESM). Install from repository root with npm install. The original default makeWASocket API remains. No external `baileys` or `qrcode-terminal` dependency. QR terminal output uses internal `qrcode` dependency. Native protocol codecs are intentionally unchanged; `getProto(path, 'wa')` selects supplemental codec explicitly. New fields in existing message types may be dropped by native encoding.

```js
const { createClient } = require('@isaxn/bailyes');
async function main() {
  const client = await createClient({
    auth: './session', pairingCode: true, phoneNumber: '6281234567890',
    store: false,
    onOpen: conn => console.log('Connected', conn.user?.id),
    onMessage: async ({messages,type},conn) => {
      if(type !== 'notify') return;
      for(const m of messages || []) {
        if(!m.message || m.key.fromMe) continue;
        // call existing serializer and handler here
      }
    }
  });
  process.once('SIGINT', () => client.stop());
}
main().catch(console.error);
```
QR mode: `pairingCode: false`; optional `onQR` receives raw QR, otherwise terminal rendering. `createClient` returns a controller, not an open connection; use onOpen or client.sock. Reconnect managed by controller. Do not run old reconnect logic alongside it. `socketOptions` accepts native options. Keep existing bot-specific guards, queues, plugins, storage and patches; these are not included in the uploaded libraries.

```js
await conn.bx.button(jid, {body:'Menu',buttons:[{text:'Ping',id:'.ping'}]});
```
Legacy framework exports Bailyes, WAClient, Store, Button, ButtonV2, Carousel, AIRich, Toolkit, bx and media helpers. FFmpeg executable and sharp may be required for media operations.

## Build provenance and limitations
`src` is from Baileys-master; `lib` JS transpiled from that source with TypeScript 5.8.3. Existing matching native declarations from prior 7.2.2 retained, not freshly typechecked. `upstream` includes exact Rust/WASM core, libsignal and protococktail source from the upload for auditing/building; runtime uses pinned published packages of matching versions because compiled WASM was absent. No Rust/WASM rebuild performed. Dependencies unavailable in this environment; live login, interactive rendering and full runtime tests not verified. Original licenses retained. This is an integration preview, not production certification.
