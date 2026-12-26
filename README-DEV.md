# Isaxn/bailyes 7.2.3 preview

## MemorySync
```js
const { createClient } = require('@isaxn/bailyes')
const client = await createClient({
  auth: './session',
  pairingCode: true, phoneNumber: '6281234567890',
  memory: {
    history: 'metadata', maxMessages: 1000, maxMessagesPerChat: 50,
    ttlMs: 30 * 60 * 1000, maxBytes: 12 * 1024 * 1024,
    file: './data/memory.json', persistMessages: false
  },
  onSerializedMessage: async (m,conn) => {
    if (!m.fromMe && m.text === '.ping') await m.reply('Pong!')
  }
})
client.memory.configure({maxMessages:500})
console.log(client.diagnostics())
```

MemorySync replaces legacy Store implementation; both class exports remain. Existing store option accepted, memory takes precedence. false disables it. Per-category flags contacts/chats/groups/messages/lidMappings, history off/metadata/recent, maxMessages, maxMessagesPerChat, maxMessageBytes, maxBytes, maxContacts, maxChats, maxGroups, maxLidMappings, ttlMs (0 disables expiry), cleanupInterval, autosaveInterval. History mode only controls ingestion of messaging-history.set, and the native socket keeps its own sync options. Message byte counts are approximate JSON size, not a process heap limit. Old cached entries can be evicted; retry may then fail to retrieve old messages. JSON snapshot uses atomic replacement with file mode 0600 where supported, no encryption. Use one path per account/process. persistMessages is false by default (including legacy store); explicit true stores message bodies. Setting false does not erase pre-existing files until a successful save. Configure file path before binding. Runtime config is not written to config.js. clear() empties RAM; writeToFile() saves if persistence enabled. Auth files remain separate. No cloud synchronization. Do not share snapshots or session files. Native codec behavior unchanged.

## New API
- `conn.serialize(raw)` / `serializeMessage(conn,raw)`: Context-compatible serializer, key, sender, mentions, quoted, reply, react, bounded download, getGroup, getAdminInfo (fresh fetch, not suitable for bypassing auth). Optional onSerializedMessage uses FIFO per chat and bounded dedupe; onMessage remains raw and unqueued.
- `conn.sendButton(jid,{text:'Menu',buttons:[{text:'Ping',id:'.ping'}]})`
- `conn.sendList`, `conn.sendCarousel`, `conn.sendAIRich`, `conn.sendPoll`, `conn.sendLivePhoto`, `conn.sendLiveThumbnail`. Legacy bx/builders stay intact. Existing native makeWASocket is unmodified; use attachMessageHelpers(sock) to add shortcuts to raw sockets.
- `Proto.search('Interactive',{limit:25})`, `Proto.inspect('Message.InteractiveMessage')`, `Proto.compare('Message')`, `Proto.list()`, `Proto.has('Message')`. Fields are enumerable generated prototype properties, not a full protobuf descriptor or guaranteed server support. Native is prioritized; getProto(path,'wa') gives explicit supplemental codec. No automatic wire compatibility or full schema merging.
- `client.diagnostics()` reports process RAM, cache stats, pending and duplicate queue counts. Queue limits apply only to onSerializedMessage; overload skips events, not an unlimited delivery guarantee.
- Optional local CommonJS plugin loader:
```js
const { createBot } = require('@isaxn/bailyes')
const bot = createBot({
  auth:'./session',pairingCode:true,phoneNumber:'6281234567890',
  prefix:'.',plugins:'./plugins',hotReload:true,
  owners:['6281234567890']
})
bot.on('open',()=>console.log('Ready'))
bot.start().catch(console.error)
```
plugins/ping.js: module.exports = {command:['ping'], async handler(m){await m.reply('Pong!')}}
Flags owner:true, group:true, private:true optional. Owner commands deny unknown LID unless cached mapping resolves it. Only local trusted plugins; code executes unrestricted. By default hotReload is off. Reload keeps previous command table if loading new table fails but cannot undo plugin side effects. No auto execution of files received via chat. stop() closes watcher and client.

## Verification
npm run test:offline runs unit tests without external dependencies. npm test after installation covers package/actual proto compatibility. Live login, TypeScript build, native WASM rebuild and interactive delivery remain unverified. Original source, native core dependency versions and existing public API retained. Package version bumped to 7.2.3 for feature preview; not an official upstream Baileys release.
