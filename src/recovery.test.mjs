import test from 'node:test';
import assert from 'node:assert/strict';
import { shortcut, reliable, deviated } from './recovery.js';
const routes = [10000,8000,6000].map(distance=>({distance,steps:[{},{}]}));
const list = [100,110,180].map(score=>({score,counts:{}}));
test('shorter alternative within time budget',()=>assert.equal(shortcut(routes,list),routes[1]));
test('avoid closed road',()=>assert.equal(shortcut(routes,list.map((x,i)=>i===1?{...x,counts:{closure:1}}:x)),routes[0]));
test('no viable route',()=>assert.equal(shortcut(routes,list.map(x=>({...x,counts:{closure:1}}))),undefined));
test('weak, missing and stale GPS',()=>{
 for (const a of [null,NaN,51]) assert.equal(reliable(a,0,50),false);
 assert.equal(reliable(10,16000,50),false);
 assert.equal(reliable(10,100,50),true);
});
test('ignore lateral drift',()=>{
 assert.equal(deviated(51,50,45),false);
 assert.equal(deviated(60,50,10),true);
});
