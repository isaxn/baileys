/**
 * Baileys is a TypeScript library for the WhatsApp Web API.
 *
 * - Documentation: https://baileys.wiki
 * - Self-hosting checklist: https://baileys.wiki/production
 * - Project status and maintainers: https://baileys.wiki/status
 * - WhatsApp Web protobuf and MEX browser: https://sentinel.polymorfa.com
 *
 * @packageDocumentation
 */
import makeWASocket from './Socket/index'

export { proto, nativeProto, waProto, getProto, mergeProto } from '../WAProto/index.js'
export * from './Utils/index'
export * from './Types/index'
export * from './Defaults/index'
export * from './WABinary/index'
export * from './WAM/index'
export * from './WAUSync/index'

export type WASocket = ReturnType<typeof makeWASocket>
export { makeWASocket }
export default makeWASocket

import framework from "../framework/index.js";
import login from "../framework/login.js";
export const { Bailyes, WAClient, Context, Events, Handler, Store, VERSION, Button, ButtonV2, Carousel, AIRich, Toolkit, bind, sendLinkPreview, sendLivePhoto, sendLiveThumbnail, bx } = framework;
export const { createClient } = login;


import memoryModule from "../framework/core/store.js";
import serializerModule from "../framework/core/serializer.js";
import inspectorModule from "../framework/core/proto-inspector.js";
import smartModule from "../framework/message/smart.js";
import queueModule from "../framework/core/queue.js";
import pluginModule from "../framework/core/plugins.js";
import { nativeProto as primaryProto, waProto as supplementalProto } from "../WAProto/index.js";
export const { MemorySync, DEFAULT_MEMORY } = memoryModule;
export const { serializeMessage } = serializerModule;
export const { attachMessageHelpers } = smartModule;
export const { MessageQueue } = queueModule;
export const { createBot } = pluginModule;
export const Proto = inspectorModule.createProtoInspector(primaryProto,supplementalProto);
