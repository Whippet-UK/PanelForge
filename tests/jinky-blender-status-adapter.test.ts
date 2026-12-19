import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyBlenderStatusExecutor, validateJinkyBlenderStatusInputs } from '../server/services/jinky-blender-status-adapter.ts';
const node=(inputs:unknown)=>({id:'blender-status',capabilityId:'blender-read',operation:'inspect-status',purpose:'Inspect configured Blender executable status.',dependsOn:[],inputAssets:[],outputFormats:['status'],inputs}) as JinkyTaskPlanNode;
test('accepts only an empty read-only status input',()=>{
 assert.deepEqual(validateJinkyBlenderStatusInputs({}),{});
 assert.throws(()=>validateJinkyBlenderStatusInputs({projectId:'secret'}),/does not accept inputs/);
});
test('requires loopback and returns only bounded executable availability metadata',async()=>{
 assert.throws(()=>createJinkyBlenderStatusExecutor('https://127.0.0.1:3000'),/loopback/);
 assert.throws(()=>createJinkyBlenderStatusExecutor('http://example.com'),/loopback/);
 const calls:Array<{url:string;init?:RequestInit}>=[];
 const executor=createJinkyBlenderStatusExecutor('http://127.0.0.1:3000',async(input,init)=>{
  calls.push({url:String(input),init});
  return new Response(JSON.stringify({status:{available:true,reason:'Executable found; runtime compatibility is not yet verified.'},executablePath:'C:/private/blender.exe'}),{status:200});
 });
 const progress:string[]=[];
 const result=await executor(node({}),{dependencyResults:new Map(),onProgress:message=>progress.push(message)}) as any;
 assert.equal(calls[0].url,'http://127.0.0.1:3000/api/jinky/blender/status');
 assert.equal(calls[0].init?.method,'GET');
 assert.equal(calls[0].init?.cache,'no-store');
 assert.deepEqual(result.status,{available:true,reason:'Executable found; runtime compatibility is not yet verified.'});
 assert.equal(JSON.stringify(result).includes('C:/private'),false);
 assert.equal(progress.length,2);
});
test('reports configured Blender absence and rejects unsafe response fields',async()=>{
 const unavailable=createJinkyBlenderStatusExecutor('http://127.0.0.1:3000',async()=>new Response(JSON.stringify({status:{available:false,reason:'Configured Blender executable was not found.'}}),{status:200}));
 const result=await unavailable(node({}),{dependencyResults:new Map(),onProgress:()=>undefined}) as any;
 assert.equal(result.status.available,false);
 const unsafe=createJinkyBlenderStatusExecutor('http://127.0.0.1:3000',async()=>new Response(JSON.stringify({status:{available:true,reason:'ok',executablePath:'C:/secret'}}),{status:200}));
 await assert.rejects(unsafe(node({}),{dependencyResults:new Map(),onProgress:()=>undefined}),/unsafe status metadata/);
 const large=createJinkyBlenderStatusExecutor('http://127.0.0.1:3000',async()=>new Response(' '.repeat(16*1024+1),{status:200}));
 await assert.rejects(large(node({}),{dependencyResults:new Map(),onProgress:()=>undefined}),/exceeded the inspection limit/);
});
test('rejects pre-dispatch cancellation',async()=>{
 const executor=createJinkyBlenderStatusExecutor('http://127.0.0.1:3000',async()=>{throw new Error('must not dispatch');});
 const controller=new AbortController();controller.abort();
 await assert.rejects(executor(node({}),{dependencyResults:new Map(),onProgress:()=>undefined,signal:controller.signal}),/cancelled before dispatch/);
});
