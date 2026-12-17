# PanelForge Exact Code Change Archive — v1.6.127

Date: 2026-12-17 UTC
Purpose: Exact complete snapshots of every created or modified project file for the AudioDeck stages 21.3–21.7 implementation batch.

The changelog and archive are self-referential record files and are intentionally not embedded. Their own updates are described in the changelog and delivery log.


## FILE: audiodeck-engine-adapters.ts

~~~text
import type { VoiceEngineDescriptor } from './src/types/unifiedAudioDeck.ts';

export interface AudioDeckSpeechRequest { text: string; voice: string; language: string; speed?: number; }
export interface AudioDeckSpeechAdapter {
  id: string;
  inspect(): Promise<VoiceEngineDescriptor>;
  synthesize(request: AudioDeckSpeechRequest): Promise<Buffer>;
}

const LICENSE_WARNING = 'Unverified: the exact Kokoro model weights and voice-pack files have not been audited. Do not assume commercial-use or redistribution permission.';
function localBaseUrl(): string {
  const configured = (process.env.AUDIODECK_KOKORO_SIDECAR_URL || 'http://127.0.0.1:8081').trim();
  let url: URL;
  try { url = new URL(configured); } catch { throw new Error('AudioDeck Kokoro sidecar URL is invalid.'); }
  if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw new Error('AudioDeck speech adapters are restricted to loopback HTTP.');
  return url.origin;
}

class KokoroCpuAdapter implements AudioDeckSpeechAdapter {
  id = 'kokoro-onnx-cpu';
  async inspect(): Promise<VoiceEngineDescriptor> {
    const checkedAt = new Date().toISOString();
    const base: VoiceEngineDescriptor = { id:this.id,name:'Kokoro ONNX (CPU)',version:null,device:'cpu',resourceClass:'cpu',supports:['tts','voice-selection','language-selection','pronunciation-overrides'],languages:[],voices:[],licenseStatus:'unverified',licenseWarning:LICENSE_WARNING,checkedAt,status:'offline' };
    try {
      const response = await fetch(localBaseUrl()+'/health',{cache:'no-store',signal:AbortSignal.timeout(2500)});
      if(!response.ok)return {...base,status:'error',error:'The local voice sidecar returned HTTP '+response.status+'.'};
      const health=await response.json() as {ttsReady?:boolean;kokoroInstalled?:boolean;modelExists?:boolean;voicesExists?:boolean;availableVoices?:unknown[];lang?:string;error?:string};
      const voices=Array.isArray(health.availableVoices)?health.availableVoices.filter((voice):voice is string=>typeof voice==='string'):[];
      const languageMap:Record<string,string>={bf:'en-gb',bm:'en-gb',af:'en-us',am:'en-us',ef:'es',em:'es',ff:'fr-fr',hf:'hi',hm:'hi',if:'it',im:'it',jf:'ja',jm:'ja',pf:'pt-br',pm:'pt-br',zf:'cmn',zm:'cmn'};
      const languages=[...new Set(voices.map(voice=>languageMap[voice.slice(0,2)]).filter((value):value is string=>Boolean(value)))];
      if(health.ttsReady)return {...base,status:'ready',voices,languages:languages.length?languages:(typeof health.lang==='string'?[health.lang]:[])};
      if(health.kokoroInstalled===false)return {...base,status:'missing-dependencies',error:health.error||'Kokoro ONNX or NumPy is not installed in the configured Python environment.'};
      if(health.modelExists===false||health.voicesExists===false)return {...base,status:'missing-model',error:health.error||'The Kokoro model or voice pack is missing.'};
      return {...base,status:'error',voices,languages,error:health.error||'Kokoro reports that speech generation is not ready.'};
    }catch(error){return {...base,status:'offline',error:error instanceof Error?error.message:'The local voice sidecar is unavailable.'};}
  }
  async synthesize(request:AudioDeckSpeechRequest):Promise<Buffer>{
    const response=await fetch(localBaseUrl()+'/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:request.text,voice:request.voice,lang:request.language,speed:request.speed??1.0}),signal:AbortSignal.timeout(180000)});
    if(!response.ok)throw new Error('Kokoro returned HTTP '+response.status+': '+(await response.text()).slice(0,400));
    return Buffer.from(await response.arrayBuffer());
  }
}

const adapters:Record<string,AudioDeckSpeechAdapter>={'kokoro-onnx-cpu':new KokoroCpuAdapter()};
export function getAudioDeckSpeechAdapter(engineId:string):AudioDeckSpeechAdapter{
  const adapter=adapters[engineId];
  if(!adapter)throw new Error('AudioDeck speech engine adapter is not installed: '+engineId);
  return adapter;
}
export async function inspectAudioDeckSpeechAdapters():Promise<VoiceEngineDescriptor[]>{
  return Promise.all(Object.values(adapters).map(adapter=>adapter.inspect()));
}

~~~


## FILE: audiodeck-resource-manager.ts

~~~text
let queueTail: Promise<void> = Promise.resolve();
let queuedCount = 0;
let activeTask: string | null = null;
let activeSince: string | null = null;

/** Serialises AudioDeck CPU-heavy generation and export work. Telemetry is real scheduler state, not estimated progress. */
export function enqueueAudioDeckTask<T>(label: string, task: () => Promise<T>): Promise<T> {
  queuedCount += 1;
  const run = async (): Promise<T> => {
    queuedCount = Math.max(0, queuedCount - 1);
    activeTask = label;
    activeSince = new Date().toISOString();
    try { return await task(); }
    finally { activeTask = null; activeSince = null; }
  };
  const result = queueTail.then(run, run);
  queueTail = result.then(() => undefined, () => undefined);
  return result;
}

export function getAudioDeckSchedulerStatus() {
  return { activeTask, activeSince, queuedTasks: queuedCount, concurrency: 1, policy: 'serial-cpu-work' as const };
}

~~~


## FILE: audiodeck-export-services.ts

~~~text
import type { Express, Request } from 'express';
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { enqueueAudioDeckTask } from './audiodeck-resource-manager.ts';
import type { UnifiedAudioDeckProject, UnifiedAudioDeckTimelineTrack } from './src/types/unifiedAudioDeck.ts';

export interface AudioDeckExportServicesDeps { isLocalRequest: (req: Request) => boolean; }
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR || path.join(rootDir,'storage','unified-audio-deck','projects'));
const exportRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_EXPORT_DIR || path.join(rootDir,'storage','unified-audio-deck','exports'));
const jobRoot = () => path.join(exportRoot(),'jobs');
type ExportKind = 'master-wav' | 'master-mp3' | 'master-flac' | 'track-wav' | 'clip-wav' | 'project-bundle';
type ExportState = 'queued' | 'running' | 'completed' | 'failed';
interface ExportJob { id:string; projectId:string; kind:ExportKind; trackId?:string; clipId?:string; state:ExportState; createdAt:string; startedAt?:string; finishedAt?:string; progressMs?:number; fileName?:string; filePath?:string; sizeBytes?:number; asset?:{assetId:string;version:number}; error?:string; events:Array<{id:string;timestamp:string;severity:'info'|'warning'|'error'|'success';stage:string;message:string;details?:string}>; }
function safeId(value:string):boolean{return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
async function readProject(id:string):Promise<UnifiedAudioDeckProject>{if(!safeId(id))throw new Error('Invalid AudioDeck project ID.');const root=projectRoot();const file=path.join(root,id+'.json');const real=await fs.promises.realpath(file);if(real!==file)throw new Error('Project file resolved outside its managed directory.');const project=JSON.parse(await fs.promises.readFile(real,'utf8')) as UnifiedAudioDeckProject;if(project.id!==id||project.schemaVersion!==1)throw new Error('AudioDeck project schema is unsupported.');return project;}
async function saveJob(job:ExportJob):Promise<void>{await fs.promises.mkdir(jobRoot(),{recursive:true});const file=path.join(jobRoot(),job.id+'.json');const temp=file+'.'+crypto.randomUUID()+'.tmp';await fs.promises.writeFile(temp,JSON.stringify(job,null,2)+'\n',{flag:'wx'});await fs.promises.rename(temp,file);}
async function loadJob(id:string):Promise<ExportJob|null>{if(!safeId(id))return null;try{return JSON.parse(await fs.promises.readFile(path.join(jobRoot(),id+'.json'),'utf8')) as ExportJob;}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}}
function publicJob(job:ExportJob){const {filePath:_filePath,...value}=job;return value;}
function gainLinear(db:number):string{return String(Math.pow(10,db/20));}
async function runFfmpeg(args:string[],job:ExportJob):Promise<void>{await new Promise<void>((resolve,reject)=>{const binary=(process.env.FFMPEG_BIN||'').trim()||'ffmpeg';const child=spawn(binary,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='';let lastProgress=0;child.stderr.on('data',chunk=>{stderr=(stderr+String(chunk)).slice(-6000);});let stdout='';child.stdout.on('data',chunk=>{stdout+=String(chunk);const lines=stdout.split(/\r?\n/);stdout=lines.pop()||'';for(const line of lines){if(line.startsWith('out_time_ms=')){const value=Number(line.slice(12));if(Number.isFinite(value)&&value>lastProgress){lastProgress=value;job.progressMs=Math.floor(value/1000);void saveJob(job);}}}});child.on('error',error=>reject(new Error('FFmpeg could not be started: '+error.message)));child.on('close',code=>code===0?resolve():reject(new Error('FFmpeg export failed with exit code '+code+'. '+stderr.slice(-1800))));});}
function activeTracks(tracks:UnifiedAudioDeckTimelineTrack[]):UnifiedAudioDeckTimelineTrack[]{const solo=tracks.some(track=>track.solo&&!track.muted);return tracks.filter(track=>!track.muted&&(!solo||track.solo)).filter(track=>track.clips.length>0);}
async function exportMaster(project:UnifiedAudioDeckProject,job:ExportJob):Promise<string>{
  let tracks=activeTracks(project.timeline.tracks);if(job.kind==='track-wav'||job.kind==='clip-wav'){const selected=project.timeline.tracks.find(track=>track.id===job.trackId);if(!selected)throw new Error('The selected timeline track no longer exists.');tracks=[selected];}let clips=tracks.flatMap(track=>track.clips.map(clip=>({track,clip})));if(job.kind==='clip-wav'){clips=clips.filter(item=>item.clip.id===job.clipId).map(item=>({...item,clip:{...item.clip,startMs:0}}));if(!clips.length)throw new Error('The selected timeline clip no longer exists.');}if(!clips.length)throw new Error('Add at least one audible timeline clip before exporting a master.');
  const outDir=path.join(exportRoot(),project.id);await fs.promises.mkdir(outDir,{recursive:true});const format=job.kind==='master-mp3'?'mp3':job.kind==='master-flac'?'flac':'wav';const suffix=job.kind==='track-wav'?'track':job.kind==='clip-wav'?'clip':'master';const output=path.join(outDir,job.id+'-'+suffix+'.'+format);
  const args:string[]=['-y','-hide_banner','-loglevel','warning','-progress','pipe:1'];const filter:string[]=[];
  for(let i=0;i<clips.length;i++){const item=clips[i];const resolved=await resolveCreativeAssetFile(item.clip.asset.assetId,item.clip.asset.version);args.push('-i',resolved.filePath);const sourceIn=(item.clip.sourceInMs??0)/1000;const sourceOut=item.clip.sourceOutMs===undefined?'':':end='+String(item.clip.sourceOutMs/1000);const duration=item.clip.sourceOutMs===undefined?0:(item.clip.sourceOutMs-(item.clip.sourceInMs??0))/1000;const fadeIn=Math.min(duration||((item.clip.fadeInMs??0)/1000),(item.clip.fadeInMs??0)/1000);const fadeOut=Math.min(duration,(item.clip.fadeOutMs??0)/1000);let chain='['+i+':a]atrim=start='+sourceIn+sourceOut+',asetpts=PTS-STARTPTS,volume='+gainLinear((item.track.gainDb??0)+(item.clip.gainDb??0));if(fadeIn>0)chain+=',afade=t=in:st=0:d='+fadeIn;if(fadeOut>0&&duration>0)chain+=',afade=t=out:st='+Math.max(0,duration-fadeOut)+':d='+fadeOut;chain+=',adelay='+item.clip.startMs+':all=1[a'+i+']';filter.push(chain);}
  const labels=clips.map((_,i)=>'[a'+i+']').join('');filter.push(labels+'amix=inputs='+clips.length+':duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.98[out]');
  args.push('-filter_complex',filter.join(';'),'-map','[out]');if(format==='mp3')args.push('-c:a','libmp3lame','-q:a','2','-f','mp3');else if(format==='flac')args.push('-c:a','flac','-compression_level','5','-f','flac');else args.push('-c:a','pcm_s16le','-f','wav');args.push(output);
  job.events.push({id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'info',stage:'mix',message:'FFmpeg is mixing the exact-version timeline assets into a PCM WAV master.'});await saveJob(job);await runFfmpeg(args,job);return output;
}
const crcTable=(()=>{const table:number[]=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}return table;})();
function crc32Buffer(buffer:Buffer):number{let crc=0xffffffff;for(const byte of buffer)crc=crcTable[(crc^byte)&0xff]^(crc>>>8);return (crc^0xffffffff)>>>0;}
async function crc32File(file:string):Promise<number>{let crc=0xffffffff;for await(const chunk of fs.createReadStream(file)){for(const byte of chunk as Buffer)crc=crcTable[(crc^byte)&0xff]^(crc>>>8);}return (crc^0xffffffff)>>>0;}
async function writeChunk(stream:fs.WriteStream,buffer:Buffer):Promise<void>{if(!stream.write(buffer))await new Promise<void>((resolve,reject)=>{stream.once('drain',resolve);stream.once('error',reject);});}
async function zipBundle(project:UnifiedAudioDeckProject,output:string):Promise<void>{
  const refs=new Map<string,{assetId:string;version:number}>();const add=(ref:any)=>{if(ref&&typeof ref.assetId==='string'&&Number.isSafeInteger(ref.version))refs.set(ref.assetId+'@'+ref.version,{assetId:ref.assetId,version:ref.version});};
  for(const ref of project.assets)add(ref);for(const speaker of project.speakers||[])for(const ref of speaker.referenceAssets||[])add(ref);for(const track of project.timeline?.tracks||[])for(const clip of track.clips||[])add(clip.asset);for(const job of project.generationJobs||[])add(job.outputAsset);
  const entries:Array<{name:string;buffer?:Buffer;filePath?:string;size:number;crc:number;offset:number}>=[{name:'project.json',buffer:Buffer.from(JSON.stringify(project,null,2)+'\n'),size:0,crc:0,offset:0}];entries[0].size=entries[0].buffer!.length;entries[0].crc=crc32Buffer(entries[0].buffer!);
  const manifest:Array<Record<string,unknown>>=[];
  for(const ref of refs.values()){const resolved=await resolveCreativeAssetFile(ref.assetId,ref.version);const ext=path.extname(resolved.record.originalFileName)||'.bin';const entryName='assets/'+ref.assetId+'-v'+ref.version+ext;manifest.push({assetId:ref.assetId,version:ref.version,name:resolved.record.name,originalFileName:resolved.record.originalFileName,mediaFamily:resolved.record.mediaFamily,mimeType:resolved.record.mimeType,extension:resolved.record.extension,technical:resolved.record.technical,licensing:resolved.record.licensing,entryName});entries.push({name:entryName,filePath:resolved.filePath,size:resolved.record.sizeBytes,crc:await crc32File(resolved.filePath),offset:0});}
  const manifestBuffer=Buffer.from(JSON.stringify({schemaVersion:1,assets:manifest},null,2)+'\n');entries.splice(1,0,{name:'assets-manifest.json',buffer:manifestBuffer,size:manifestBuffer.length,crc:crc32Buffer(manifestBuffer),offset:0});
  if(entries.length>65535||entries.some(entry=>entry.size>0xffffffff)||entries.reduce((sum,entry)=>sum+entry.size,0)>512*1024*1024)throw new Error('Portable project bundles are limited to 512 MB and classic ZIP file sizes.');
  const out=fs.createWriteStream(output,{flags:'wx'});let streamError:Error|null=null;out.on('error',error=>{streamError=error;});let offset=0;const central:Buffer[]=[];
  for(const entry of entries){const name=Buffer.from(entry.name,'utf8');entry.offset=offset;const header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(0,6);header.writeUInt16LE(0,8);header.writeUInt32LE(entry.crc,14);header.writeUInt32LE(entry.size,18);header.writeUInt32LE(entry.size,22);header.writeUInt16LE(name.length,26);header.writeUInt16LE(0,28);await writeChunk(out,header);await writeChunk(out,name);offset+=header.length+name.length;
    if(entry.buffer){await writeChunk(out,entry.buffer);offset+=entry.buffer.length;}else if(entry.filePath){for await(const chunk of fs.createReadStream(entry.filePath)){const data=chunk as Buffer;await writeChunk(out,data);offset+=data.length;}}
    const dir=Buffer.alloc(46);dir.writeUInt32LE(0x02014b50,0);dir.writeUInt16LE(20,4);dir.writeUInt16LE(20,6);dir.writeUInt16LE(0,8);dir.writeUInt16LE(0,10);dir.writeUInt32LE(entry.crc,16);dir.writeUInt32LE(entry.size,20);dir.writeUInt32LE(entry.size,24);dir.writeUInt16LE(name.length,28);dir.writeUInt16LE(0,30);dir.writeUInt16LE(0,32);dir.writeUInt16LE(0,34);dir.writeUInt16LE(0,36);dir.writeUInt32LE(0,38);dir.writeUInt32LE(entry.offset,42);central.push(Buffer.concat([dir,name]));
  }
  const centralOffset=offset;for(const part of central){await writeChunk(out,part);offset+=part.length;}const centralSize=offset-centralOffset;const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(0,4);end.writeUInt16LE(0,6);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(centralOffset,16);end.writeUInt16LE(0,20);await writeChunk(out,end);await new Promise<void>((resolve,reject)=>{out.once('error',reject);out.end(()=>streamError?reject(streamError):resolve());});
}
async function runJob(job:ExportJob):Promise<void>{
  try{job.state='running';job.startedAt=new Date().toISOString();job.events.push({id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'info',stage:'preflight',message:'Checking project references and export destination.'});await saveJob(job);
    const project=await readProject(job.projectId);const dir=path.join(exportRoot(),project.id);await fs.promises.mkdir(dir,{recursive:true});
    const output=job.kind==='project-bundle'?path.join(dir,job.id+'-project.zip'):await exportMaster(project,job);
    if(job.kind==='project-bundle'){await fs.promises.rm(output,{force:true});job.events.push({id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'info',stage:'bundle',message:'Packaging the editable project and exact referenced media versions.'});await saveJob(job);await zipBundle(project,output);}
    const stat=await fs.promises.stat(output);if(!stat.isFile()||stat.size<=0)throw new Error('Export output was empty or missing.');
    const sourceRefs=new Map<string,{assetId:string;version:number}>();for(const ref of project.assets||[])sourceRefs.set(ref.assetId+'@'+ref.version,ref);for(const track of project.timeline.tracks||[])for(const clip of track.clips||[])sourceRefs.set(clip.asset.assetId+'@'+clip.asset.version,clip.asset);for(const speaker of project.speakers||[])for(const ref of speaker.referenceAssets||[])sourceRefs.set(ref.assetId+'@'+ref.version,ref);for(const job of project.generationJobs||[])if(job.outputAsset)sourceRefs.set(job.outputAsset.assetId+'@'+job.outputAsset.version,job.outputAsset);const sourceRecords=await Promise.all([...sourceRefs.values()].map(ref=>resolveCreativeAssetFile(ref.assetId,ref.version)));const licenseStatus=sourceRecords.some(item=>item.record.licensing?.status==='non-commercial-only')?'non-commercial-only':sourceRecords.length>0&&sourceRecords.every(item=>item.record.licensing?.status==='reviewed')?'reviewed':'unverified';const licenseWarning=licenseStatus==='non-commercial-only'?'At least one source asset is marked non-commercial-only; this export inherits that restriction.':licenseStatus==='unverified'?'One or more source assets have unverified rights; do not assume commercial-use or redistribution permission.':undefined;const asset=await registerCreativeAssetFile(output,exportRoot(),{name:project.name+(job.kind==='project-bundle'?' — Portable Project Bundle':' — '+job.kind.replace('master-','Master ').replace('-wav',' WAV').replace('-mp3',' MP3').replace('-flac',' FLAC')),mediaFamily:job.kind==='project-bundle'?'document':'audio',origin:'derived',source:{studio:'unified-audio-deck',projectId:project.id,jobId:job.id,operation:job.kind},licensing:{status:licenseStatus,warning:licenseWarning}});
    job.filePath=output;job.fileName=path.basename(output);job.sizeBytes=stat.size;job.asset={assetId:asset.assetId,version:asset.version};job.assetLicenseStatus=asset.licensing?.status??'unverified';job.assetLicenseWarning=asset.licensing?.warning;job.state='completed';job.finishedAt=new Date().toISOString();job.events.push({id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'success',stage:'complete',message:'Export completed, verified and registered as a shared creative asset.'});await saveJob(job);
  }catch(error){job.state='failed';job.finishedAt=new Date().toISOString();job.error=error instanceof Error?error.message:'AudioDeck export failed.';job.events.push({id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'error',stage:'failed',message:'Export failed.',details:job.error});await saveJob(job).catch(()=>undefined);}
}
export function registerAudioDeckExportServices(app:Express,deps:AudioDeckExportServicesDeps):void{
  app.get('/api/unified-audio-deck/export-capabilities', async (req,res) => { if(!deps.isLocalRequest(req)) return res.status(403).json({error:'AudioDeck export capabilities are available only on this PC.'}); const binary=(process.env.FFMPEG_BIN||'').trim()||'ffmpeg'; try { const encoders=await new Promise<string>((resolve,reject)=>{ const child=spawn(binary,['-hide_banner','-encoders'],{windowsHide:true,stdio:['ignore','pipe','pipe']}); let output=''; let errors=''; child.stdout.on('data',chunk=>output+=String(chunk)); child.stderr.on('data',chunk=>errors+=String(chunk)); child.on('error',reject); child.on('close',code=>code===0?resolve(output+'\n'+errors):reject(new Error(errors||'FFmpeg encoder inventory failed.'))); }); return res.json({ffmpegAvailable:true,wav:true,mp3:encoders.includes('libmp3lame'),flac:/\sflac\s/.test(encoders),checkedAt:new Date().toISOString()}); } catch(error) { return res.json({ffmpegAvailable:false,wav:false,mp3:false,flac:false,error:error instanceof Error?error.message:'FFmpeg is unavailable.',checkedAt:new Date().toISOString()}); } });
  app.post('/api/unified-audio-deck/projects/:id/export', async (req,res) => { if(!deps.isLocalRequest(req)) return res.status(403).json({error:'AudioDeck export is available only on this PC.'}); try { const project=await readProject(req.params.id); const kind=req.body?.kind as ExportKind; if(!['master-wav','master-mp3','master-flac','track-wav','clip-wav','project-bundle'].includes(kind)) return res.status(400).json({error:'Choose a supported audio master or Portable Project Bundle.'}); if(kind==='track-wav'||kind==='clip-wav'){const selected=project.timeline.tracks.find(track=>track.id===req.body?.trackId);if(!selected)return res.status(404).json({error:'The selected timeline track was not found.'});if(kind==='track-wav'&&!selected.clips.length)return res.status(409).json({error:'The selected track has no clips to export.'});if(kind==='clip-wav'&&!selected.clips.some(clip=>clip.id===req.body?.clipId))return res.status(404).json({error:'The selected timeline clip was not found.'});} const job:ExportJob={id:crypto.randomUUID(),projectId:project.id,kind,trackId:typeof req.body?.trackId==='string'?req.body.trackId:undefined,clipId:typeof req.body?.clipId==='string'?req.body.clipId:undefined,state:'queued',createdAt:new Date().toISOString(),events:[{id:crypto.randomUUID(),timestamp:new Date().toISOString(),severity:'info',stage:'queued',message:'Export job queued.'}]}; await saveJob(job); void enqueueAudioDeckTask('Export · '+kind,()=>runJob(job)).catch(()=>undefined); return res.status(202).json({job:publicJob(job)}); } catch(error) { return res.status(503).json({error:error instanceof Error?error.message:'AudioDeck export could not be queued.'}); } });
  app.get('/api/unified-audio-deck/projects/:id/exports',async(req,res)=>{if(!deps.isLocalRequest(req))return res.status(403).json({error:'AudioDeck export history is available only on this PC.'});try{const project=await readProject(req.params.id);await fs.promises.mkdir(jobRoot(),{recursive:true});const jobs:ExportJob[]=[];for(const name of await fs.promises.readdir(jobRoot())){if(!name.endsWith('.json'))continue;const job=await loadJob(name.slice(0,-5));if(job?.projectId===project.id)jobs.push(job);}jobs.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));res.setHeader('Cache-Control','no-store');return res.json({jobs:jobs.map(publicJob)});}catch(error){return res.status(503).json({error:error instanceof Error?error.message:'AudioDeck export history could not be read.'});}});
  app.get('/api/unified-audio-deck/exports/:jobId',async(req,res)=>{if(!deps.isLocalRequest(req))return res.status(403).json({error:'AudioDeck export status is available only on this PC.'});try{const job=await loadJob(req.params.jobId);if(!job)return res.status(404).json({error:'AudioDeck export job was not found.'});res.setHeader('Cache-Control','no-store');return res.json({job:publicJob(job)});}catch(error){return res.status(503).json({error:error instanceof Error?error.message:'Export status could not be read.'});}});
  app.get('/api/unified-audio-deck/exports/:jobId/download',async(req,res)=>{if(!deps.isLocalRequest(req))return res.status(403).json({error:'AudioDeck export download is available only on this PC.'});try{const job=await loadJob(req.params.jobId);if(!job||job.state!=='completed'||!job.filePath||!job.fileName)return res.status(404).json({error:'Completed export file was not found.'});const real=await fs.promises.realpath(job.filePath);if(!real.startsWith(path.resolve(exportRoot())+path.sep))return res.status(403).json({error:'Export path is outside managed storage.'});return res.download(real,job.fileName);}catch(error){return res.status(503).json({error:error instanceof Error?error.message:'Export download failed.'});}});
  void (async () => {
    try {
      await fs.promises.mkdir(jobRoot(), { recursive: true });
      for (const name of await fs.promises.readdir(jobRoot())) {
        if (!name.endsWith('.json')) continue;
        const job = await loadJob(name.slice(0, -5));
        if (!job || (job.state !== 'queued' && job.state !== 'running')) continue;
        job.state = 'queued'; job.filePath = undefined; job.fileName = undefined; job.sizeBytes = undefined;
        job.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'warning', stage: 'recovery', message: 'Export recovered after application restart and queued again.' });
        await saveJob(job);
        void enqueueAudioDeckTask('Recovered export · ' + job.kind, () => runJob(job)).catch(() => undefined);
      }
    } catch { /* export recovery must not block application startup */ }
  })();

}
~~~


## FILE: src/components/unifiedAudioDeck/AudioTimelineTransport.tsx

~~~text
import { useEffect, useRef, useState } from 'react';
import type { UnifiedAudioDeckTimelineTrack } from '../../types/unifiedAudioDeck';

interface Props { tracks: UnifiedAudioDeckTimelineTrack[]; }

export function AudioTimelineTransport({ tracks }: Props) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const contextRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const timerRef = useRef<number | null>(null);

  const stop = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    for (const source of sourcesRef.current) { try { source.stop(); } catch { /* source may already have ended */ } }
    sourcesRef.current = [];
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== 'closed') void context.close();
    setPlaying(false);
    setLoading(false);
  };

  const play = async () => {
    stop();
    setError('');
    setLoading(true);
    try {
      const soloExists = tracks.some(track => track.solo && !track.muted);
      const active = tracks.filter(track => !track.muted && (!soloExists || track.solo));
      const clips = active.flatMap(track => track.clips.map(clip => ({ track, clip })));
      if (!clips.length) throw new Error('There are no audible timeline clips to preview.');
      let totalBytes = 0;
      const decoded: Array<{ track: UnifiedAudioDeckTimelineTrack; clip: (typeof clips)[number]['clip']; buffer: AudioBuffer }> = [];
      const bufferCache = new Map<string, AudioBuffer>();
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      for (const item of clips) {
        const cacheKey = item.clip.asset.assetId + '@' + item.clip.asset.version;
        let buffer = bufferCache.get(cacheKey);
        if (!buffer) {
          const url = '/api/creative-assets/' + encodeURIComponent(item.clip.asset.assetId) + '/' + item.clip.asset.version + '/content';
          const response = await fetch(url, { cache: 'no-store' });
          if (!response.ok) throw new Error('Could not load timeline asset ' + item.clip.asset.assetId + ' v' + item.clip.asset.version + '.');
          const bytes = await response.arrayBuffer();
          totalBytes += bytes.byteLength;
          if (totalBytes > 40 * 1024 * 1024) throw new Error('Preview is limited to 40 MB of unique source audio at a time to protect system memory. Export can process longer projects separately.');
          buffer = await context.decodeAudioData(bytes);
          bufferCache.set(cacheKey, buffer);
        }
        decoded.push({ ...item, buffer });
      }
      const startAt = context.currentTime + 0.12;
      let endAt = startAt;
      for (const item of decoded) {
        const sourceIn = Math.max(0, (item.clip.sourceInMs ?? 0) / 1000);
        const sourceOut = item.clip.sourceOutMs === undefined ? item.buffer.duration : Math.min(item.buffer.duration, item.clip.sourceOutMs / 1000);
        const duration = sourceOut - sourceIn;
        if (duration <= 0) continue;
        const scheduledStart = startAt + item.clip.startMs / 1000;
        const scheduledEnd = scheduledStart + duration;
        const source = context.createBufferSource();
        const gain = context.createGain();
        const trackGain = Math.pow(10, (item.track.gainDb ?? 0) / 20);
        const clipGain = Math.pow(10, (item.clip.gainDb ?? 0) / 20);
        const targetGain = trackGain * clipGain;
        const fadeIn = Math.min(duration, Math.max(0, (item.clip.fadeInMs ?? 0) / 1000));
        const fadeOut = Math.min(duration, Math.max(0, (item.clip.fadeOutMs ?? 0) / 1000));
        source.buffer = item.buffer;
        source.connect(gain);
        gain.connect(context.destination);
        gain.gain.setValueAtTime(fadeIn > 0 ? 0 : targetGain, scheduledStart);
        if (fadeIn > 0) gain.gain.linearRampToValueAtTime(targetGain, scheduledStart + fadeIn);
        if (fadeOut > 0) {
          const fadeOutStart = Math.max(scheduledStart + fadeIn, scheduledEnd - fadeOut);
          gain.gain.setValueAtTime(targetGain, fadeOutStart);
          gain.gain.linearRampToValueAtTime(0, scheduledEnd);
        }
        source.start(scheduledStart, sourceIn, duration);
        sourcesRef.current.push(source);
        endAt = Math.max(endAt, scheduledEnd);
      }
      setLoading(false);
      setPlaying(true);
      timerRef.current = window.setTimeout(stop, Math.max(0, (endAt - context.currentTime) * 1000) + 250);
    } catch (cause) {
      stop();
      setError(cause instanceof Error ? cause.message : 'Timeline preview failed.');
    }
  };

  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current); for (const source of sourcesRef.current) { try { source.stop(); } catch { /* source may already have ended */ } } const context = contextRef.current; if (context && context.state !== 'closed') void context.close(); }, []);

  return <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#090D13] p-3">
    <button className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 disabled:opacity-40" disabled={loading || !tracks.some(track => track.clips.length)} onClick={() => void play()}>{loading ? 'Preparing preview…' : 'Play timeline mix'}</button>
    <button className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 disabled:opacity-40" disabled={!playing && !loading} onClick={stop}>Stop</button>
    <span className="text-[10px] text-slate-500">{loading ? 'Loading and decoding source audio locally…' : playing ? 'Playing scheduled tracks with track/clip gain and fades.' : 'Preview plays overlapping tracks together; solo and mute are respected.'}</span>
    {error && <p role="alert" className="w-full text-[11px] text-red-300">{error}</p>}
  </div>;
}

~~~


## FILE: src/components/unifiedAudioDeck/AudioWaveform.tsx

~~~text
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';

interface Props { src: string; label: string; onDurationMs?: (durationMs: number) => void; }

export function AudioWaveform({ src, label, onDurationMs }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [message, setMessage] = useState('Reading audio waveform…');

  useEffect(() => {
    let cancelled = false;
    let context: AudioContext | null = null;
    const load = async () => {
      setPeaks([]);
      setMessage('Reading audio waveform…');
      try {
        const response = await fetch(src, { cache: 'no-store' });
        if (!response.ok) throw new Error('Audio preview is unavailable.');
        const declared = Number(response.headers.get('content-length') || 0);
        if (declared > 30 * 1024 * 1024) { setMessage('Waveform preview skipped for this large audio file; use the player controls.'); return; }
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength > 30 * 1024 * 1024) { setMessage('Waveform preview skipped for this large audio file; use the player controls.'); return; }
        context = new AudioContext();
        const decoded = await context.decodeAudioData(bytes);
        if (cancelled) return;
        const channel = decoded.getChannelData(0);
        const count = 96;
        const values: number[] = [];
        const step = Math.max(1, Math.floor(channel.length / count));
        for (let bin = 0; bin < count; bin++) {
          const from = bin * step;
          const to = Math.min(channel.length, from + step);
          let peak = 0;
          for (let index = from; index < to; index += 1) peak = Math.max(peak, Math.abs(channel[index]));
          values.push(peak);
        }
        setPeaks(values);
        setDuration(decoded.duration);
        setMessage('');
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : 'Waveform could not be decoded in this browser.');
      } finally {
        if (context && context.state !== 'closed') await context.close().catch(() => undefined);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [src]);

  const seek = (event: MouseEvent<HTMLButtonElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    audio.currentTime = ratio * duration;
  };

  return <div className="space-y-1">
    <button type="button" className="flex h-12 w-full items-center justify-center gap-px overflow-hidden rounded border border-slate-800 bg-[#090D13] px-2" aria-label={'Seek waveform for ' + label} title="Click the waveform to seek" onClick={seek}>
      {peaks.length ? peaks.map((peak, index) => <span key={index} className="min-w-0 flex-1 rounded-sm bg-cyan-500/70" style={{ height: Math.max(3, peak * 100) + '%' }} />) : <span className="text-[10px] text-slate-500">{message || 'Waveform ready'}</span>}
    </button>
    <audio ref={audioRef} controls preload="none" className="w-full" src={src} onLoadedMetadata={event=>{setDuration(event.currentTarget.duration);onDurationMs?.(Math.round(event.currentTarget.duration*1000));}}/>
  </div>;
}

~~~


## FILE: unified-audio-deck-services.ts

~~~text
import express, { type Express, type Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { UnifiedAudioDeckProject, UnifiedAudioProductionType } from './src/types/unifiedAudioDeck.ts';
import { getCreativeAssetRecord, registerCreativeAssetFile } from './creative-asset-services.ts';
import { enqueueAudioDeckTask } from './audiodeck-resource-manager.ts';
import { getAudioDeckSpeechAdapter } from './audiodeck-engine-adapters.ts';

export interface UnifiedAudioDeckServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_SCHEMA_VERSION = 1;
const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>([
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
]);

function projectsRoot(): string {
  return path.resolve(process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'projects'));
}

function isProjectId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function ensureProjectsRoot(): Promise<string> {
  await fs.promises.mkdir(projectsRoot(), { recursive: true });
  return fs.promises.realpath(projectsRoot());
}

function projectPath(root: string, id: string): string {
  if (!isProjectId(id)) throw new Error('Invalid AudioDeck project ID.');
  const target = path.resolve(root, `${id}.json`);
  if (path.dirname(target) !== root) throw new Error('Invalid AudioDeck project path.');
  return target;
}

async function readProject(root: string, id: string): Promise<UnifiedAudioDeckProject | null> {
  try {
    const file = projectPath(root, id);
    const realFile = await fs.promises.realpath(file);
    if (realFile !== file) throw new Error('Project file resolved outside its managed location.');
    const parsed = JSON.parse(await fs.promises.readFile(realFile, 'utf8')) as UnifiedAudioDeckProject;
    if (!parsed || parsed.id !== id || parsed.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      throw new Error('AudioDeck project schema is invalid or unsupported; the original file was preserved.');
    }
    return { ...parsed, scriptRows: Array.isArray(parsed.scriptRows) ? parsed.scriptRows : [], generationJobs: Array.isArray(parsed.generationJobs) ? parsed.generationJobs : [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

const projectLocks = new Map<string, Promise<void>>();
async function withProjectLock<T>(id: string, action: () => Promise<T>): Promise<T> {
  const previous = projectLocks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => current);
  projectLocks.set(id, tail);
  await previous;
  try { return await action(); }
  finally { release(); if (projectLocks.get(id) === tail) projectLocks.delete(id); }
}

async function writeProjectUnsafe(root: string, project: UnifiedAudioDeckProject): Promise<void> {
  const target = projectPath(root, project.id);
  const temporary = path.join(root, `.${project.id}.${crypto.randomUUID()}.tmp`);
  const backup = `${target}.bak`;
  try { await fs.promises.copyFile(target, backup); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  await fs.promises.writeFile(temporary, JSON.stringify(project, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try { await fs.promises.rename(temporary, target); }
  catch (error) { await fs.promises.rm(temporary, { force: true }).catch(() => undefined); throw error; }
}

async function writeProject(root: string, project: UnifiedAudioDeckProject, preserveLatestJobs = false): Promise<void> {
  await withProjectLock(project.id, async () => {
    const latest = preserveLatestJobs ? await readProject(root, project.id) : null;
    const safeProject = latest ? { ...project, generationJobs: latest.generationJobs } : project;
    await writeProjectUnsafe(root, safeProject);
  });
}

const outputRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'outputs'));
const workRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_WORK_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'work'));
async function mutateStoredProject(id: string, mutate: (project: UnifiedAudioDeckProject) => void): Promise<UnifiedAudioDeckProject> {
  return withProjectLock(id, async () => {
    const root = await ensureProjectsRoot(); const project = await readProject(root, id);
    if (!project) throw new Error('AudioDeck project was not found.');
    mutate(project); project.updatedAt = new Date().toISOString(); await writeProjectUnsafe(root, project); return project;
  });
}
function splitForSpeech(value: string, limit = 600): string[] {
  const words = value.split(/\s+/).map(word => word.trim()).filter(Boolean); const result: string[] = []; let current = '';
  for (const word of words) { if (current && current.length + word.length + 1 > limit) { result.push(current); current = ''; }
    if (word.length > limit) { if (current) { result.push(current); current = ''; } for (let i = 0; i < word.length; i += limit) result.push(word.slice(i, i + limit)); }
    else current = current ? current + ' ' + word : word; }
  if (current) result.push(current); return result;
}
function readWav(buffer: Buffer): { channels: number; rate: number; bits: number; data: Buffer } {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Voice engine did not return a WAV file.');
  let offset = 12, format = 0, channels = 0, rate = 0, bits = 0; let data: Buffer | undefined;
  while (offset + 8 <= buffer.length) { const id = buffer.toString('ascii', offset, offset + 4); const size = buffer.readUInt32LE(offset + 4); const start = offset + 8; const end = start + size; if (end > buffer.length) throw new Error('Voice engine returned a truncated WAV file.');
    if (id === 'fmt ' && size >= 16) { format = buffer.readUInt16LE(start); channels = buffer.readUInt16LE(start + 2); rate = buffer.readUInt32LE(start + 4); bits = buffer.readUInt16LE(start + 14); }
    if (id === 'data') data = buffer.subarray(start, end); offset = end + (size % 2); }
  if (format !== 1 || !channels || !rate || !bits || !data) throw new Error('AudioDeck currently requires uncompressed PCM WAV from the voice engine.');
  return { channels, rate, bits, data };
}
function makeWav(format: { channels: number; rate: number; bits: number }, data: Buffer): Buffer {
  const header = Buffer.alloc(44); header.write('RIFF',0); header.writeUInt32LE(36 + data.length,4); header.write('WAVE',8); header.write('fmt ',12); header.writeUInt32LE(16,16); header.writeUInt16LE(1,20); header.writeUInt16LE(format.channels,22); header.writeUInt32LE(format.rate,24); header.writeUInt32LE(format.rate * format.channels * format.bits / 8,28); header.writeUInt16LE(format.channels * format.bits / 8,32); header.writeUInt16LE(format.bits,34); header.write('data',36); header.writeUInt32LE(data.length,40); return Buffer.concat([header,data]);
}
async function runSpeechJob(projectId: string, jobId: string): Promise<void> {
  try {
    const root = await ensureProjectsRoot(); const project = await readProject(root, projectId); if (!project) throw new Error('AudioDeck project was not found.');
    const job = project.generationJobs.find(item => item.id === jobId); if (!job || job.state === 'completed') return;
    const row = project.scriptRows.find(item => item.id === job.scriptRowId);
    const speaker = project.speakers.find(item => item.id === row?.speakerId);
    const input = job.generationInput;
    const sourceText = input?.text ?? row?.text ?? '';
    if (!sourceText.trim()) throw new Error('The script row is missing or empty.');
    let speech = sourceText;
    for (const [word, spoken] of Object.entries(input?.pronunciationOverrides ?? row?.pronunciationOverrides ?? {})) {
      if (!word.trim() || !spoken.trim()) continue;
      let rebuilt = ''; let remaining = speech; const needle = word.toLocaleLowerCase();
      while (remaining.length) { const index = remaining.toLocaleLowerCase().indexOf(needle); if (index < 0) { rebuilt += remaining; break; } rebuilt += remaining.slice(0, index) + spoken; remaining = remaining.slice(index + word.length); }
      speech = rebuilt;
    }
    const chunks = splitForSpeech(speech); if (!chunks.length) throw new Error('No speakable text was found.');
    const adapter = getAudioDeckSpeechAdapter(job.engineId || 'kokoro-onnx-cpu'); const work = path.join(workRoot(), projectId, jobId); await fs.promises.mkdir(work, { recursive: true });
    await mutateStoredProject(projectId, stored => { const target = stored.generationJobs.find(item => item.id === jobId); if (target) { target.state = 'running'; target.startedAt ||= new Date().toISOString(); target.totalChunks = chunks.length; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'synthesis', message: 'Local CPU speech synthesis started.' }); } });
    const parts: Array<{ channels: number; rate: number; bits: number; data: Buffer }> = [];
    for (let index = 0; index < chunks.length; index++) {
      const partPath = path.join(work, 'chunk-' + String(index + 1).padStart(4, '0') + '.wav'); let bytes: Buffer; let parsed: ReturnType<typeof readWav> | undefined;
      try { bytes = await fs.promises.readFile(partPath); parsed = readWav(bytes); }
      catch {
        await fs.promises.rm(partPath, { force: true });
        bytes = await adapter.synthesize({ text: chunks[index], voice: input?.voiceId || speaker?.voiceProfileId || process.env.KOKORO_VOICE || 'bf_emma', language: input?.language || row?.language || speaker?.language || process.env.KOKORO_LANG || 'en-gb', speed: 1.0 });
        parsed = readWav(bytes); if (!parsed.data.length) throw new Error('Kokoro returned an empty audio chunk.');
        await fs.promises.writeFile(partPath, bytes, { flag: 'wx' });
      }
      parts.push(parsed); await mutateStoredProject(projectId, stored => { const target = stored.generationJobs.find(item => item.id === jobId); if (target) { target.completedChunks = index + 1; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'synthesis', message: 'Completed speech chunk ' + (index + 1) + ' of ' + chunks.length + '; checkpoint saved locally.' }); } });
    }
    const first = parts[0]; if (parts.some(part => part.channels !== first.channels || part.rate !== first.rate || part.bits !== first.bits)) throw new Error('Audio chunks have incompatible PCM formats.');
    let pcm = Buffer.concat(parts.map(part => part.data)); const pauseAfterMs = job.generationInput?.pauseAfterMs ?? row?.pauseAfterMs ?? 0; if (pauseAfterMs) pcm = Buffer.concat([pcm, Buffer.alloc(Math.floor(first.rate * pauseAfterMs / 1000) * first.channels * first.bits / 8)]);
    const baseOut = outputRoot(); const projectOut = path.join(baseOut, projectId); await fs.promises.mkdir(projectOut, { recursive: true });
    const finalPath = path.join(projectOut, job.takeId + '.wav'); let existingOutput = false; try { readWav(await fs.promises.readFile(finalPath)); existingOutput = true; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; } if (!existingOutput) { const tempPath = finalPath + '.' + crypto.randomUUID() + '.tmp'; await fs.promises.writeFile(tempPath, makeWav(first, pcm), { flag: 'wx' }); await fs.promises.rename(tempPath, finalPath); }
    const asset = await registerCreativeAssetFile(finalPath, baseOut, { name: project.name + ' — ' + (job.generationInput?.speakerName || speaker?.name || 'Narration') + ' — Take ' + job.takeId.slice(0,8), mediaFamily: 'audio', origin: 'generated', source: { studio: 'unified-audio-deck', projectId, jobId, takeId: job.takeId, operation: 'kokoro-speech-generation' }, technical: { sampleRateHz: first.rate, channels: first.channels, bitDepth: first.bits, codec: 'pcm_s16le', durationMs: Math.round(pcm.length / (first.rate * first.channels * first.bits / 8) * 1000) }, licensing: { status: 'unverified', engineId: 'kokoro-onnx-cpu', warning: 'Exact model and voice-pack rights have not been audited; do not assume commercial-use or redistribution permission.' } });
    await mutateStoredProject(projectId, stored => { const target = stored.generationJobs.find(item => item.id === jobId); if (target) { target.state = 'completed'; target.finishedAt = new Date().toISOString(); target.outputAsset = { assetId: asset.assetId, version: asset.version }; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'success', stage: 'complete', message: 'Take completed and registered as a shared creative asset.' }); } if (!stored.assets.some(ref => ref.assetId === asset.assetId && ref.version === asset.version)) stored.assets.push({ assetId: asset.assetId, version: asset.version }); });
  } catch (error) { const message = error instanceof Error ? error.message : 'Speech generation failed.'; await mutateStoredProject(projectId, stored => { const target = stored.generationJobs.find(item => item.id === jobId); if (target && target.state !== 'completed') { target.state = 'failed'; target.finishedAt = new Date().toISOString(); target.error = message; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'error', stage: 'failed', message: 'Generation failed; completed chunk files were retained.', details: message }); } }).catch(() => undefined); }
}
function enqueueSpeechJob(projectId: string, jobId: string): void { void enqueueAudioDeckTask('Speech generation · ' + jobId.slice(0, 8), () => runSpeechJob(projectId, jobId)).catch(() => undefined); }

async function validateProjectAssetReferences(project: Record<string, any>): Promise<string | null> {
  const references: Array<{ reference: unknown; expectedMedia?: string[]; sourceOutMs?: number }> = [];
  if (Array.isArray(project.assets)) references.push(...project.assets.map(reference => ({ reference })));
  if (Array.isArray(project.speakers)) {
    for (const speaker of project.speakers) if (Array.isArray(speaker?.referenceAssets)) references.push(...speaker.referenceAssets.map((reference: unknown) => ({ reference })));
  }
  for (const track of Array.isArray(project.timeline?.tracks) ? project.timeline.tracks : []) {
    for (const clip of Array.isArray(track?.clips) ? track.clips : []) if (clip?.asset !== undefined) references.push({ reference: clip.asset, expectedMedia: ['audio', 'music'], sourceOutMs: clip.sourceOutMs });
  }
  for (const item of references) {
    const reference = item.reference as any;
    if (!reference || typeof reference !== 'object' || typeof reference.assetId !== 'string'
      || !Number.isSafeInteger(reference.version) || reference.version < 1) return 'Project contains an invalid shared asset reference.';
    const resolved = await getCreativeAssetRecord(reference.assetId, reference.version);
    if (!resolved) return `Referenced creative asset ${reference.assetId} v${reference.version} was not found; no project changes were saved.`;
    if (item.expectedMedia && !item.expectedMedia.includes(resolved.mediaFamily)) return 'Timeline clips can reference audio or music assets only.';
    if (item.sourceOutMs !== undefined && resolved.technical?.durationMs !== undefined && item.sourceOutMs > resolved.technical.durationMs) return 'A timeline clip source-out point exceeds the registered audio duration.';
  }
  return null;
}

function validateTimelineStructure(project: Record<string, any>): string | null {
  const tracks = Array.isArray(project.timeline?.tracks) ? project.timeline.tracks : [];
  if (tracks.length > 200) return 'A project can contain at most 200 timeline tracks.';
  const trackIds = new Set<string>(); const clipIds = new Set<string>(); let totalClips = 0;
  const roles = new Set(['narration', 'dialogue', 'music', 'ambience', 'effects', 'other']);
  for (const track of tracks) {
    if (!track || typeof track.id !== 'string' || !track.id.trim() || trackIds.has(track.id)) return 'Timeline track IDs must be present and unique.';
    trackIds.add(track.id);
    if (typeof track.name !== 'string' || !track.name.trim() || track.name.length > 120 || !roles.has(track.role)) return 'Timeline tracks need a valid name and supported role.';
    if (!Array.isArray(track.clips) || track.clips.length > 5000) return 'Timeline track clips are invalid or exceed the supported limit.';
    totalClips += track.clips.length; if (totalClips > 20000) return 'A project can contain at most 20,000 timeline clips.';
    if (['muted','solo','locked'].some(key => track[key] !== undefined && typeof track[key] !== 'boolean')) return 'Timeline track mute, solo and lock values must be boolean.';
    if (track.gainDb !== undefined && (!Number.isFinite(track.gainDb) || track.gainDb < -60 || track.gainDb > 12)) return 'Track gain must be between -60 dB and +12 dB.';
    for (const clip of track.clips) {
      if (!clip || typeof clip.id !== 'string' || !clip.id.trim() || clipIds.has(clip.id)) return 'Timeline clip IDs must be present and unique.';
      clipIds.add(clip.id);
      if (!Number.isSafeInteger(clip.startMs) || clip.startMs < 0) return 'Timeline clip positions must be non-negative whole milliseconds.';
      if (clip.sourceInMs !== undefined && (!Number.isSafeInteger(clip.sourceInMs) || clip.sourceInMs < 0)) return 'Clip source-in points must be non-negative whole milliseconds.';
      if (clip.sourceOutMs !== undefined && (!Number.isSafeInteger(clip.sourceOutMs) || clip.sourceOutMs < 1 || (clip.sourceInMs ?? 0) >= clip.sourceOutMs)) return 'Clip source-out must be after its source-in point.';
      if (clip.gainDb !== undefined && (!Number.isFinite(clip.gainDb) || clip.gainDb < -60 || clip.gainDb > 12)) return 'Clip gain must be between -60 dB and +12 dB.';
      for (const fade of [clip.fadeInMs, clip.fadeOutMs]) if (fade !== undefined && (!Number.isSafeInteger(fade) || fade < 0 || fade > 600000)) return 'Clip fades must be between 0 and 600,000 milliseconds.';
    }
  }
  return null;
}

function validateScriptStructure(project: Record<string, any>): string | null {
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  const rows = Array.isArray(project.scriptRows) ? project.scriptRows : [];
  const speakers = Array.isArray(project.speakers) ? project.speakers : [];
  const jobs = Array.isArray(project.generationJobs) ? project.generationJobs : [];
  if (scenes.length > 1000 || rows.length > 20000 || speakers.length > 500 || jobs.length > 1000) return 'The project contains more scenes, script rows or speakers than supported.';
  const unique = (items: any[]) => items.every((item, index) => item && typeof item.id === 'string' && item.id.trim() && items.findIndex(other => other?.id === item.id) === index);
  if (!unique(scenes)) return 'Scene IDs must be present and unique.';
  if (!unique(rows)) return 'Script row IDs must be present and unique.';
  if (!unique(speakers)) return 'Speaker IDs must be present and unique.';
  if (!unique(jobs)) return 'Generation job IDs must be present and unique.';
  const sceneIds = new Set(scenes.map(scene => scene.id));
  const speakerIds = new Set(speakers.map(speaker => speaker.id));
  const sceneOrders = scenes.map(scene => scene.order).sort((a, b) => a - b);
  if (sceneOrders.some((order, index) => order !== index)) return 'Scene order must be unique and continuous, starting at 0.';
  for (const scene of scenes) {
    if (typeof scene.title !== 'string' || !scene.title.trim() || scene.title.length > 160 || !Number.isSafeInteger(scene.order) || scene.order < 0) return 'Each scene needs a title and a valid non-negative order.';
  }
  for (const speaker of speakers) {
    if (typeof speaker.name !== 'string' || !speaker.name.trim() || speaker.name.length > 120) return 'Each speaker needs a name of 1–120 characters.';
    if (speaker.language !== undefined && (typeof speaker.language !== 'string' || speaker.language.length > 80)) return 'Speaker language must be 80 characters or fewer.';
    if (speaker.voiceProfileId !== undefined && (typeof speaker.voiceProfileId !== 'string' || speaker.voiceProfileId.length > 80)) return 'Speaker engine voice IDs must be 80 characters or fewer.';
    if (speaker.referenceAssets !== undefined && (!Array.isArray(speaker.referenceAssets) || speaker.referenceAssets.length > 50)) return 'A speaker can have at most 50 reference assets.';
    if (speaker.accent !== undefined && (typeof speaker.accent !== 'string' || speaker.accent.length > 160)) return 'Speaker accent/voice notes must be 160 characters or fewer.';
    if (speaker.referenceAssets?.length && (!speaker.referenceConsent || speaker.referenceConsent.statement !== 'rights-and-consent-v1' || typeof speaker.referenceConsent.confirmedAt !== 'string' || !Number.isFinite(Date.parse(speaker.referenceConsent.confirmedAt)))) return 'Voice reference samples require a recorded rights-and-consent confirmation.';
  }
  const rowOrders = new Map<string, number[]>();
  for (const row of rows) {
    if (!sceneIds.has(row.sceneId)) return 'A script row refers to a scene that no longer exists.';
    if (!Number.isSafeInteger(row.order) || row.order < 0) return 'Every script row needs a valid non-negative order.';
    if (typeof row.text !== 'string' || row.text.length > 100000) return 'Script text must be 100,000 characters or fewer.';
    if (row.speakerId !== undefined && row.speakerId !== '' && !speakerIds.has(row.speakerId)) return 'A script row refers to a speaker that no longer exists.';
    if (row.pauseAfterMs !== undefined && (!Number.isSafeInteger(row.pauseAfterMs) || row.pauseAfterMs < 0 || row.pauseAfterMs > 60000)) return 'Pause-after values must be between 0 and 60,000 milliseconds.';
    if (row.status !== 'draft' && row.status !== 'ready') return 'A script row has an unsupported status.';
    if (row.deliveryNotes !== undefined && (typeof row.deliveryNotes !== 'string' || row.deliveryNotes.length > 2000)) return 'Delivery notes must be 2,000 characters or fewer.';
    const orders = rowOrders.get(row.sceneId) ?? [];
    orders.push(row.order);
    rowOrders.set(row.sceneId, orders);
    if (row.pronunciationOverrides !== undefined) {
      if (!row.pronunciationOverrides || typeof row.pronunciationOverrides !== 'object' || Array.isArray(row.pronunciationOverrides)) return 'Pronunciation overrides must be a word-to-pronunciation map.';
      const entries = Object.entries(row.pronunciationOverrides);
      if (entries.length > 200 || entries.some(([word, pronunciation]) => !word.trim() || word.length > 120 || typeof pronunciation !== 'string' || !pronunciation.trim() || pronunciation.length > 240)) return 'Pronunciation overrides contain an invalid or oversized entry.';
    }
  }
  for (const job of jobs) {
    if (!['queued','preparing','running','completed','failed','cancelled'].includes(job.state)) return 'A generation job has an unsupported state.';
    if (!Array.isArray(job.events) || job.events.length > 500) return 'Generation job event history is invalid or exceeds the supported limit.';
    if (job.engineLicenseStatus !== undefined && !['unverified','non-commercial-only','reviewed'].includes(job.engineLicenseStatus)) return 'Generation job licence status is invalid.';
    if (job.totalChunks !== undefined && (!Number.isSafeInteger(job.totalChunks) || job.totalChunks < 0 || job.totalChunks > 1000)) return 'Generation job chunk count is invalid.';
    if (job.completedChunks !== undefined && (!Number.isSafeInteger(job.completedChunks) || job.completedChunks < 0 || job.completedChunks > (job.totalChunks ?? 1000))) return 'Generation job completed chunk count is invalid.';
    if (job.generationInput !== undefined && (!job.generationInput || typeof job.generationInput.text !== 'string' || job.generationInput.text.length > 100000 || typeof job.generationInput.voiceId !== 'string' || job.generationInput.voiceId.length > 80 || typeof job.generationInput.language !== 'string' || job.generationInput.language.length > 80)) return 'Generation job input snapshot is invalid.';
  }
  for (const orders of rowOrders.values()) {
    orders.sort((a, b) => a - b);
    if (orders.some((order, index) => order !== index)) return 'Script row order must be unique and continuous within each scene.';
  }
  return null;
}

function importCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1); }
  return (crc ^ 0xffffffff) >>> 0;
}
function readStoredZip(buffer: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('The uploaded file is not a supported ZIP project bundle.');
  const count = buffer.readUInt16LE(eocd + 10);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (!count || count > 5000 || centralOffset >= eocd) throw new Error('The ZIP directory is invalid or contains too many entries.');
  const entries = new Map<string, Buffer>();
  let cursor = centralOffset; let totalBytes = 0;
  for (let index = 0; index < count; index++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('The ZIP central directory is malformed.');
    const method = buffer.readUInt16LE(cursor + 10); const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20); const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28); const extraLength = buffer.readUInt16LE(cursor + 30); const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + extraLength + commentLength;
    if (method !== 0 || compressedSize !== size) throw new Error('This project bundle uses an unsupported ZIP compression method.');
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) throw new Error('The project bundle contains an unsafe file path.');
    if (!['project.json', 'assets-manifest.json'].includes(name) && !/^assets\/[0-9a-f-]+-v[1-9][0-9]*(\.[a-z0-9]{1,10})?$/i.test(name)) throw new Error('The project bundle contains an unexpected file: ' + name);
    if (entries.has(name)) throw new Error('The project bundle contains duplicate file entries.');
    if (totalBytes + size > 512 * 1024 * 1024) throw new Error('The expanded project bundle exceeds the 512 MB import safety limit.');
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ZIP local file header is malformed.');
    const localNameLength = buffer.readUInt16LE(localOffset + 26); const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.toString('utf8', localOffset + 30, localOffset + 30 + localNameLength);
    if (localName !== name) throw new Error('ZIP local and central file names do not match.');
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + size > centralOffset) throw new Error('ZIP asset data overlaps the central directory.');
    const data = buffer.subarray(dataOffset, dataOffset + size);
    if (data.length !== size || importCrc32(data) !== crc) throw new Error('The project bundle failed a ZIP integrity check for ' + name + '.');
    entries.set(name, data); totalBytes += size;
  }
  return entries;
}
function remapAssetReference(reference: any, mapping: Map<string, {assetId:string;version:number}>): {assetId:string;version:number} {
  const mapped = reference && mapping.get(reference.assetId + '@' + reference.version);
  if (!mapped) throw new Error('The project bundle is missing a referenced creative asset version.');
  return mapped;
}

export function registerUnifiedAudioDeckServices(app: Express, deps: UnifiedAudioDeckServicesDeps): void {
  app.post('/api/unified-audio-deck/projects/:id/import-audio', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '250mb' }), async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Audio import is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Choose a non-empty audio file to import.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const requestedName = typeof req.query.filename === 'string' ? path.basename(req.query.filename).slice(0, 180) : 'Audio import.wav';
      const extension = path.extname(requestedName).toLowerCase();
      const allowed = new Set(['.wav','.mp3','.flac','.ogg','.m4a','.aac','.opus','.aif','.aiff']);
      if (!allowed.has(extension)) return res.status(415).json({ error: 'Supported imports are WAV, MP3, FLAC, OGG, M4A, AAC, OPUS, AIFF and AIF.' });
      const importRoot = path.join(path.dirname(projectsRoot()), 'imports', 'audio');
      await fs.promises.mkdir(importRoot, { recursive: true });
      const filePath = path.join(importRoot, crypto.randomUUID() + extension);
      await fs.promises.writeFile(filePath, req.body, { flag: 'wx' });
      let technical: Record<string, string | number> | undefined;
      if (extension === '.wav') { try { const wav = readWav(req.body); technical = { sampleRateHz: wav.rate, channels: wav.channels, bitDepth: wav.bits, codec: 'pcm', durationMs: Math.round(wav.data.length / (wav.rate * wav.channels * wav.bits / 8) * 1000) }; } catch { /* retain the original WAV; metadata can be inspected later */ } }
      const asset = await registerCreativeAssetFile(filePath, importRoot, {
        name: path.parse(requestedName).name || 'Audio import',
        originalFileName: requestedName,
        mediaFamily: 'audio',
        origin: 'imported',
        source: { studio: 'unified-audio-deck', projectId: project.id, operation: 'local-audio-import' },
        technical,
      });
      await mutateStoredProject(project.id, stored => {
        if (!stored.assets.some(ref => ref.assetId === asset.assetId && ref.version === asset.version)) stored.assets.push({ assetId: asset.assetId, version: asset.version });
      });
      return res.status(201).json({ asset, message: 'Audio imported locally and registered as an exact-version creative asset.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'Audio import failed.' }); }
  });

  app.post('/api/unified-audio-deck/import-bundle', express.raw({ type: ['application/zip', 'application/octet-stream'], limit: '512mb' }), async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck bundle import is available only on this PC.' });
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'Choose a valid AudioDeck ZIP bundle to import.' });
      const entries = readStoredZip(req.body);
      const projectBytes = entries.get('project.json'); const manifestBytes = entries.get('assets-manifest.json');
      if (!projectBytes || !manifestBytes) return res.status(400).json({ error: 'The bundle is missing project.json or its creative asset manifest.' });
      const project = JSON.parse(projectBytes.toString('utf8')) as UnifiedAudioDeckProject;
      const manifest = JSON.parse(manifestBytes.toString('utf8')) as { schemaVersion?: number; assets?: Array<{assetId:string;version:number;name:string;originalFileName:string;mediaFamily:string;technical?:Record<string,unknown>;licensing?:{status:'unverified'|'non-commercial-only'|'reviewed';engineId?:string;warning?:string;checkedAt?:string};entryName:string}> };
      if (!project || project.schemaVersion !== PROJECT_SCHEMA_VERSION || !isProjectId(project.id) || manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets) || manifest.assets.length > 2000) return res.status(409).json({ error: 'The project bundle schema or asset manifest is invalid or unsupported.' });
      if (typeof project.name !== 'string' || !project.name.trim() || project.name.length > 120 || !Array.isArray(project.scenes) || !Array.isArray(project.scriptRows) || !Array.isArray(project.speakers) || !Array.isArray(project.assets) || !Array.isArray(project.generationJobs) || !project.timeline || !Array.isArray(project.timeline.tracks)) return res.status(409).json({ error: 'The project document is missing required AudioDeck collections or a valid name.' });
      const mediaFamilies = new Set(['text','image','animation','audio','music','video','document','other']);
      const mapping = new Map<string,{assetId:string;version:number}>();
      const manifestKeys = new Set(manifest.assets.map(item => item.assetId + '@' + item.version));
      if (manifestKeys.size !== manifest.assets.length) return res.status(409).json({ error: 'The asset manifest contains duplicate asset versions.' });
      const requiredKeys = new Set<string>();
      for (const ref of project.assets) requiredKeys.add(ref.assetId + '@' + ref.version);
      for (const speaker of project.speakers) for (const ref of speaker.referenceAssets || []) requiredKeys.add(ref.assetId + '@' + ref.version);
      for (const track of project.timeline.tracks) for (const clip of track.clips || []) requiredKeys.add(clip.asset.assetId + '@' + clip.asset.version);
      for (const job of project.generationJobs) if (job.outputAsset) requiredKeys.add(job.outputAsset.assetId + '@' + job.outputAsset.version);
      for (const key of requiredKeys) if (!manifestKeys.has(key)) return res.status(409).json({ error: 'The bundle manifest is missing referenced asset version ' + key + '.' });
      const zipAssetNames = [...entries.keys()].filter(name => name.startsWith('assets/'));
      if (zipAssetNames.length !== manifest.assets.length || manifest.assets.some(item => !entries.has(item.entryName))) return res.status(409).json({ error: 'The ZIP asset entries do not match the asset manifest.' });
      const newId = crypto.randomUUID(); const importDir = path.join(path.dirname(projectsRoot()), 'imports', newId);
      await fs.promises.mkdir(importDir, { recursive: true });
      for (const item of manifest.assets) {
        const expectedEntry = 'assets/' + item.assetId + '-v' + item.version + path.extname(item.originalFileName || item.entryName);
        const data = entries.get(item.entryName);
        if (!data || !mediaFamilies.has(item.mediaFamily) || item.entryName !== expectedEntry || !isProjectId(item.assetId) || !Number.isSafeInteger(item.version) || item.version < 1 || (item.licensing !== undefined && !['unverified','non-commercial-only','reviewed'].includes(item.licensing.status))) return res.status(400).json({ error: 'The asset manifest contains an invalid or missing asset entry.' });
        const extension = path.extname(item.entryName).toLowerCase();
        if (!/^\.[a-z0-9]{1,10}$/.test(extension)) return res.status(400).json({ error: 'The bundle contains an unsupported asset extension.' });
        const target = path.join(importDir, item.assetId + '-v' + item.version + extension);
        await fs.promises.writeFile(target, data, { flag: 'wx' });
        const registered = await registerCreativeAssetFile(target, importDir, {
          name: item.name || item.originalFileName,
          originalFileName: item.originalFileName,
          mediaFamily: item.mediaFamily as any,
          origin: 'imported',
          source: { studio: 'unified-audio-deck', projectId: newId, operation: 'portable-project-bundle-import' },
          technical: item.technical as any,
          licensing: item.licensing,
        });
        mapping.set(item.assetId + '@' + item.version, { assetId: registered.assetId, version: registered.version });
      }
      const referenced = new Set<string>();
      for (const ref of project.assets || []) referenced.add(ref.assetId + '@' + ref.version);
      for (const speaker of project.speakers || []) for (const ref of speaker.referenceAssets || []) referenced.add(ref.assetId + '@' + ref.version);
      for (const track of project.timeline?.tracks || []) for (const clip of track.clips || []) referenced.add(clip.asset.assetId + '@' + clip.asset.version);
      for (const job of project.generationJobs || []) if (job.outputAsset) referenced.add(job.outputAsset.assetId + '@' + job.outputAsset.version);
      for (const key of referenced) if (!mapping.has(key)) return res.status(409).json({ error: 'The project references asset ' + key + ' but the bundle does not contain that exact version.' });
      project.id = newId; project.name = (project.name + ' (Imported)').slice(0, 120); project.createdAt = new Date().toISOString(); project.updatedAt = project.createdAt;
      project.assets = (project.assets || []).map(ref => remapAssetReference(ref, mapping));
      project.speakers = (project.speakers || []).map(speaker => ({ ...speaker, referenceAssets: (speaker.referenceAssets || []).map(ref => remapAssetReference(ref, mapping)) }));
      project.timeline = { tracks: (project.timeline?.tracks || []).map(track => ({ ...track, clips: (track.clips || []).map(clip => ({ ...clip, asset: remapAssetReference(clip.asset, mapping) })) })) };
      project.generationJobs = (project.generationJobs || []).map(job => ({ ...job, ...(job.outputAsset ? { outputAsset: remapAssetReference(job.outputAsset, mapping) } : {}), ...(job.state === 'queued' || job.state === 'running' || job.state === 'preparing' ? { state: 'failed' as const, finishedAt: new Date().toISOString(), error: 'Imported bundles do not contain resumable generation chunk files; create a new take to continue.' } : {}) }));
      const scriptError = validateScriptStructure(project as unknown as Record<string, any>);
      const timelineError = validateTimelineStructure(project as unknown as Record<string, any>);
      const referenceError = await validateProjectAssetReferences(project as unknown as Record<string, any>);
      if (scriptError || timelineError || referenceError) return res.status(409).json({ error: scriptError || timelineError || referenceError || 'Imported project validation failed.' });
      const root = await ensureProjectsRoot(); await writeProject(root, project);
      return res.status(201).json({ project, importedAssetCount: mapping.size, message: 'Portable project bundle imported. All asset references were remapped to newly registered local versions.' });
    } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'AudioDeck bundle import failed.' }); }
  });

  app.get('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      const projects: UnifiedAudioDeckProject[] = [];
      let unreadable = 0;
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        try {
          const id = entry.name.slice(0, -5);
          const project = await readProject(root, id);
          if (project) projects.push(project);
        } catch { unreadable += 1; }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ projects, unreadableProjectFiles: unreadable });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project storage is unavailable.' });
    }
  });

  app.post('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project creation is available only on this PC.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const productionType = req.body?.productionType as UnifiedAudioProductionType;
    if (!name) return res.status(400).json({ error: 'Enter a project name.' });
    if (!PRODUCTION_TYPES.has(productionType)) return res.status(400).json({ error: 'Choose a supported AudioDeck production type.' });
    try {
      const root = await ensureProjectsRoot();
      const now = new Date().toISOString();
      const project: UnifiedAudioDeckProject = {
        id: crypto.randomUUID(),
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        productionType,
        createdAt: now,
        updatedAt: now,
        settings: {},
        assets: [],
        scenes: [],
        scriptRows: [],
        speakers: [],
        generationJobs: [],
        timeline: { tracks: [] },
      };
      await writeProject(root, project);
      return res.status(201).json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be created.' });
    }
  });

  app.post('/api/unified-audio-deck/projects/:id/script-rows/:rowId/generate', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck generation is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const row = project.scriptRows.find(item => item.id === req.params.rowId);
      if (!row) return res.status(404).json({ error: 'Script row was not found.' });
      if (row.status !== 'ready') return res.status(409).json({ error: 'Mark this script row Ready before generating a take.' });
      if (!row.text.trim()) return res.status(400).json({ error: 'Add spoken text before generating a take.' });
      const adapter = getAudioDeckSpeechAdapter('kokoro-onnx-cpu');
      const descriptor = await adapter.inspect();
      if (descriptor.status !== 'ready') return res.status(503).json({ error: descriptor.error || 'Kokoro is not ready. Check Engines & Resources.' });
      const speaker = project.speakers.find(item => item.id === row.speakerId); const job = { id: crypto.randomUUID(), takeId: crypto.randomUUID(), sceneId: row.sceneId, scriptRowId: row.id, speakerId: row.speakerId, engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified', engineLicenseWarning: 'Exact model and voice-pack rights have not been audited; do not assume commercial-use or redistribution permission.', generationInput: { text: row.text, voiceId: speaker?.voiceProfileId || process.env.KOKORO_VOICE || 'bf_emma', language: row.language || speaker?.language || process.env.KOKORO_LANG || 'en-gb', pauseAfterMs: row.pauseAfterMs ?? 0, pronunciationOverrides: row.pronunciationOverrides, speakerName: speaker?.name }, state: 'queued' as const, createdAt: new Date().toISOString(), totalChunks: 0, completedChunks: 0, events: [{ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info' as const, stage: 'queued', message: 'Take queued for the local CPU voice engine.' }] };
      await mutateStoredProject(id, stored => { stored.generationJobs.push(job); });
      enqueueSpeechJob(id, job.id);
      return res.status(202).json({ job });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck could not queue speech generation.' }); }
  });


  app.post('/api/unified-audio-deck/projects/:id/jobs/:jobId/retry', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job control is available only on this PC.' });
    try {
      const project = await mutateStoredProject(req.params.id, stored => {
        const job = stored.generationJobs.find(item => item.id === req.params.jobId);
        if (!job) throw new Error('AudioDeck generation job was not found.');
        if (job.state !== 'failed') throw new Error('Only a failed take can be resumed.');
        job.state = 'queued'; job.error = undefined; job.finishedAt = undefined; job.takeId = crypto.randomUUID();
        job.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'retry', message: 'Retry queued. Existing completed chunk checkpoints will be reused.' });
      });
      const job = project.generationJobs.find(item => item.id === req.params.jobId);
      if (!job) return res.status(404).json({ error: 'AudioDeck generation job was not found.' });
      enqueueSpeechJob(req.params.id, job.id);
      return res.status(202).json({ job });
    } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck retry could not be queued.' }); }
  });

  app.get('/api/unified-audio-deck/projects/:id/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const job = project.generationJobs.find(item => item.id === req.params.jobId);
      if (!job) return res.status(404).json({ error: 'AudioDeck generation job was not found.' });
      res.setHeader('Cache-Control', 'no-store'); return res.json({ job });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck job could not be read.' }); }
  });

  app.get('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ project });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be read.' });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id/recovery', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck recovery is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    try {
      const root = await ensureProjectsRoot(); const current = await readProject(root, req.params.id);
      if (!current) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const backupPath = projectPath(root, req.params.id) + '.bak';
      try {
        const stat = await fs.promises.stat(backupPath);
        const backup = JSON.parse(await fs.promises.readFile(backupPath, 'utf8')) as UnifiedAudioDeckProject;
        const valid = backup.id === current.id && backup.schemaVersion === PROJECT_SCHEMA_VERSION
          && !validateScriptStructure(backup as unknown as Record<string, any>)
          && !validateTimelineStructure(backup as unknown as Record<string, any>)
          && !(await validateProjectAssetReferences(backup as unknown as Record<string, any>));
        return res.json({ backupAvailable: true, backupUpdatedAt: stat.mtime.toISOString(), backupProject: { name: backup.name, updatedAt: backup.updatedAt, scenes: backup.scenes?.length ?? 0, scriptRows: backup.scriptRows?.length ?? 0 }, restoreAllowed: valid, restoreBlockedReason: valid ? null : 'The backup schema or one or more references failed validation.' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.json({ backupAvailable: false, restoreAllowed: false });
        throw error;
      }
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck recovery status could not be read.' }); }
  });

  app.post('/api/unified-audio-deck/projects/:id/recovery/restore', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck recovery is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirm restoration before replacing the current project with its backup.' });
    try {
      const root = await ensureProjectsRoot(); const current = await readProject(root, req.params.id);
      if (!current) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const backupPath = projectPath(root, req.params.id) + '.bak';
      const backup = JSON.parse(await fs.promises.readFile(backupPath, 'utf8')) as UnifiedAudioDeckProject;
      if (backup.id !== current.id || backup.schemaVersion !== PROJECT_SCHEMA_VERSION) return res.status(409).json({ error: 'The backup project is invalid or uses an unsupported schema.' });
      const scriptError = validateScriptStructure(backup as unknown as Record<string, any>);
      const timelineError = validateTimelineStructure(backup as unknown as Record<string, any>);
      const referenceError = await validateProjectAssetReferences(backup as unknown as Record<string, any>);
      if (scriptError || timelineError || referenceError) return res.status(409).json({ error: scriptError || timelineError || referenceError || 'Backup validation failed.' });
      await writeProject(root, backup);
      return res.json({ project: backup, message: 'Backup restored. The project that was current immediately before restoration was retained as the new backup.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck backup could not be restored.' }); }
  });

  app.put('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project editing is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const incoming = req.body?.project;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || incoming.id !== id) {
      return res.status(400).json({ error: 'Send the complete project document with its matching project ID.' });
    }
    if (incoming.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      return res.status(409).json({ error: 'This AudioDeck project schema is not supported by the current application; no changes were saved.' });
    }
    if (!PRODUCTION_TYPES.has(incoming.productionType)
      || !incoming.settings || typeof incoming.settings !== 'object' || Array.isArray(incoming.settings)
      || !Array.isArray(incoming.assets) || !Array.isArray(incoming.scenes) || (incoming.scriptRows !== undefined && !Array.isArray(incoming.scriptRows)) || !Array.isArray(incoming.speakers)
      || (incoming.generationJobs !== undefined && !Array.isArray(incoming.generationJobs))
      || !incoming.timeline || typeof incoming.timeline !== 'object' || !Array.isArray(incoming.timeline.tracks)) {
      return res.status(400).json({ error: 'AudioDeck project data is incomplete or has an invalid structure; no changes were saved.' });
    }
    try {
      const root = await ensureProjectsRoot();
      const existing = await readProject(root, id);
      if (!existing) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const name = typeof incoming.name === 'string' ? incoming.name.trim().slice(0, 120) : '';
      if (!name) return res.status(400).json({ error: 'Project name cannot be empty.' });
      const project = {
        ...incoming,
        id,
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        createdAt: existing.createdAt,
        scriptRows: Array.isArray(incoming.scriptRows) ? incoming.scriptRows : (existing.scriptRows ?? []),
        generationJobs: existing.generationJobs,
        updatedAt: new Date().toISOString(),
      } as UnifiedAudioDeckProject;
      const timelineError = validateTimelineStructure(project as unknown as Record<string, any>);
      if (timelineError) return res.status(400).json({ error: timelineError });
      const scriptError = validateScriptStructure(project as unknown as Record<string, any>);
      if (scriptError) return res.status(400).json({ error: scriptError });
      const referenceError = await validateProjectAssetReferences(project as unknown as Record<string, any>);
      if (referenceError) return res.status(409).json({ error: referenceError });
      await writeProject(root, project, true);
      return res.json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be saved.' });
    }
  });
  // Recover queued/running work after an application restart. Chunk files are local checkpoints.
  void (async () => {
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        const project = await readProject(root, entry.name.slice(0, -5));
        if (!project) continue;
        for (const job of project.generationJobs) {
          if (job.state === 'queued' || job.state === 'running' || job.state === 'preparing') {
            await mutateStoredProject(project.id, stored => {
              const current = stored.generationJobs.find(item => item.id === job.id);
              if (current) {
                current.state = 'queued';
                current.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'warning', stage: 'recovery', message: 'Recovered an unfinished take after application restart; saved chunks will be reused.' });
              }
            });
            enqueueSpeechJob(project.id, job.id);
          }
        }
      }
    } catch { /* project storage remains available for manual recovery; startup must not be blocked */ }
  })();

}

~~~


## FILE: audiodeck-engine-services.ts

~~~text
import type { Express, Request } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AudioDeckResourceMode } from './src/types/unifiedAudioDeck.ts';
import { getAudioDeckSchedulerStatus } from './audiodeck-resource-manager.ts';
import { inspectAudioDeckSpeechAdapters } from './audiodeck-engine-adapters.ts';

export interface AudioDeckEngineServicesDeps { isLocalRequest: (req: Request) => boolean; }
const serviceRoot = path.dirname(fileURLToPath(import.meta.url));
const resourceSettingsPath = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_SETTINGS_DIR || path.join(serviceRoot,'storage','unified-audio-deck'));
let currentMode: AudioDeckResourceMode = (['conservative','balanced','performance'].includes((process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase()) ? (process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase() : 'conservative') as AudioDeckResourceMode;

export function registerAudioDeckEngineServices(app: Express, deps: AudioDeckEngineServicesDeps): void {
  app.get('/api/unified-audio-deck/engines', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck engine inventory is available only on this PC.' });
    const engines = await inspectAudioDeckSpeechAdapters();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ engines, checkedAt: new Date().toISOString() });
  });
  app.get('/api/unified-audio-deck/resources', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck resource status is available only on this PC.' });
    try { const saved = JSON.parse(await fs.promises.readFile(path.join(resourceSettingsPath(),'resource-settings.json'),'utf8')) as {mode?:AudioDeckResourceMode}; if (saved.mode && ['conservative','balanced','performance'].includes(saved.mode)) currentMode = saved.mode; } catch { /* use the conservative environment/default mode */ }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ mode: currentMode, hostMemory: { totalBytes: os.totalmem(), availableBytes: os.freemem() }, gpu: { usedBytes: null, capacityBytes: null, activeEngineId: null, note: 'GPU telemetry is not connected to the AudioDeck resource manager yet.' }, policy: { defaultMode: 'conservative', cpuJobsConcurrent: 1, heavyGpuJobsConcurrent: 1 }, scheduler: getAudioDeckSchedulerStatus(), updatedAt: new Date().toISOString() });
  });
  app.post('/api/unified-audio-deck/resources/mode', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck resource settings are available only on this PC.' });
    const mode = req.body?.mode as AudioDeckResourceMode;
    if (!['conservative','balanced','performance'].includes(mode)) return res.status(400).json({ error: 'Choose Conservative, Balanced or Performance resource mode.' });
    try {
      await fs.promises.mkdir(resourceSettingsPath(), { recursive: true });
      const target = path.join(resourceSettingsPath(),'resource-settings.json');
      const temporary = target + '.' + Date.now() + '.tmp';
      await fs.promises.writeFile(temporary, JSON.stringify({ mode, updatedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
      await fs.promises.rename(temporary, target);
      currentMode = mode;
      return res.json({ mode, message: 'Resource mode saved locally. The current Kokoro CPU worker remains serial in all modes.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'Resource mode could not be saved.' }); }
  });
}

~~~


## FILE: creative-asset-services.ts

~~~text
import type { Express, Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CreativeAssetMediaFamily,
  CreativeAssetOrigin,
  CreativeAssetPublicRecord,
  CreativeAssetRecord,
  CreativeAssetReference,
  CreativeAssetSource,
} from './src/types/creativeAssets.ts';

export interface CreativeAssetServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface RegistryDocument {
  schemaVersion: 1;
  assets: CreativeAssetRecord[];
}

const MIME_TYPES: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
};

function registryRoot(): string {
  return path.resolve(process.env.PANELFORGE_CREATIVE_ASSETS_DIR || path.join(__dirname, 'storage', 'creative-assets'));
}

function registryPath(): string {
  return path.join(registryRoot(), 'registry.v1.json');
}

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function readRegistry(): Promise<RegistryDocument> {
  await fs.promises.mkdir(registryRoot(), { recursive: true });
  try {
    const raw = await fs.promises.readFile(registryPath(), 'utf8');
    const parsed = JSON.parse(raw) as RegistryDocument;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.assets)) {
      throw new Error('Creative asset registry has an unsupported or invalid schema. The existing registry was preserved.');
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { schemaVersion: 1, assets: [] };
    throw error;
  }
}

async function writeRegistry(document: RegistryDocument): Promise<void> {
  const root = registryRoot();
  await fs.promises.mkdir(root, { recursive: true });
  const target = registryPath();
  const temporary = path.join(root, `.registry-${crypto.randomUUID()}.tmp`);
  await fs.promises.writeFile(temporary, JSON.stringify(document, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temporary, target);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

let registryQueue: Promise<void> = Promise.resolve();

async function updateRegistry<T>(update: (document: RegistryDocument) => Promise<T>): Promise<T> {
  const operation = registryQueue.then(async () => {
    const document = await readRegistry();
    const result = await update(document);
    await writeRegistry(document);
    return result;
  });
  registryQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function toPublicRecord(record: CreativeAssetRecord): CreativeAssetPublicRecord {
  const { storagePath: _storagePath, ...publicRecord } = record;
  return publicRecord;
}

/**
 * Register a completed file that belongs to a studio-managed directory.
 * The caller supplies the owning root; realpath checks prevent symlink escape.
 * Existing bytes are never copied, moved, rewritten or overwritten.
 */
export async function registerCreativeAssetFile(
  filePath: string,
  allowedRoot: string,
  details: {
    name?: string;
    mediaFamily: CreativeAssetMediaFamily;
    source: CreativeAssetSource;
    origin: CreativeAssetOrigin;
    parent?: CreativeAssetReference;
    technical?: CreativeAssetRecord['technical'];
    licensing?: CreativeAssetRecord['licensing'];
    originalFileName?: string;
  },
): Promise<CreativeAssetPublicRecord> {
  const realRoot = await fs.promises.realpath(path.resolve(allowedRoot));
  const realFile = await fs.promises.realpath(path.resolve(filePath));
  if (!isWithin(realRoot, realFile) || realFile === realRoot) {
    throw new Error('Asset registration rejected: the file is outside its approved studio storage directory.');
  }
  const stat = await fs.promises.stat(realFile);
  if (!stat.isFile() || stat.size <= 0) throw new Error('Asset registration requires a non-empty regular file.');
  const extension = path.extname(realFile).toLowerCase();
  const sha256 = await hashFile(realFile);
  const now = new Date().toISOString();

  return updateRegistry(async document => {
    const existing = document.assets.find(asset => asset.storagePath === realFile);
    if (existing) {
      if (existing.sha256 !== sha256 || existing.sizeBytes !== stat.size) {
        throw new Error('Asset path has changed since registration. Immutable asset versions cannot be silently replaced.');
      }
      return toPublicRecord(existing);
    }
    const record: CreativeAssetRecord = {
      assetId: crypto.randomUUID(),
      version: 1,
      schemaVersion: 1,
      name: (details.name || path.basename(realFile)).trim().slice(0, 180) || path.basename(realFile),
      originalFileName: details.originalFileName ? path.basename(details.originalFileName) : path.basename(realFile),
      mediaFamily: details.mediaFamily,
      mimeType: MIME_TYPES[extension] || 'application/octet-stream',
      extension,
      sizeBytes: stat.size,
      sha256,
      createdAt: (stat.birthtimeMs > 0 ? stat.birthtime : stat.mtime).toISOString(),
      registeredAt: now,
      modifiedAt: stat.mtime.toISOString(),
      source: { ...details.source },
      origin: details.origin,
      ...(details.parent ? { parent: { ...details.parent } } : {}),
      ...(details.technical ? { technical: { ...details.technical } } : {}),
      ...(details.licensing ? { licensing: { ...details.licensing } } : {}),
      availability: 'available',
      storagePath: realFile,
    };
    document.assets.push(record);
    return toPublicRecord(record);
  });
}

export async function getCreativeAssetByStoragePath(filePath: string): Promise<CreativeAssetPublicRecord | null> {
  const resolved = path.resolve(filePath);
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.storagePath === resolved);
  return record ? toPublicRecord(record) : null;
}

export async function getCreativeAssetRecord(assetId: string, version: number): Promise<CreativeAssetPublicRecord | null> {
  if (!assetId || !Number.isSafeInteger(version) || version < 1) return null;
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.assetId === assetId && asset.version === version);
  return record ? toPublicRecord(record) : null;
}

/** Resolve an exact asset version for trusted server-side processing after verifying its identity and bytes. Never expose filePath to a renderer. */
export async function resolveCreativeAssetFile(assetId: string, version: number): Promise<{ record: CreativeAssetPublicRecord; filePath: string }> {
  if (!assetId || !Number.isSafeInteger(version) || version < 1) throw new Error('Invalid creative asset reference.');
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.assetId === assetId && asset.version === version);
  if (!record) throw new Error('Creative asset ' + assetId + ' v' + version + ' was not found.');
  const realFile = await fs.promises.realpath(record.storagePath);
  const stat = await fs.promises.stat(realFile);
  if (realFile !== record.storagePath || !stat.isFile() || stat.size !== record.sizeBytes || stat.mtime.toISOString() !== record.modifiedAt) throw new Error('Creative asset ' + assetId + ' v' + version + ' failed its file integrity checks.');
  const actualHash = await hashFile(realFile);
  if (actualHash !== record.sha256) throw new Error('Creative asset ' + assetId + ' v' + version + ' failed SHA-256 verification.');
  return { record: toPublicRecord(record), filePath: realFile };
}

export function registerCreativeAssetServices(app: Express, deps: CreativeAssetServicesDeps): void {
  app.get('/api/creative-assets', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    try {
      const document = await readRegistry();
      const family = typeof req.query.mediaFamily === 'string' ? req.query.mediaFamily : '';
      const studio = typeof req.query.sourceStudio === 'string' ? req.query.sourceStudio : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const assets = document.assets
        .filter(asset => (!family || asset.mediaFamily === family) && (!studio || asset.source.studio === studio))
        .filter(asset => !search || asset.name.toLowerCase().includes(search) || asset.originalFileName.toLowerCase().includes(search))
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
        .slice(0, 500)
        .map(toPublicRecord);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ schemaVersion: 1, assets });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset registry is unavailable.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/verify', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset verification is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const realFile = await fs.promises.realpath(asset.storagePath);
      const stat = await fs.promises.stat(realFile);
      if (realFile !== asset.storagePath || !stat.isFile() || stat.size !== asset.sizeBytes || stat.mtime.toISOString() !== asset.modifiedAt) {
        return res.status(409).json({ valid: false, error: 'Creative asset is missing or its file metadata changed.' });
      }
      const actualHash = await hashFile(realFile);
      const valid = actualHash === asset.sha256;
      return res.status(valid ? 200 : 409).json({ valid, assetId: asset.assetId, version: asset.version, expectedSha256: asset.sha256, actualSha256: actualHash });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(404).json({ valid: false, error: 'Creative asset file is missing from local storage.' });
      return res.status(503).json({ valid: false, error: error instanceof Error ? error.message : 'Creative asset verification failed.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/content', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const realFile = await fs.promises.realpath(asset.storagePath);
      const stat = await fs.promises.stat(realFile);
      if (realFile !== asset.storagePath || !stat.isFile() || stat.size !== asset.sizeBytes || stat.mtime.toISOString() !== asset.modifiedAt) {
        return res.status(409).json({ error: 'Creative asset is missing or its file size changed; the stored version is not safe to serve.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', String(asset.sizeBytes));
      return res.sendFile(realFile);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(404).json({ error: 'Creative asset file is missing from local storage.' });
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset could not be resolved.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      return res.json(toPublicRecord(asset));
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset registry is unavailable.' });
    }
  });
}

~~~
