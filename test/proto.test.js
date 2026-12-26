import test from 'node:test';
import assert from 'node:assert/strict';
import {proto,nativeProto,waProto,getProto,mergeProto} from '../WAProto/index.js';
test('native priority and fallback',()=>{assert.equal(proto.Message,nativeProto.Message); for(const k of Object.keys(waProto)) if(!(k in nativeProto)) assert.equal(proto[k],waProto[k]); assert.equal(getProto('Message','wa'),waProto.Message); assert.equal(getProto('Message'),nativeProto.Message);});
test('WA codec roundtrip',()=>{const m=waProto.Message.fromObject({conversation:'hello'}); assert.equal(waProto.Message.decode(waProto.Message.encode(m).finish()).conversation,'hello');});
test('merge does not overwrite',()=>{assert.equal(mergeProto({A:1},{A:2,B:3}).A,1);});
