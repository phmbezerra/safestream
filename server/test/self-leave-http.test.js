import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { createStore } from '../src/core.js';

async function fixture(t, options={}) {
  const app=createApp(options);
  const sockets=[];
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base=`http://127.0.0.1:${app.server.address().port}`;
  t.after(async()=>{
    for(const ws of sockets) ws.terminate();
    for(const ws of app.wss.clients) ws.terminate();
    for(const ws of app.mediaWss.clients) ws.terminate();
    await new Promise(resolve=>app.wss.close(resolve));
    await new Promise(resolve=>app.mediaWss.close(resolve));
    await new Promise(resolve=>app.server.close(resolve));
  });
  async function api(method, route, secret=null, body) {
    const response=await fetch(base+route, {
      method,
      headers:{
        ...(secret?{Authorization:'Bearer '+secret}:{}),
        ...(body!==undefined?{'Content-Type':'application/json'}:{})
      },
      ...(body!==undefined?{body:JSON.stringify(body)}:{})
    });
    return {status:response.status,data:await response.json()};
  }
  async function session(label){
    const response=await api('POST','/api/sessions',null,{label});
    assert.equal(response.status,201);
    return response.data.secret;
  }
  async function join(room,owner,viewer){
    const invite=await api('POST',`/api/rooms/${room}/invites`,owner);
    assert.equal(invite.status,201);
    const response=await api('POST',`/api/rooms/${room}/join`,viewer,{invite:invite.data.invite});
    assert.equal(response.status,200);
  }
  async function connect(endpoint,room,secret){
    const ws=new WebSocket(base.replace('http://','ws://')+'/'+endpoint,
      {origin:'http://localhost:5173'});
    sockets.push(ws);
    await once(ws,'open');
    ws.send(JSON.stringify({type:'auth',roomId:room,token:secret}));
    const [raw]=await once(ws,'message');
    assert.equal(JSON.parse(String(raw)).type,'ready');
    return ws;
  }
  return {app,api,session,join,connect,base};
}

test('T-16B1: viewer self-leaves without owner consent; others and prior reports remain',async t=>{
  const {api,session,join}=await fixture(t);
  const alice=await session('Alice');
  const bob=await session('Bob');
  const carol=await session('Carol');
  const outsider=await session('Outsider');
  const room=(await api('POST','/api/rooms',alice)).data.roomId;
  await join(room,alice,bob);
  await join(room,alice,carol);
  const report=await api('POST',`/api/rooms/${room}/reports`,bob,{category:'privacy'});
  assert.equal(report.status,201);
  const leave=`/api/rooms/${room}/leave`;
  assert.equal((await api('POST',leave)).status,401);
  assert.equal((await api('POST',leave,outsider)).status,403);
  assert.equal((await api('POST',leave,alice)).status,403);
  assert.equal((await api('POST',leave,bob,{targetUserId:'A'.repeat(32)})).status,400);
  const left=await api('POST',leave,bob);
  assert.equal(left.status,200);
  assert.deepEqual(left.data,{left:true,roomId:room});
  assert.equal((await api('GET',`/api/rooms/${room}`,bob)).status,403);
  assert.equal((await api('POST',`/api/rooms/${room}/reports`,bob,{category:'privacy'})).status,403);
  assert.equal((await api('GET',`/api/reports/${report.data.id}`,bob)).status,200);
  assert.equal((await api('POST',leave,bob)).status,403);
  const remaining=await api('GET',`/api/rooms/${room}`,alice);
  assert.equal(remaining.status,200);
  assert.deepEqual(remaining.data.members.map(x=>x.label).sort(),['Alice','Carol']);
  assert.equal((await api('GET',`/api/rooms/${room}`,carol)).status,200);
  assert.equal((await api('POST',`/api/rooms/${room}/emergency-stop`,alice)).status,200);
  assert.equal((await api('POST',leave,bob)).status,404);
});

test('T-16B1: signaling and legacy gateway close self-leaver; remaining clients stay authorized',
  {timeout:10000},async t=>{
  const {api,session,join,connect}=await fixture(t);
  const alice=await session('Alice');
  const bob=await session('Bob');
  const carol=await session('Carol');
  const room=(await api('POST','/api/rooms',alice)).data.roomId;
  await join(room,alice,bob);await join(room,alice,carol);
  const aliceWs=await connect('signal',room,alice);
  const carolWs=await connect('signal',room,carol);
  const bobWs=await connect('signal',room,bob);
  const bobMedia=await connect('media',room,bob);
  const closedSignal=once(bobWs,'close');
  const closedMedia=once(bobMedia,'close');
  assert.equal((await api('POST',`/api/rooms/${room}/leave`,bob)).status,200);
  assert.equal((await closedSignal)[0],4003);
  assert.equal((await closedMedia)[0],4003);
  assert.equal(aliceWs.readyState,WebSocket.OPEN);
  assert.equal(carolWs.readyState,WebSocket.OPEN);
  assert.equal((await api('GET',`/api/rooms/${room}`,carol)).status,200);
  // Authorization is removed server-side, independent of an old client cooperating.
  assert.equal((await api('GET',`/api/rooms/${room}`,bob)).status,403);
});

test('T-16B1: persistence failure returns 503 and still revokes live access',
  {timeout:10000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'safestream-t16b1-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const stateFile=path.join(dir,'state.json');
  const {api,session,join}=await fixture(t,{stateFile});
  const alice=await session('Alice');
  const bob=await session('Bob');
  const room=(await api('POST','/api/rooms',alice)).data.roomId;
  await join(room,alice,bob);
  const backup=stateFile+'.bak';
  fs.renameSync(stateFile,backup);
  fs.mkdirSync(stateFile);
  try {
    const response=await api('POST',`/api/rooms/${room}/leave`,bob);
    assert.equal(response.status,503);
    assert.match(response.data.error,/not persisted/i);
    assert.equal((await api('GET',`/api/rooms/${room}`,bob)).status,403);
    assert.equal((await api('GET',`/api/rooms/${room}`,alice)).status,200);
  } finally {
    fs.rmdirSync(stateFile);
    fs.renameSync(backup,stateFile);
  }
  const oldSnapshot=JSON.parse(fs.readFileSync(stateFile,'utf8'));
  assert.ok(oldSnapshot.rooms[0].members.some(m=>m.label==='Bob'));
  // T-14 fail-closed restart policy prevents old room grants from being resurrected.
  assert.equal(createStore({stateFile}).rooms.size,0);
});

test('T-16B1: room stopped while leave body is pending cannot authorize leave',
  {timeout:10000},async t=>{
  const {api,session,join,base}=await fixture(t);
  const alice=await session('Alice');
  const bob=await session('Bob');
  const room=(await api('POST','/api/rooms',alice)).data.roomId;
  await join(room,alice,bob);
  const reply=new Promise((resolve,reject)=>{
    const req=http.request(base+`/api/rooms/${room}/leave`,{
      method:'POST',headers:{Authorization:'Bearer '+bob,'Content-Type':'application/json'}
    },res=>{
      let data='';res.on('data',chunk=>{data+=chunk});
      res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(data)}));
    });
    req.on('error',reject);
    req.flushHeaders();
    req.write('{');
    // Finish the body only after the owner stops the room.
    api('POST',`/api/rooms/${room}/emergency-stop`,alice)
      .then(stop=>{
        assert.equal(stop.status,200);
        req.end('}');
      }).catch(error=>{req.destroy(error)});
  });
  assert.equal((await reply).status,404);
});
