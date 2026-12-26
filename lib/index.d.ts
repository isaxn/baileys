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
import makeWASocket from './Socket/index.js';
export { proto, nativeProto, waProto, getProto, mergeProto } from '../WAProto/index.js';
export * from './Utils/index.js';
export * from './Types/index.js';
export * from './Defaults/index.js';
export * from './WABinary/index.js';
export * from './WAM/index.js';
export * from './WAUSync/index.js';
export type WASocket = ReturnType<typeof makeWASocket>;
export { makeWASocket };
export default makeWASocket;
export interface ClientOptions {
 auth?: string; pairingCode?: boolean; phoneNumber?: string; printQR?: boolean;
 logger?: any; store?: boolean | object; memory?: boolean | MemoryOptions | MemorySync; queue?: QueueOptions; socketOptions?: Partial<import('./Types/index.js').SocketConfig>;
 onQR?: (qr: string) => unknown; onPairingCode?: (code: string) => unknown;
 onOpen?: (sock: ExtendedSocket) => unknown; onClose?: (info: any) => unknown;
 onMessage?: (data: any, sock: ExtendedSocket) => unknown;
 onConnection?: (update: any) => unknown; onError?: (error: Error) => void;
 onSerializedMessage?: (m: SerializedMessage, sock: ExtendedSocket) => unknown;
 reconnectDelay?: number; maxReconnectDelay?: number; maxReconnectAttempts?: number;
}
export class WAClient { constructor(options?: ClientOptions); sock: ExtendedSocket | null; memory: MemorySync | null; diagnostics(): object; connect(): Promise<ExtendedSocket>; stop(): void; on(event: string, fn: (...args: any[]) => unknown): this; }
export function createClient(options?: ClientOptions): Promise<WAClient>;
export const Bailyes: any, Context: any, Events: any, Handler: any, VERSION: string, Button: any, ButtonV2: any, Carousel: any, AIRich: any, Toolkit: any, bind: any, sendLinkPreview: any, sendLivePhoto: any, sendLiveThumbnail: any, bx: any;

export interface MemoryOptions {
 enabled?: boolean; contacts?: boolean; chats?: boolean; groups?: boolean; messages?: boolean; lidMappings?: boolean;
 history?: "off" | "metadata" | "recent"; maxMessagesPerChat?: number; maxMessages?: number; maxMessageBytes?: number; maxBytes?: number;
 maxContacts?: number; maxChats?: number; maxGroups?: number; maxLidMappings?: number; ttlMs?: number; cleanupInterval?: number; autosaveInterval?: number;
 file?: string | null; persistMessages?: boolean; onError?: (error: Error)=>void;
}
export class MemorySync {
 constructor(options?: MemoryOptions); readonly options: Required<MemoryOptions>; readonly file: string|null;
 contacts: Map<string, any>; chats: Map<string, any>; groupMetadata: Map<string, any>; messages: Map<string, Map<string, any>>;
 configure(options: MemoryOptions): Record<string, unknown>; stats(): Record<string, unknown>; clear(): void; prune(now?: number): void;
 bind(ev: WASocket["ev"]): this; unbind(): void; stop(): void;
 loadMessage(jid: string,id: string): any; getContact(jid:string): any; getChat(jid:string): any; getGroupMetadata(jid:string): any;
 resolveLid(jid: string): string|null; writeToFile(file?: string): boolean; readFromFile(file?: string):boolean;
 upsertMessage(m:any,receivedAt?:number):void; ingestHistory(data:any):void; toJSON(options?:{persist?:boolean}):object; fromJSON(data:object):void;
}
export class Store extends MemorySync {}
export const DEFAULT_MEMORY: Readonly<MemoryOptions>;
export interface QueueOptions {maxPending?:number;dedupeTtlMs?:number;maxSeen?:number}
export class MessageQueue {constructor(options?:QueueOptions); submit(chat:string,id:string,task:()=>unknown):Promise<boolean>;stats():object;stop():void;}
export interface SerializedMessage {
 chat:string;sender:string;senderPn:string|null;fromMe:boolean;isGroup:boolean;text:string;id:string;mtype:string;raw:any;key:any;quoted:any;mentions:string[];
 reply(text:string,options?:object):Promise<any>;react(emoji:string):Promise<any>;download(options?:{maxBytes?:number}):Promise<Buffer>;getGroup(options?:{refresh?:boolean}):Promise<any>;getAdminInfo():Promise<{isAdmin:boolean;isBotAdmin:boolean}>;
}
export type ExtendedSocket = WASocket & {
 memory:MemorySync|null; serialize(raw:any):SerializedMessage;diagnostics():object;bx:Record<string,(jid:string,config:any)=>Promise<any>>;
 sendButton(jid:string,config:any):Promise<any>;sendList(jid:string,config:any):Promise<any>;sendCarousel(jid:string,config:any):Promise<any>;sendAIRich(jid:string,config:any):Promise<any>;sendPoll(jid:string,config:any,options?:object):Promise<any>;
};
export function serializeMessage(sock: WASocket,raw:any,options?:{store?:MemorySync|null}):SerializedMessage;
export function attachMessageHelpers<T extends WASocket>(sock:T):T & Pick<ExtendedSocket,"bx"|"sendButton"|"sendList"|"sendCarousel"|"sendAIRich"|"sendPoll">;
export function createBot(options?:ClientOptions & {plugins?:string;prefix?:string;owners?:string[];hotReload?:boolean}):WAClient & {start():Promise<ExtendedSocket>;reloadPlugins():string[];listCommands():string[]};
export type ProtoProvider="native"|"wa"|"auto";
export const Proto: {
 list(options?:{source?:ProtoProvider;query?:string;limit?:number}):Array<{path:string;kind:string;providers:string[]}>;
 search(query:string,options?:{source?:ProtoProvider;limit?:number}):Array<{path:string;kind:string;providers:string[]}>;
 has(path:string,source?:ProtoProvider):boolean; inspect(path:string,source?:ProtoProvider):any; compare(path?:string,limit?:number):any;
};
