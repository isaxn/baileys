/*
@author : isank dev
@linkch : https://whatsapp.com/channel/0029Vb8Fj4S1iUxiJPyKFh1U
@note : informasi update nya lewat ch
@tanggal : now
*/

"use strict";

const { Button } = require("./button.js");
const { ButtonV2 } = require("./button-v2.js");
const { Carousel } = require("./carousel.js");
const { AIRich } = require("./ai-rich.js");
const { sendLinkPreview } = require("./link-preview.js");
const { sendLivePhoto } = require("./live-photo.js");
const { sendLiveThumbnail } = require("./live-thumbnail.js");

async function button(
  client,
  jid,
  {
    title = "",
    subtitle = "",
    body = "",
    footer = "",
    thumbnail,
    media,
    buttons = [],
    contextInfo = {},
    options = {}
  } = {}
) {
  if (!Array.isArray(buttons) || !buttons.length) {
    throw new Error("buttons must be a non-empty array of { text, id }");
  }

  const builder = new ButtonV2(client)
    .setTitle(title)
    .setSubtitle(subtitle)
    .setBody(body)
    .setFooter(footer)
    .setContextInfo(contextInfo);

  if (media) {
    builder.setMedia(media);
  } else if (thumbnail) {
    builder.setThumbnail(thumbnail);
  }

  for (const item of buttons) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new TypeError("each button must be an object");
    }

    const type = String(item.type ?? "reply").toLowerCase();

    if (type === "raw") {
      builder.addRawButton(item.button ?? item.value);
      continue;
    }

    if (type !== "reply") {
      throw new Error(
        `unsupported bx.button type: ${type}; Button V2 only supports reply buttons`
      );
    }

    builder.addButton(
      item.text ?? item.displayText ?? item.display_text ?? "",
      item.id ?? item.buttonId ?? item.value
    );
  }

  return builder.send(jid, options);
}

async function list(client, jid, { title = "", body = "", footer = "", sections = [], contextInfo = {}, options = {} } = {}) {
  if (!Array.isArray(sections) || !sections.length) {
    throw new Error("sections must be a non-empty array");
  }

  const builder = new Button(client)
    .setTitle(title)
    .setBody(body)
    .setFooter(footer)
    .setContextInfo(contextInfo)
    .addSelection(title || "Menu");

  for (const section of sections) {
    builder.makeSection(section.title ?? "", section.highlight ?? "");

    for (const row of section.rows || []) {
      builder.makeRow(row.header ?? "", row.title ?? "", row.description ?? "", row.id ?? "");
    }
  }

  return builder.send(jid, options);
}

async function card(client, jid, { body = "", footer = "", cards = [], contextInfo = {}, options = {} } = {}) {
  if (!Array.isArray(cards) || cards.length < 2) {
    throw new Error("cards must have at least 2 items, use bx.button for a single card");
  }

  const buttonKinds = {
    url: (b, item) => b.addUrl(item.text, item.value, item.webview ?? false),
    call: (b, item) => b.addCall(item.text, item.value),
    copy: (b, item) => b.addCopy(item.text, item.value),
    reply: (b, item) => b.addReply(item.text, item.value ?? item.id ?? "")
  };

  const built = await Promise.all(
    cards.map(async (item) => {
      const single = new Button(client)
        .setTitle(item.title ?? "")
        .setSubtitle(item.subtitle ?? "")
        .setBody(item.body ?? "")
        .setFooter(item.footer ?? footer);

      if (item.image) single.setImage(item.image);
      if (item.video) single.setVideo(item.video);

      for (const btn of item.buttons || []) {
        (buttonKinds[btn.type] ?? buttonKinds.reply)(single, btn);
      }

      return single.toCard();
    })
  );

  return new Carousel(client).setBody(body).setFooter(footer).setContextInfo(contextInfo).addCard(built).send(jid, options);
}

function formatRichText({ title = "", text, code, table, tip } = {}) {
  const blocks = [];

  if (title) {
    if (typeof title !== "string") throw new TypeError("title must be a string");
    blocks.push(`*${title}*`);
  }

  if (text) {
    if (typeof text !== "string") throw new TypeError("text must be a string");
    blocks.push(text);
  }

  if (code) {
    if (typeof code !== "object" || code === null || Array.isArray(code)) {
      throw new TypeError("code must be an object with language and content");
    }

    const language = code.language ?? "text";
    const content = code.content ?? "";

    if (typeof language !== "string" || typeof content !== "string") {
      throw new TypeError("code.language and code.content must be strings");
    }

    blocks.push(`*Code (${language})*\n\`\`\`${content}\`\`\``);
  }

  if (table) {
    if (
      !Array.isArray(table) ||
      !table.length ||
      !table.every(
        (row) =>
          Array.isArray(row) &&
          row.length &&
          row.every((cell) => typeof cell === "string")
      )
    ) {
      throw new TypeError("table must be a non-empty nested array of strings");
    }

    const [header, ...rows] = table;
    blocks.push(
      [
        `*${header.join(" | ")}*`,
        ...rows.map((row) => row.join(" | "))
      ].join("\n")
    );
  }

  if (tip) {
    if (typeof tip !== "string") throw new TypeError("tip must be a string");
    blocks.push(`_💡 ${tip}_`);
  }

  if (!blocks.length) {
    throw new Error("bx.rich requires at least one of title, text, code, table, or tip");
  }

  return blocks.join("\n\n");
}

async function rich(
  client,
  jid,
  {
    title = "",
    text,
    code,
    table,
    tip,
    plain = false,
    options = {}
  } = {}
) {
  if (!text && !code && !table && !tip) {
    throw new Error("bx.rich requires at least one of text, code, table, or tip");
  }

  if (plain) {
    if (!client || typeof client.sendMessage !== "function") {
      throw new Error("Socket with sendMessage() is required for plain rich text");
    }

    return client.sendMessage(
      jid,
      { text: formatRichText({ title, text, code, table, tip }) },
      options
    );
  }

  if (!client || typeof client.relayMessage !== "function") {
    throw new Error("Socket with relayMessage() is required for AIRich");
  }

  const builder = new AIRich(client).setTitle(title);

  if (text) builder.addText(text);
  if (code) builder.addCode(code.language ?? "javascript", code.content ?? "");
  if (table) builder.addTable(table);
  if (tip) builder.addTip(tip);

  return builder.send(jid, options);
}

async function richText(client, jid, config = {}) {
  return rich(client, jid, { ...config, plain: true });
}

async function linkPreview(client, jid, options = {}) {
  return sendLinkPreview(client, jid, options);
}

const bx = {
  button,
  list,
  card,
  rich,
  richText,
  linkPreview,
  livePhoto: sendLivePhoto,
  liveThumbnail: sendLiveThumbnail
};

module.exports = { bx };
