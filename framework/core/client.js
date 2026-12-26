"use strict";

const { EventEmitter } = require("events");
const pino = require("pino");
const { attachMessageHelpers } = require("../message/smart.js");
const { serializeMessage } = require("./serializer.js");
const { MessageQueue } = require("./queue.js");
const { getBaileys } = require("./baileys-loader.js");
const { Store, MemorySync } = require("./store.js");

const PASSTHROUGH_EVENTS = [
  "messaging-history.set",
  "messaging-history.status",
  "lid-mapping.update",
  "messages.upsert",
  "messages.update",
  "messages.delete",
  "messages.reaction",
  "message-receipt.update",
  "chats.upsert",
  "chats.update",
  "chats.delete",
  "contacts.upsert",
  "contacts.update",
  "groups.upsert",
  "groups.update",
  "group-participants.update",
  "presence.update",
  "call",
  "blocklist.set",
  "blocklist.update"
];

const DISCONNECT_MESSAGES = {
  515: "Oops, koneksi terputus. Mencoba menyambungkan ulang..."
};

class WAClient extends EventEmitter {
  constructor(options = {}) {
    super();

    this.authFolder = options.auth || "auth";
    this.usePairingCode = !!options.pairingCode;
    this.phoneNumber = options.phoneNumber || null;
    this.browser = options.browser || ["Bailyes", "Chrome", "2.0.0"];
    this.logger = options.logger || pino({ level: "silent" });
    this.reconnectDelay = options.reconnectDelay ?? 3000;
    this.maxReconnectDelay = options.maxReconnectDelay ?? 30000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 0;
    this.socketOptions = options.socketOptions || {};
    this.printQR = options.printQR !== false;
    this.onQR = options.onQR;
    this.onPairingCode = options.onPairingCode;
    this.onOpen = options.onOpen;
    this.onClose = options.onClose;
    this.on("error", error => {
      this.logger.error({ err: error }, "WAClient error");
      if (options.onError) options.onError(error);
    });

    const setting = options.memory ?? options.store;
    this.store = setting === false ? null : setting instanceof MemorySync ? setting :
      new Store({ ...(setting && typeof setting === "object" ? setting : {}), onError: error => this.emit("error",error) });
    this.memory = this.store;
    this.queueOptions = options.queue || {};
    this.queue = new MessageQueue(this.queueOptions);
    this.onSerializedMessage = options.onSerializedMessage;
    this._connectTask = null;

    this.sock = null;
    this._isOpen = false;
    this._reconnectAttempts = 0;
    this._stopped = false;
    this._pairingRequested = false;
    this._reconnectTimer = null;
  }

  async connect() {
    if (this.sock && !this._stopped) return this.sock;
    if (this._connectTask) return this._connectTask;
    this._connectTask = this._connect();
    try { return await this._connectTask; } finally { this._connectTask=null; }
  }

  async _connect() {
    if (this.queue.closed) this.queue = new MessageQueue(this.queueOptions);

    this._stopped = false;

    const baileys = await getBaileys();
    const { makeWASocket, useMultiFileAuthState } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(this.authFolder);
    if (this.usePairingCode && !state.creds.registered && !/^\d{8,15}$/.test(String(this.phoneNumber || "").replace(/\D/g, ""))) throw new Error("Nomor pairing tidak valid");
    const version = this.socketOptions.version || baileys.DEFAULT_CONNECTION_CONFIG.version;

    if (this._stopped) throw new Error("Client stopped");
    const sock = makeWASocket({
      version,
      auth: { creds: state.creds, keys: baileys.makeCacheableSignalKeyStore(state.keys, this.logger) },
      logger: this.logger,
      browser: this.usePairingCode ? ["Ubuntu", "Chrome", "22.04.4"] : this.browser,
      syncFullHistory: false,
      ...this.socketOptions,
      getMessage: async key => {
        const supplied = await this.socketOptions.getMessage?.(key);
        return supplied ?? this.memory?.loadMessage(key.remoteJid,key.id)?.message;
      }
    });

    this.sock = sock;
    attachMessageHelpers(sock);
    sock.memory = this.memory;
    sock.serialize = raw => serializeMessage(sock,raw,{store:this.memory});
    sock.diagnostics = () => this.diagnostics();
    this._pairingRequested = false;

    if (this.store) {
      this.store.bind(sock.ev);
    }

    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", (update) => this._handleConnectionUpdate(update, baileys, sock));

    this._bindPassthroughEvents(sock);
    if (this.onSerializedMessage) sock.ev.on("messages.upsert",({messages,type})=>{
      if(type!=="notify"||sock!==this.sock||this._stopped)return;
      for(const raw of messages||[]){
        if(!raw?.key?.id||!raw.key.remoteJid||!raw.message)continue;
        const key=raw.key;
        this.queue.submit(key.remoteJid,JSON.stringify([key.id,key.participant,key.fromMe]),async()=>{
          if(sock!==this.sock||this._stopped)return;
          await this.onSerializedMessage(sock.serialize(raw),sock);
        }).catch(error=>this.emit("error",error));
      }
    });



    return sock;
  }

  async _requestPairingCode(sock) {
    if (this._pairingRequested) return;
    this._pairingRequested = true;

    if (!this.phoneNumber) {
      throw new Error("phoneNumber is required when pairingCode is enabled");
    }

    if (sock !== this.sock || this._stopped || sock.authState.creds.registered) return;

    const cleanNumber = String(this.phoneNumber).replace(/[^0-9]/g, "");
    const code = await sock.requestPairingCode(cleanNumber);

    if (sock !== this.sock || this._stopped) return;
    this.emit("pairing-code", code);
    if (this.onPairingCode) await this.onPairingCode(code);
    else console.log("KODE PAIRING:", code.match(/.{1,4}/g).join("-"));
  }

  _handleConnectionUpdate(update, baileys, sourceSock = this.sock) {
    const { connection, lastDisconnect, qr } = update;

    // Abaikan event terlambat dari socket lama setelah proses reconnect.
    if (sourceSock !== this.sock || this._stopped) return;

    if (qr && this.usePairingCode && !sourceSock.authState.creds.registered) {
      this._requestPairingCode(sourceSock).catch(error => {
        if (sourceSock===this.sock) this._pairingRequested=false;
        this.emit("error", error);
      });
    } else if (qr && !this.usePairingCode) {
      this.emit("qr", qr);
      Promise.resolve().then(async () => {
        if (this.onQR) await this.onQR(qr);
        else if (this.printQR) console.log(await require("qrcode").toString(qr, {type:"terminal",small:true}));
      }).catch(error => this.emit("error", error));
    }

    this.emit("connection.update",update);
    if (connection === "connecting") {
      this.emit("connecting");
    }

    if (connection === "open") {
      this._isOpen = true;
      this._reconnectAttempts = 0;
      this.emit("open", this.sock);
      Promise.resolve().then(() => this.onOpen?.(sourceSock)).catch(error => this.emit("error", error));
    }

    if (connection === "close") {
      const rawError = lastDisconnect?.error;
      const statusCode =
        rawError?.output?.statusCode ??
        rawError?.data?.statusCode ??
        rawError?.statusCode;
      const reason = this._resolveDisconnectReason(statusCode, baileys);
      const message =
        DISCONNECT_MESSAGES[statusCode] ||
        `Koneksi terputus${statusCode ? ` (kode ${statusCode})` : ""}.`;
      const closeInfo = { statusCode, reason, message };

      // Error mentah tetap bisa diakses lewat info.error untuk debugging, tetapi
      // dibuat non-enumerable agar console.log(info) tidak mencetak stack panjang.
      Object.defineProperty(closeInfo, "error", {
        value: rawError,
        enumerable: false
      });

      this.sock = null;
      this._isOpen = false;
      this.store?.unbind();
      if(this.store?.file)this.store.writeToFile();
      this.emit("close", closeInfo);
      Promise.resolve().then(() => this.onClose?.(closeInfo)).catch(error => this.emit("error", error));

      if (reason === "loggedOut") {
        this._stopped = true;
        this.emit("logged-out");
        return;
      }

      if (this._stopped) return;

      this._scheduleReconnect();

    }
  }

  _scheduleReconnect() {
    if (this._stopped || this._reconnectTimer) return;
    if (this.maxReconnectAttempts && this._reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit("reconnect-failed"); return;
    }
    const delay = Math.min(this.reconnectDelay * 2 ** Math.min(this._reconnectAttempts,15),this.maxReconnectDelay);
    this._reconnectAttempts++;
    this._reconnectTimer=setTimeout(()=>{
      this._reconnectTimer=null;
      this.connect().catch(error=>{this.emit("error",error);this._scheduleReconnect();});
    },delay);
  }

  diagnostics() {
    const mem=process.memoryUsage();
    return {connected:this._isOpen, reconnectAttempts:this._reconnectAttempts, ram:{rss:mem.rss,heapUsed:mem.heapUsed},memory:this.memory?.stats()??null,queue:this.queue.stats()};
  }

  _resolveDisconnectReason(statusCode, baileys) {
    const { DisconnectReason } = baileys;
    const entries = Object.entries(DisconnectReason || {});
    const found = entries.find(([, value]) => value === statusCode);
    return found ? found[0] : "unknown";
  }

  _bindPassthroughEvents(sock) {
    for (const event of PASSTHROUGH_EVENTS) {
      sock.ev.on(event, (data) => { if (sock === this.sock && !this._stopped) this.emit(event, data); });
    }
  }

  stop() {
    this._stopped = true;
    this._isOpen = false;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this.queue.stop();
    if (this.store) this.store.stop();
    const sock = this.sock;
    this.sock = null;
    sock?.end?.(undefined);
  }
}

module.exports = { WAClient };
