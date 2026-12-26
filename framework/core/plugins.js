"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { WAClient } = require("./client.js");

function createBot(options = {}) {
  const folder=path.resolve(options.plugins || "./plugins");
  const prefix=options.prefix ?? ".";
  if(typeof prefix!=="string"||!prefix)throw new TypeError("prefix must be a nonempty string");
  const owners=new Set((options.owners||[]).map(s=>String(s).replace(/^\+/,"").replace(/:\d+@/,"@")).map(s=>s.includes("@")?s:s+"@s.whatsapp.net"));
  let commands=new Map(),watcher,timer;
  const client=new WAClient({...options,onSerializedMessage:async(m,conn)=>{
    if(!m.fromMe && typeof m.text==="string" && m.text.startsWith(prefix)){
      const [name,...args]=m.text.slice(prefix.length).trim().split(/\s+/);
      const plugin=commands.get(name.toLowerCase());
      if(plugin){
        const owner=owners.has(m.sender)||owners.has(m.senderPn);
        if(plugin.owner && !owner)return;
        if(plugin.group && !m.isGroup)return;
        if(plugin.private && m.isGroup)return;
        await plugin.handler(m,{conn,args,text:args.join(" "),command:name.toLowerCase(),usedPrefix:prefix,isOwner:owner});
      }
    }
    await options.onSerializedMessage?.(m,conn);
  }});
  function reloadPlugins() {
    fs.mkdirSync(folder,{recursive:true});const next=new Map();
    for(const file of fs.readdirSync(folder).filter(f=>/\.(cjs|js)$/.test(f)).sort()){
      const target=path.join(folder,file);
      if(!fs.statSync(target).isFile())continue;
      delete require.cache[require.resolve(target)];
      const mod=require(target), plugin=typeof mod==="function"?{...mod,handler:mod}:mod;
      if(typeof plugin?.handler!=="function")throw new TypeError(file+": handler missing");
      const names=Array.isArray(plugin.command)?plugin.command:[plugin.command];
      for(const name of names){
        if(typeof name!=="string"||!name.trim()||/\s/.test(name))throw new TypeError(file+": invalid command");
        const key=name.toLowerCase();
        if(next.has(key))throw new Error("Duplicate command: "+key);
        next.set(key,plugin);
      }
    }
    commands=next;return [...commands.keys()];
  }
  const connect=client.connect.bind(client),stop=client.stop.bind(client);
  client.reloadPlugins=reloadPlugins;
  client.listCommands=()=>[...commands.keys()];
  client.start=async()=>{
    reloadPlugins();
    if(options.hotReload && !watcher){
      watcher=fs.watch(folder,()=>{clearTimeout(timer);timer=setTimeout(()=>{try{reloadPlugins();}catch(e){client.emit("error",e);}},300);});
      watcher.on("error",e=>client.emit("error",e));
    }
    try{return await connect();}catch(e){watcher?.close();watcher=null;clearTimeout(timer);throw e;}
  };
  client.stop=()=>{watcher?.close();watcher=null;clearTimeout(timer);stop();};
  return client;
}
module.exports={createBot};
