'use strict';
const { WAClient } = require('./core/client.js');
async function createClient(options = {}) {
  const client = new WAClient(options);
  if (options.onMessage) client.on('messages.upsert', data => { const sock=client.sock; Promise.resolve().then(() => { if(sock && sock===client.sock) return options.onMessage(data,sock); }).catch(error=>client.emit("error",error)); });
  if (options.onConnection) client.on('connection.update', update => Promise.resolve().then(()=>options.onConnection(update)).catch(error=>client.emit('error',error)));
  await client.connect();
  return client;
}
module.exports = { createClient };
