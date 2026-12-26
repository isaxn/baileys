"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const DEFAULT_MEMORY = Object.freeze({
  enabled: true, contacts: true, chats: true, groups: true, messages: true, lidMappings: true,
  history: "recent", maxMessagesPerChat: 100, maxMessages: 2000,
  maxMessageBytes: 256 * 1024, maxBytes: 16 * 1024 * 1024,
  maxContacts: 5000, maxChats: 2000, maxGroups: 500, maxLidMappings: 5000,
  ttlMs: 60 * 60 * 1000, cleanupInterval: 60000, autosaveInterval: 30000,
  file: null, persistMessages: false
});

function replacer(key, value) {
  if (typeof value === "bigint") return { $isaxn: "bigint", value: String(value) };
  if (value instanceof Uint8Array) return { $isaxn: "bytes", value: Buffer.from(value).toString("base64") };
  return value;
}
function reviver(key, value) {
  if (value?.$isaxn === "bytes" && typeof value.value === "string") return Buffer.from(value.value, "base64");
  if (value?.$isaxn === "bigint" && typeof value.value === "string") return BigInt(value.value);
  if (value?.type === "Buffer" && Array.isArray(value.data)) return Buffer.from(value.data);
  return value;
}
function encode(value) { return JSON.stringify(value, replacer); }
function numberOption(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(name + " must be a nonnegative safe integer");
}
function normalizeOptions(input) {
  const o = { ...DEFAULT_MEMORY, ...input };
  for (const name of ["maxMessagesPerChat","maxMessages","maxMessageBytes","maxBytes","maxContacts","maxChats","maxGroups","maxLidMappings","ttlMs","cleanupInterval","autosaveInterval"]) numberOption(o[name],name);
  for (const name of ["enabled","contacts","chats","groups","messages","lidMappings","persistMessages"]) if (typeof o[name] !== "boolean") throw new TypeError(name + " must be boolean");
  if (!["off","metadata","recent"].includes(o.history)) throw new TypeError("history must be off, metadata or recent");
  if (o.file != null && (typeof o.file !== "string" || !o.file.trim())) throw new TypeError("file must be a path or null");
  return o;
}
const jidKey = value => typeof value === "string" ? value.replace(/:\d+@/,"@").replace(/@c\.us$/,"@s.whatsapp.net") : "";
const msgKey = (jid,id) => JSON.stringify([jid,id]);
const timeOf = m => Number(m?.messageTimestamp?.toNumber?.() ?? m?.messageTimestamp ?? 0) || 0;

class MemorySync {
  constructor(options = {}) {
    this.options = normalizeOptions(options);
    this.contacts = new Map(); this.chats = new Map(); this.groupMetadata = new Map();
    this.messages = new Map(); this.lidMappings = new Map();
    this._entries = new Map(); this._bytes = 0; this._listeners = [];
    this._loaded = false; this._timer = null; this._cleanup = null; this._blockedFile = null;
    this._counters = { added:0, evicted:0, expired:0, oversized:0, historyChunks:0, errors:0 };
    this.onError = typeof options.onError === "function" ? options.onError : () => {};
  }
  get file() { return this.options.file; }
  get maxMessagesPerChat() { return this.options.maxMessagesPerChat; }
  get autosaveInterval() { return this.options.autosaveInterval; }
  configure(patch = {}) {
    const next = normalizeOptions({ ...this.options, ...patch });
    if (next.file !== this.file && this._ev) throw new Error("Change the snapshot path before connecting");
    if (next.file !== this.file) { this._loaded = false; this._blockedFile = null; }
    this.options = next;
    this.prune();
    if (this._ev) this._startTimers();
    return this.stats();
  }
  _error(error) { this._counters.errors++; this.onError(error); }
  _put(map, id, value, max) {
    if (!id || !max) return;
    map.delete(id); map.set(id,value);
    while (map.size > max) map.delete(map.keys().next().value);
  }
  _merge(map,item,max) { if (item?.id) this._put(map,item.id,{...map.get(item.id),...item},max); }
  upsertContact(item) { if (this.options.enabled && this.options.contacts) this._merge(this.contacts,item,this.options.maxContacts); }
  upsertChat(item) { if (this.options.enabled && this.options.chats) this._merge(this.chats,item,this.options.maxChats); }
  upsertGroupMetadata(item) { if (this.options.enabled && this.options.groups) this._merge(this.groupMetadata,item,this.options.maxGroups); }
  upsertLidMapping(item) {
    if (!this.options.enabled || !this.options.lidMappings || !item?.pn || !item?.lid) return;
    const pn = String(item.pn).includes("@") ? jidKey(item.pn) : item.pn+"@s.whatsapp.net";
    const lid = String(item.lid).includes("@") ? jidKey(item.lid) : item.lid+"@lid";
    this._put(this.lidMappings,lid,pn,this.options.maxLidMappings);
  }
  resolveLid(jid) { return this.lidMappings.get(jidKey(jid)) || null; }
  applyParticipantsUpdate({ id, participants, action } = {}) {
    const meta = this.groupMetadata.get(id);
    if (!meta || !Array.isArray(meta.participants) || !Array.isArray(participants)) return;
    const members = new Map(meta.participants.map(p=>[p.id,p]));
    for (const entry of participants) {
      const p = typeof entry === "string" ? {id:entry} : entry;
      if (!p?.id) continue;
      if (action === "remove") members.delete(p.id);
      else if (action === "add" || action === "modify") members.set(p.id,{...members.get(p.id),...p});
      else if (action === "promote" || action === "demote") {
        if (members.has(p.id)) members.set(p.id,{...members.get(p.id),...p,admin:action==="promote"?"admin":null});
      }
    }
    this.upsertGroupMetadata({...meta,participants:[...members.values()]});
  }
  _drop(key, reason) {
    const entry = this._entries.get(key);
    if (!entry) return;
    this._entries.delete(key); this._bytes -= entry.bytes;
    const bucket = this.messages.get(entry.jid);
    bucket?.delete(entry.id); if (!bucket?.size) this.messages.delete(entry.jid);
    if (reason) this._counters[reason]++;
  }
  upsertMessage(msg, receivedAt = Date.now()) {
    const o = this.options, jid = msg?.key?.remoteJid, id = msg?.key?.id;
    if (!o.enabled || !o.messages || !o.maxMessages || !o.maxMessagesPerChat || !jid || !id || !msg.message) return;
    // Do not cache view-once wrappers or their nested forms.
    let content=msg.message;
    for(let i=0;content&&i<12;i++){
      if(Object.keys(content).some(k=>/^viewOnceMessage/.test(k)))return;
      content=content.ephemeralMessage?.message||content.documentWithCaptionMessage?.message;
    }
    const key = msgKey(jid,id);
    let bytes;
    try { bytes = Buffer.byteLength(encode(msg)); } catch (error) { this._error(error); return; }
    if (bytes > o.maxMessageBytes || bytes > o.maxBytes) { this._counters.oversized++; this._drop(key); return; }
    if (o.ttlMs && receivedAt <= Date.now()-o.ttlMs) { this._counters.expired++; return; }
    const current=this.messages.get(jid);
    if(!this._entries.has(key) && current?.size>=o.maxMessagesPerChat) {
      const oldest=this._entries.get(msgKey(jid,current.keys().next().value));
      if(oldest && receivedAt<oldest.receivedAt)return;
    }
    if(!this._entries.has(key) && (this._entries.size>=o.maxMessages || this._bytes+bytes>o.maxBytes)) {
      const oldest=this._entries.values().next().value;
      if(oldest && receivedAt<oldest.receivedAt)return;
    }
    this._drop(key);
    let bucket = this.messages.get(jid);
    if (!bucket) this.messages.set(jid,bucket = new Map());
    bucket.set(id,msg); this._entries.set(key,{jid,id,bytes,receivedAt}); this._bytes += bytes;
    this._counters.added++;
    while (bucket.size > o.maxMessagesPerChat) this._drop(msgKey(jid,bucket.keys().next().value),"evicted");
    while (this._entries.size > o.maxMessages || this._bytes > o.maxBytes) this._drop(this._entries.keys().next().value,"evicted");
  }
  patchMessage({ key, update } = {}) {
    const old = this.loadMessage(key?.remoteJid,key?.id);
    if (!old || !update) return;
    if (Object.hasOwn(update,"message") && !update.message) {this._drop(msgKey(key.remoteJid,key.id));return;}
    const entry = this._entries.get(msgKey(key.remoteJid,key.id));
    this.upsertMessage({...old,...update,key:old.key},entry.receivedAt);
  }
  loadMessage(jid,id) {
    const key = msgKey(jid,id), entry = this._entries.get(key);
    if (entry && this.options.ttlMs && entry.receivedAt <= Date.now()-this.options.ttlMs) this._drop(key,"expired");
    return this.messages.get(jid)?.get(id) || null;
  }
  getContact(jid) { return this.contacts.get(jid) || null; }
  getChat(jid) { return this.chats.get(jid) || null; }
  getGroupMetadata(jid) { return this.groupMetadata.get(jid) || null; }
  getName(jid) { const c = this.getContact(jid); return c?.name || c?.notify || c?.verifiedName || String(jid||"").split("@")[0]; }
  prune(now = Date.now()) {
    const o = this.options;
    for (const [map,flag,max] of [[this.contacts,o.contacts,o.maxContacts],[this.chats,o.chats,o.maxChats],[this.groupMetadata,o.groups,o.maxGroups],[this.lidMappings,o.lidMappings,o.maxLidMappings]]) {
      if (!o.enabled || !flag) map.clear();
      else while (map.size > max) map.delete(map.keys().next().value);
    }
    for (const [key,entry] of this._entries) {
      if (!o.enabled || !o.messages || entry.bytes > o.maxMessageBytes) this._drop(key,"evicted");
      else if (o.ttlMs && entry.receivedAt <= now-o.ttlMs) this._drop(key,"expired");
    }
    for (const [jid,bucket] of this.messages) while (bucket.size > o.maxMessagesPerChat) this._drop(msgKey(jid,bucket.keys().next().value),"evicted");
    while (this._entries.size > o.maxMessages || this._bytes > o.maxBytes) this._drop(this._entries.keys().next().value,"evicted");
  }
  clear() {
    for (const map of [this.contacts,this.chats,this.groupMetadata,this.messages,this.lidMappings,this._entries]) map.clear();
    this._bytes = 0;
  }
  ingestHistory(data = {}) {
    if (!this.options.enabled || this.options.history === "off") return;
    this._counters.historyChunks++;
    for (const c of data.contacts || []) this.upsertContact(c);
    for (const c of data.chats || []) this.upsertChat(c);
    for (const m of data.lidPnMappings || []) this.upsertLidMapping(m);
    if (this.options.history === "recent") {
      // History arrives newest first. Sort oldest first and preserve existing live messages.
      const list = [...(data.messages || [])].sort((a,b)=>timeOf(a)-timeOf(b));
      for (const m of list) if (!this.loadMessage(m?.key?.remoteJid,m?.key?.id)) {
        const stamp = timeOf(m);
        this.upsertMessage(m,stamp > 0 ? Math.min(Date.now(),stamp*1000) : Date.now());
      }
    }
    this.prune();
  }
  stats() {
    this.prune();
    return { enabled:this.options.enabled, history:this.options.history, contacts:this.contacts.size, chats:this.chats.size, groups:this.groupMetadata.size, lidMappings:this.lidMappings.size, messages:this._entries.size, estimatedMessageBytes:this._bytes, ...this._counters };
  }
  bind(ev) {
    this.unbind();
    if (this.file && !this._loaded) this.readFromFile();
    this._loaded = true; this._ev = ev;
    const on = (name,fn) => {
      const handler = data => { if (this._ev===ev) fn(data); };
      ev.on(name,handler); this._listeners.push([name,handler]);
    };
    on("messaging-history.set",d=>this.ingestHistory(d));
    for (const event of ["contacts.upsert","contacts.update"]) on(event,d=>{for(const c of d||[])this.upsertContact(c);});
    for (const event of ["chats.upsert","chats.update"]) on(event,d=>{for(const c of d||[])this.upsertChat(c);});
    on("chats.delete",d=>{for(const jid of d||[]) {this.chats.delete(jid);for(const id of this.messages.get(jid)?.keys()||[])this._drop(msgKey(jid,id));}});
    for (const event of ["groups.upsert","groups.update"]) on(event,d=>{for(const c of d||[])this.upsertGroupMetadata(c);});
    on("group-participants.update",d=>this.applyParticipantsUpdate(d));
    on("lid-mapping.update",d=>this.upsertLidMapping(d));
    on("messages.upsert",d=>{ for(const m of d?.messages||[])this.upsertMessage(m); });
    on("messages.update",d=>{for(const m of d||[])this.patchMessage(m);});
    on("messages.delete",d=>{for(const key of d?.keys||[])this._drop(msgKey(key.remoteJid,key.id));if(d?.jid&&d.all)for(const id of this.messages.get(d.jid)?.keys()||[])this._drop(msgKey(d.jid,id));});
    this._startTimers();
    return this;
  }
  _startTimers() {
    clearInterval(this._timer); clearInterval(this._cleanup);
    this._timer = this._cleanup = null;
    if (this.file && this.options.autosaveInterval) {
      this._timer=setInterval(()=>this.writeToFile(),this.options.autosaveInterval); this._timer.unref?.();
    }
    if (this.options.cleanupInterval) {
      this._cleanup=setInterval(()=>this.prune(),this.options.cleanupInterval);this._cleanup.unref?.();
    }
  }
  unbind() {
    if (this._ev) for(const [name,fn] of this._listeners) this._ev.off?.(name,fn) ?? this._ev.removeListener?.(name,fn);
    this._ev=null;this._listeners=[];clearInterval(this._timer);clearInterval(this._cleanup);this._timer=this._cleanup=null;
  }
  toJSON({ persist = false } = {}) {
    this.prune();
    return { version:1, contacts:[...this.contacts.values()], chats:[...this.chats.values()], groupMetadata:[...this.groupMetadata.values()], lidMappings:[...this.lidMappings.entries()], messages: persist && !this.options.persistMessages ? [] : [...this.messages].map(([jid,bucket])=>[jid,[...bucket.values()]]), receivedAt:persist&&!this.options.persistMessages?[]:[...this._entries].map(([key,e])=>[key,e.receivedAt]) };
  }
  fromJSON(data = {}) {
    this.clear();
    for(const c of data.contacts||[])this.upsertContact(c);
    for(const c of data.chats||[])this.upsertChat(c);
    for(const c of data.groupMetadata||[])this.upsertGroupMetadata(c);
    for(const [lid,pn] of data.lidMappings||[])this.upsertLidMapping({lid,pn});
    const times = new Map(data.receivedAt||[]);
    for(const [jid,msgs] of data.messages||[])for(const msg of msgs||[])this.upsertMessage(msg,times.get(msgKey(jid,msg?.key?.id)) ?? (timeOf(msg)?Math.min(Date.now(),timeOf(msg)*1000):Date.now()));
    this.prune();
  }
  writeToFile(file = this.file) {
    if (!file || !this.options.enabled || this._blockedFile===file) return false;
    const temp = file+"."+randomUUID()+".tmp";
    try {
      fs.mkdirSync(path.dirname(path.resolve(file)),{recursive:true});
      fs.writeFileSync(temp,encode(this.toJSON({persist:true})),{mode:0o600,flag:"wx"});
      fs.renameSync(temp,file);
      return true;
    } catch(error) { try{fs.unlinkSync(temp);}catch{} this._error(error);return false; }
  }
  readFromFile(file = this.file) {
    if (!file || !fs.existsSync(file)) return false;
    try {
      const data=JSON.parse(fs.readFileSync(file,"utf8"),reviver);
      if (!data || typeof data!=="object" || Array.isArray(data)) throw new Error("Invalid memory snapshot");
      for(const k of ["contacts","chats","groupMetadata","lidMappings","messages","receivedAt"])if(data[k]!=null&&!Array.isArray(data[k]))throw new Error("Invalid memory snapshot: "+k);
      if (!this.options.persistMessages) {data.messages=[];data.receivedAt=[];}
      this.fromJSON(data);this._blockedFile=null;return true;
    } catch(error) {this._blockedFile=file;this._error(error);return false;}
  }
  stop() { this.unbind(); if(this.file)this.writeToFile(); }
}

// Existing Store import stays compatible; use MemorySync to make the new configuration explicit.
class Store extends MemorySync {}
module.exports = { Store, MemorySync, DEFAULT_MEMORY };
