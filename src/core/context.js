"use strict";

const fs = require("fs");
const path = require("path");
const { getBaileys } = require("./baileys-loader.js");

const MESSAGE_WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage"
];

function unwrapMessage(message) {
  let current = message || {};

  for (let depth = 0; depth < 10; depth++) {
    const wrapper = MESSAGE_WRAPPERS.find((key) => current?.[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }

  return current || {};
}

function parseParamsJson(value) {
  if (!value) return {};
  if (typeof value === "object") return value;

  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function extractInteractiveResponse(message) {
  const buttons = message?.buttonsResponseMessage;
  if (buttons?.selectedButtonId) {
    return {
      id: buttons.selectedButtonId,
      text: buttons.selectedDisplayText || "",
      type: "button"
    };
  }

  const template = message?.templateButtonReplyMessage;
  if (template?.selectedId) {
    return {
      id: template.selectedId,
      text: template.selectedDisplayText || "",
      type: "button"
    };
  }

  const list = message?.listResponseMessage?.singleSelectReply;
  if (list?.selectedRowId) {
    return {
      id: list.selectedRowId,
      text: message.listResponseMessage.title || "",
      type: "list"
    };
  }

  const nativeFlow =
    message?.interactiveResponseMessage?.nativeFlowResponseMessage;
  const params = parseParamsJson(nativeFlow?.paramsJson);
  const id =
    params.id ??
    params.button_id ??
    params.buttonId ??
    params.selected_id ??
    params.selectedId ??
    params.selected_row_id ??
    params.selectedRowId ??
    params.row_id ??
    params.rowId;

  if (id !== undefined && id !== null && String(id)) {
    return {
      id: String(id),
      text: String(params.display_text ?? params.title ?? nativeFlow?.name ?? ""),
      type: "interactive",
      params
    };
  }

  return null;
}

class Context {
  constructor(sock, msg, { store = null } = {}) {
    this.sock = sock;
    this.msg = msg;
    this.store = store;

    this.chat = msg.key.remoteJid;
    this.sender = msg.key.participant || msg.participant || msg.key.remoteJid;
    this.isGroup = Boolean(this.chat && this.chat.endsWith("@g.us"));
    this.isLid = Boolean(this.sender && this.sender.endsWith("@lid"));
    this.fromMe = Boolean(msg.key.fromMe);

    this.rawMessage = msg.message;
    this.message = unwrapMessage(msg.message);
    this.interactiveResponse = extractInteractiveResponse(this.message);
    this.action = this.interactiveResponse?.id || null;
    this.actionType = this.interactiveResponse?.type || null;

    this.text =
      this.message?.conversation ||
      this.message?.extendedTextMessage?.text ||
      this.message?.imageMessage?.caption ||
      this.message?.videoMessage?.caption ||
      this.action ||
      "";

    this.command = null;
    this.args = [];
  }

  get isImage() {
    return Boolean(this.message?.imageMessage);
  }

  get isVideo() {
    return Boolean(this.message?.videoMessage);
  }

  get isAudio() {
    return Boolean(this.message?.audioMessage);
  }

  get isSticker() {
    return Boolean(this.message?.stickerMessage);
  }

  get isDocument() {
    return Boolean(this.message?.documentMessage);
  }

  get isLocation() {
    return Boolean(this.message?.locationMessage);
  }

  get location() {
    const value = this.message?.locationMessage;
    if (!value) return null;

    return {
      latitude: value.degreesLatitude,
      longitude: value.degreesLongitude,
      name: value.name || "",
      address: value.address || ""
    };
  }

  get isVN() {
    return this.isAudio && Boolean(this.message.audioMessage?.ptt);
  }

  getName(jid = this.sender) {
    if (this.store) return this.store.getName(jid);
    return String(jid || "").split("@")[0];
  }

  async getProfilePicture(jid = this.sender) {
    if (!jid) return null;
    try {
      return await this.sock.profilePictureUrl(jid, "image");
    } catch {
      return null;
    }
  }

  async downloadMedia(folder = "media") {
    const { downloadContentFromMessage } = await getBaileys();

    let type;
    let target;

    if (this.isImage) {
      type = "image";
      target = this.message.imageMessage;
    } else if (this.isVideo) {
      type = "video";
      target = this.message.videoMessage;
    } else if (this.isAudio) {
      type = "audio";
      target = this.message.audioMessage;
    } else if (this.isSticker) {
      type = "sticker";
      target = this.message.stickerMessage;
    } else if (this.isDocument) {
      type = "document";
      target = this.message.documentMessage;
    } else {
      return null;
    }

    const stream = await downloadContentFromMessage(target, type);
    const chunks = [];

    for await (const chunk of stream) chunks.push(chunk);

    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });

    const extensions = { image: "jpg", video: "mp4", audio: "mp3", sticker: "webp", document: "bin" };
    const ext = extensions[type] || "bin";
    const filePath = path.join(folder, `${Date.now()}.${ext}`);

    fs.writeFileSync(filePath, Buffer.concat(chunks));
    return filePath;
  }

  reply(text, options = {}) {
    return this.sock.sendMessage(this.chat, { text }, { quoted: this.msg, ...options });
  }

  replyButtons(text, buttons = [], footer = "", options = {}) {
    return this.sock.sendMessage(
      this.chat,
      {
        text,
        footer,
        buttons: buttons.map((b, i) => ({
          buttonId: b.id || String(i + 1),
          buttonText: { displayText: b.text },
          type: 1
        })),
        headerType: 1
      },
      { quoted: this.msg, ...options }
    );
  }

  react(emoji) {
    return this.sock.sendMessage(this.chat, {
      react: { text: emoji, key: this.msg.key }
    });
  }
}

module.exports = {
  Context,
  unwrapMessage,
  extractInteractiveResponse
};
