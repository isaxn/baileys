"use strict";
const { Context } = require("./context.js");
const { getBaileys } = require("./baileys-loader.js");

const jid = value => String(value||"").replace(/:\d+@/,"@").replace(/@c\.us$/,"@s.whatsapp.net");
const isViewOnce = message => {
  for (let i=0; message && i<12; i++) {
    if (Object.keys(message).some(k=>/^viewOnceMessage/.test(k))) return true;
    message=message.ephemeralMessage?.message||message.documentWithCaptionMessage?.message;
  }
  return false;
};
function serializeMessage(conn, raw, {store=conn.memory||null}={}) {
  if(!raw?.key?.remoteJid || !raw.message)throw new TypeError("Invalid WhatsApp message");
  const ctx=new Context(conn,raw,{store});
  const key=raw.key, type=Object.keys(ctx.message).find(k=>k==="conversation"||k.endsWith("Message"))||"unknown";
  const content=ctx.message[type], info=content?.contextInfo||{};
  ctx.key=key;ctx.id=key.id;ctx.raw=raw;ctx.mtype=type;ctx.content=content;
  ctx.sender=jid(key.fromMe?conn.user?.id:(key.participant||raw.participant||key.remoteJid));
  ctx.senderPn=store?.resolveLid?.(ctx.sender)||(/@s\.whatsapp\.net$/.test(ctx.sender)?ctx.sender:null);
  ctx.mentions=Array.isArray(info.mentionedJid)?info.mentionedJid.map(jid):[];
  ctx.pushName=raw.pushName||"";
  ctx.quoted=info.quotedMessage&&info.stanzaId?{
    id:info.stanzaId,sender:jid(info.participant),message:info.quotedMessage,
    text:new Context(conn,{ key:{remoteJid:ctx.chat,participant:info.participant},message:info.quotedMessage},{store}).text
  }:null;
  ctx.download=async ({maxBytes=20*1024*1024}={})=>{
    if(!Number.isSafeInteger(maxBytes)||maxBytes<=0)throw new TypeError("Invalid download limit");
    if(isViewOnce(raw.message))throw new Error("View-once download is not supported by serializer");
    const {downloadMediaMessage}=await getBaileys();
    const stream=await downloadMediaMessage(raw,"stream",{});
    const chunks=[];let size=0;
    for await(const chunk of stream){size+=chunk.length;if(size>maxBytes){stream.destroy?.();throw new Error("Media exceeds download limit");}chunks.push(Buffer.from(chunk));}
    return Buffer.concat(chunks);
  };
  ctx.getGroup=async ({refresh=false}={})=>{
    if(!ctx.isGroup)return null;
    const cached=store?.getGroupMetadata?.(ctx.chat);
    if(!refresh&&cached&&Array.isArray(cached.participants))return cached;
    const group=await conn.groupMetadata(ctx.chat);
    store?.upsertGroupMetadata?.(group);return group;
  };
  ctx.getAdminInfo=async()=>{
    const group=await ctx.getGroup({refresh:true});
    if(!group)return {isAdmin:false,isBotAdmin:false};
    const ids = p=>[p.id,p.lid,p.phoneNumber].filter(Boolean).map(jid);
    const isAdmin = values=>group.participants.some(p=>ids(p).some(id=>values.includes(id))&&(p.admin==="admin"||p.admin==="superadmin"||p.isAdmin||p.isSuperAdmin));
    return {isAdmin:isAdmin([ctx.sender,ctx.senderPn]),isBotAdmin:isAdmin([jid(conn.user?.id),jid(conn.user?.lid)])};
  };
  return ctx;
}
module.exports={serializeMessage};
