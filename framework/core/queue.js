"use strict";
class MessageQueue {
  constructor({maxPending=100, dedupeTtlMs=300000, maxSeen=5000}={}) {
    for(const [k,v] of Object.entries({maxPending,dedupeTtlMs,maxSeen}))if(!Number.isSafeInteger(v)||v<1)throw new TypeError("Invalid "+k);
    Object.assign(this,{maxPending,dedupeTtlMs,maxSeen,pending:0,done:0,dropped:0,duplicates:0,errors:0});
    this.chats=new Map();this.seen=new Map();this.closed=false;
  }
  submit(chat,id,task) {
    if(this.closed)return Promise.resolve(false);
    const now=Date.now(),key=JSON.stringify([chat,id]);
    for(const [k,t] of this.seen){if(t>now-this.dedupeTtlMs)break;this.seen.delete(k);}
    if(this.seen.has(key)){this.duplicates++;return Promise.resolve(false);}
    if(this.pending>=this.maxPending){this.dropped++;return Promise.resolve(false);}
    this.seen.set(key,now);while(this.seen.size>this.maxSeen)this.seen.delete(this.seen.keys().next().value);
    this.pending++;
    const prev=this.chats.get(chat)||Promise.resolve();
    const job=prev.catch(()=>{}).then(async()=>{
      if(this.closed)return false;
      try{await task();this.done++;return true;}catch(error){this.errors++;throw error;}
    });
    this.chats.set(chat,job);
    return job.finally(()=>{this.pending--;if(this.chats.get(chat)===job)this.chats.delete(chat);});
  }
  stats(){return {pending:this.pending,activeChats:this.chats.size,done:this.done,dropped:this.dropped,duplicates:this.duplicates,errors:this.errors};}
  stop(){this.closed=true;this.seen.clear();}
}
module.exports={MessageQueue};
