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
