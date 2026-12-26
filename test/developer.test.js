import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {MemorySync,Store}=require("../framework/core/store.js");
const {MessageQueue}=require("../framework/core/queue.js");
const {createProtoInspector}=require("../framework/core/proto-inspector.js");
const {serializeMessage}=require("../framework/core/serializer.js");
const {attachMessageHelpers}=require("../framework/message/smart.js");
const sample=(id,jid="123@s.whatsapp.net",text="hello")=>({key:{remoteJid:jid,id},message:{conversation:text}});
const emit=(ev,...m)=>ev.emit("messages.upsert",{messages:m,type:"notify"});
test("MemorySync binds, detaches, updates, dedupes and evicts",()=>{
  const s=new Store({maxMessagesPerChat:2,maxMessages:3,cleanupInterval:0,ttlMs:0});
  const a=new EventEmitter(),b=new EventEmitter();s.bind(a);emit(a,sample("1"),sample("2"),sample("3"));
  assert.equal(s.loadMessage("123@s.whatsapp.net","1"),null);
  emit(a,sample("4","456@s.whatsapp.net"),sample("5","789@s.whatsapp.net"));
  assert.equal(s.stats().messages,3);
  s.bind(b);emit(a,sample("stale"));assert.equal(s.stats().messages,3);
  emit(b,sample("6"));b.emit("messages.update",[{key:sample("6").key,update:{status:4}}]);
  assert.equal(s.loadMessage("123@s.whatsapp.net","6").status,4);
  b.emit("messages.delete",{keys:[sample("6").key]});assert.equal(s.loadMessage("123@s.whatsapp.net","6"),null);
  s.stop();assert.equal(b.listenerCount("messages.upsert"),0);
});
test("TTL, byte limits, runtime configure, metadata filters and LID",()=>{
  const s=new MemorySync({ttlMs:50,maxMessageBytes:300,maxBytes:600,history:"metadata"});
  s.upsertMessage(sample("old"),Date.now()-100);s.upsertMessage(sample("big",undefined,"x".repeat(1000)));
  s.ingestHistory({messages:[sample("history")],contacts:[{id:"c",name:"Contact"}],lidPnMappings:[{lid:"10@lid",pn:"123@s.whatsapp.net"}]});
  assert.equal(s.stats().messages,0);assert.equal(s.getName("c"),"Contact");assert.equal(s.resolveLid("10:1@lid"),"123@s.whatsapp.net");
  s.upsertMessage(sample("now"));assert.equal(s.stats().messages,1);
  s.configure({messages:false});assert.equal(s.stats().messages,0);
  s.configure({enabled:false});assert.equal(s.stats().contacts,0);assert.equal(s.resolveLid("10@lid"),null);
});
test("snapshot opt-in message bytes, restore bounds and corrupt file protection",()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"isaxn-test-"));const file=path.join(dir,"memory.json");
  try{
    const s=new MemorySync({file,persistMessages:true,ttlMs:0});s.upsertMessage({...sample("one"),payload:new Uint8Array([1,2,3]),number:3n});
    assert.equal(s.writeToFile(),true);
    const restored=new MemorySync({file,persistMessages:true,ttlMs:0});assert.equal(restored.readFromFile(),true);
    assert.deepEqual([...restored.loadMessage("123@s.whatsapp.net","one").payload],[1,2,3]);assert.equal(restored.loadMessage("123@s.whatsapp.net","one").number,3n);
    restored.configure({persistMessages:false});restored.writeToFile();assert.equal(JSON.parse(fs.readFileSync(file)).messages.length,0);
    fs.writeFileSync(file,"broken");assert.equal(restored.readFromFile(),false);assert.equal(restored.writeToFile(),false);assert.equal(fs.readFileSync(file,"utf8"),"broken");
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test("history orders timestamps and respects TTL; view-once is not cached",()=>{
  const s=new MemorySync({history:"recent",ttlMs:10000,maxMessagesPerChat:2});
  const now=Math.floor(Date.now()/1000);
  s.ingestHistory({messages:[{...sample("newest"),messageTimestamp:now},{...sample("expired"),messageTimestamp:now-60},{...sample("older"),messageTimestamp:now-2},{...sample("middle"),messageTimestamp:now-1}]});
  assert.equal(s.stats().messages,2);assert.equal(s.loadMessage("123@s.whatsapp.net","older"),null);
  s.upsertMessage({...sample("once"),message:{ephemeralMessage:{message:{viewOnceMessageV2:{message:{imageMessage:{}}}}}}});
  assert.equal(s.loadMessage("123@s.whatsapp.net","once"),null);
});
test("queue serializes per-chat, dedupes and enforces pending cap",async()=>{
  const q=new MessageQueue({maxPending:2});let release;const gate=new Promise(r=>release=r),order=[];
  const a=q.submit("chat","1",async()=>{order.push(1);await gate;order.push(2);});
  const b=q.submit("chat","2",()=>order.push(3));
  assert.equal(await q.submit("chat","2",()=>order.push(9)),false);
  assert.equal(await q.submit("other","3",()=>order.push(9)),false);
  release();await Promise.all([a,b]);assert.deepEqual(order,[1,2,3]);assert.deepEqual(q.stats(),{pending:0,activeChats:0,done:2,dropped:1,duplicates:1,errors:0});
});
test("Proto Inspector indexes and compares nested mock codec fields",()=>{
  function A(){} A.prototype.text="";A.encode=()=>{};A.decode=()=>{};
  function B(){} B.prototype.text="";B.prototype.newField=0;B.encode=()=>{};B.decode=()=>{};
  A.Nested=A; B.Extra=A;
  const p=createProtoInspector({Message:A},{Message:B,Other:A});
  assert.equal(p.inspect("Message").provider,"native");assert.deepEqual(p.compare("Message").onlyWa,["newField"]);
  assert.equal(p.has("Other","wa"),true);assert.ok(p.search("Message").length>0);assert.ok(p.compare().onlyWa.includes("Other"));assert.ok(p.compare().onlyWa.includes("Message.Extra"));
});
test("serializer handles interactive response, quotes, and helper methods",async()=>{
  const sent=[];const conn={user:{id:"111:1@s.whatsapp.net"},sendMessage:async(...args)=>sent.push(args)};
  const raw={key:{id:"r",remoteJid:"123@s.whatsapp.net"},message:{interactiveResponseMessage:{nativeFlowResponseMessage:{paramsJson:'{"id":".ping"}'},contextInfo:{stanzaId:"q",participant:"111@s.whatsapp.net",quotedMessage:{conversation:"quoted"},mentionedJid:["111@s.whatsapp.net"]}}}};
  const m=serializeMessage(conn,raw);assert.equal(m.text,".ping");assert.equal(m.quoted.text,"quoted");assert.deepEqual(m.mentions,["111@s.whatsapp.net"]);await m.reply("pong");await m.react("👍");assert.equal(sent.length,2);
  const self=serializeMessage(conn,{...sample("self"),key:{...sample("self").key,fromMe:true}});
  assert.equal(self.sender,"111@s.whatsapp.net");
});
test("smart helpers attach aliases and validate native poll payload",async()=>{
  let payload;const conn={sendMessage:async(jid,content)=>{payload=content;}};
  attachMessageHelpers(conn);assert.equal(typeof conn.sendButton,"function");assert.equal(typeof conn.bx.rich,"function");
  await conn.sendPoll("test",{name:"Vote",values:["A","B"]});assert.equal(payload.poll.selectableCount,1);
  assert.throws(()=>conn.sendPoll("test",{name:"Vote",values:["A","A"]}),/Invalid poll/);
});
test("client glue and plugin loader with local socket and logger mocks",async()=>{
  const Module=require("node:module"), oldLoad=Module._load;
  const loader=require("../framework/core/baileys-loader.js"), oldGet=loader.getBaileys;
  const sockets=[],configs=[],received=[];
  loader.getBaileys=async()=>({
    DEFAULT_CONNECTION_CONFIG:{version:[2,3000,1]},
    useMultiFileAuthState:async()=>({state:{creds:{registered:true},keys:{}},saveCreds:()=>{}}),
    makeCacheableSignalKeyStore:k=>k,DisconnectReason:{loggedOut:401},
    makeWASocket(config){configs.push(config);const s={ev:new EventEmitter(),user:{id:"1@s.whatsapp.net"},authState:{creds:{registered:true}},end(){},sendMessage:async()=>{}};sockets.push(s);return s;}
  });
  Module._load=function(name,...args){if(name==="pino")return ()=>({error(){}});return oldLoad.call(this,name,...args);};
  let WAClient,createBot;
  try {({WAClient}=require("../framework/core/client.js"));({createBot}=require("../framework/core/plugins.js"));}finally {Module._load=oldLoad;loader.getBaileys=oldGet;}
  const client=new WAClient({memory:{ttlMs:0},onSerializedMessage:async(m)=>received.push(m.text)});
  try{
    const sock=await client.connect();
    assert.equal(client.diagnostics().connected,false);
    sock.ev.emit("connection.update",{connection:"open"});
    assert.equal(client.diagnostics().connected,true);
    emit(sock.ev,sample("m"));
    await new Promise(r=>setImmediate(r));
    assert.deepEqual(received,["hello"]);
    assert.deepEqual(await configs[0].getMessage(sample("m").key),{conversation:"hello"});
    assert.equal(sock.memory,client.memory);
    sock.ev.emit("connection.update",{connection:"close",lastDisconnect:{error:{statusCode:401}}});
    assert.equal(client.diagnostics().connected,false);emit(sock.ev,sample("stale"));
    assert.equal(client.memory.stats().messages,1);
  }finally{client.stop();}
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),"isaxn-plugins-"));const bot=createBot({plugins:folder});
  try{
    fs.writeFileSync(path.join(folder,"ping.cjs"),'module.exports={command:["ping"],handler:async()=>{}}');
    assert.deepEqual(bot.reloadPlugins(),["ping"]);
    fs.writeFileSync(path.join(folder,"duplicate.cjs"),'module.exports={command:["ping"],handler:async()=>{}}');
    assert.throws(()=>bot.reloadPlugins(),/Duplicate command/);
    assert.deepEqual(bot.listCommands(),["ping"]);
  }finally{bot.stop();fs.rmSync(folder,{recursive:true,force:true});}
});
