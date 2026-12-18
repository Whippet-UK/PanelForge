import type { VoiceEngineDescriptor } from '../../src/types/unifiedAudioDeck.ts';

export interface AudioDeckSpeechRequest { text: string; voice: string; language: string; speed?: number; signal?: AbortSignal; }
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    const abort = () => controller.abort();
    request.signal?.addEventListener('abort', abort, { once: true });
    try {
      const response=await fetch(localBaseUrl()+'/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:request.text,voice:request.voice,lang:request.language,speed:request.speed??1.0}),signal:controller.signal});
      if(!response.ok)throw new Error('Kokoro returned HTTP '+response.status+': '+(await response.text()).slice(0,400));
      return Buffer.from(await response.arrayBuffer());
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', abort);
    }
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
