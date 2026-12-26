import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {Button, ButtonV2, AIRich, bx, Store}=require('../framework/index.js');
test('legacy exports',()=>{for(const x of [Button,ButtonV2,AIRich,Store,bx.button,bx.list])assert.equal(typeof x,'function')});
