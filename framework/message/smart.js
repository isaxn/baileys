"use strict";
const { bx } = require("./quick.js");
const { bind } = require("./link-preview.js");
function attachMessageHelpers(conn) {
  bind(conn);
  conn.bx=Object.fromEntries(Object.entries(bx).map(([k,fn])=>[k,(...args)=>fn(conn,...args)]));
  const aliases={sendButton:"button",sendList:"list",sendCarousel:"card",sendAIRich:"rich",sendLivePhoto:"livePhoto",sendLiveThumbnail:"liveThumbnail"};
  for(const [name,method] of Object.entries(aliases))if(typeof conn[name]!=="function")conn[name]=(jid,config={})=>conn.bx[method](jid,{...config,body:config.body??config.text??""});
  if (typeof conn.sendPoll!=="function") conn.sendPoll=(jid,{name,values,selectableCount=1},options={})=>{
    if(typeof name!=="string"||!name.trim()||!Array.isArray(values)||values.length<2||!values.every(x=>typeof x==="string"&&x.trim())||new Set(values).size!==values.length||!Number.isInteger(selectableCount)||selectableCount<1||selectableCount>values.length) throw new TypeError("Invalid poll");
    return conn.sendMessage(jid,{poll:{name,values,selectableCount}},options);
  };
  return conn;
}
module.exports={attachMessageHelpers};
