import { accessSync, constants, mkdirSync } from 'node:fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export type VoiceGender = 'Male' | 'Female' | 'Non-binary';
export type VoiceAgeGroup = 'Child' | 'Young Adult' | 'Middle Aged' | 'Senior';

export interface VoiceRecord {
  voice_id: string;
  speaker_name: string;
  speaker_name_xtts?: string | null;
  gender: VoiceGender;
  age_group: VoiceAgeGroup;
  primary_language: string;
  accent_dialect: string;
  tone_tags: string[];
  engine_compatibility: string[];
  xtts_embedding_path: string | null;
  bark_prompt_path: string | null;
  preview_audio_url: string | null;
  category: 'system' | 'cloned' | 'community';
  favorite: boolean;
}

const ROOT = path.resolve(process.env.VOICE_GENERATOR_DATA_ROOT || path.join(process.cwd(), 'storage', 'voice-generator'));
const PRIMARY_DB_DIR = path.join(ROOT, 'data', 'audio');
const FALLBACK_DB_DIR = path.join(ROOT, '.fallback', 'data', 'audio');
let ACTIVE_DB_DIR = PRIMARY_DB_DIR;
let ACTIVE_DB_PATH = path.join(ACTIVE_DB_DIR, 'voices.sqlite');
export const DB_PATH = ACTIVE_DB_PATH;

function ensureDbLocation(): string {
  const locations = [PRIMARY_DB_DIR, FALLBACK_DB_DIR];
  let lastError: any = null;
  for (const dir of locations) {
    const candidate = path.join(dir, 'voices.sqlite');
    try {
      mkdirSync(dir, { recursive: true });
      accessSync(dir, constants.R_OK | constants.W_OK);
      // Directory permissions alone do not prove SQLite can open the file.
      // Probe the actual database path so a stale/corrupt/unavailable primary
      // file automatically falls back to the private PanelForge fallback database.
      const probe = new DatabaseSync(candidate);
      probe.exec('PRAGMA user_version;');
      probe.close();
      ACTIVE_DB_DIR = dir;
      ACTIVE_DB_PATH = candidate;
      return candidate;
    } catch (error) {
      lastError = error;
      try {
        // If a primary DB file exists but cannot be opened, leave it intact for
        // recovery and move to the fallback rather than repeatedly failing boot.
        if (dir === PRIMARY_DB_DIR) console.warn(`[VoiceDatabase] Primary SQLite unavailable at ${candidate}; using fallback.`, error);
      } catch {}
    }
  }
  throw new Error(`Voice database could not be opened in either location. Tried ${locations.join(' and ')}. ${lastError?.message || ''}`);
}

export function testDatabase(): { ok:boolean; writable:boolean; path:string; error?:string } {
  try {
    const target = ensureDbLocation();
    const probe = new DatabaseSync(target);
    probe.exec('PRAGMA user_version;');
    probe.close();
    return { ok:true, writable:true, path:target };
  } catch (error:any) {
    return { ok:false, writable:false, path:ACTIVE_DB_PATH, error:error?.message || String(error) };
  }
}

let db: DatabaseSync | null = null;

export function closeVoiceDatabase(): void {
  if (db) { db.close(); db = null; }
}

function getDb(): DatabaseSync {
  if (db) return db;
  // node:sqlite does not create parent directories. Ensure PanelForge Voice Generator data
  // directory exists before opening the database so a first-run install cannot
  // fail with "unable to open database file".
  const databasePath = ensureDbLocation();
  const instance = new DatabaseSync(databasePath);
  instance.exec(`
    CREATE TABLE IF NOT EXISTS voices (
      voice_id TEXT PRIMARY KEY,
      speaker_name TEXT NOT NULL,
      speaker_name_xtts TEXT,
      gender TEXT NOT NULL,
      age_group TEXT NOT NULL,
      primary_language TEXT NOT NULL,
      accent_dialect TEXT NOT NULL,
      tone_tags TEXT NOT NULL DEFAULT '[]',
      engine_compatibility TEXT NOT NULL DEFAULT '[]',
      xtts_embedding_path TEXT,
      bark_prompt_path TEXT,
      preview_audio_url TEXT,
      category TEXT NOT NULL DEFAULT 'system',
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  const voiceColumns = instance.prepare('PRAGMA table_info(voices)').all() as Array<{ name: string }>;
  if (!voiceColumns.some(column => column.name === 'speaker_name_xtts')) instance.exec('ALTER TABLE voices ADD COLUMN speaker_name_xtts TEXT');
  instance.exec(`
    UPDATE voices
    SET speaker_name_xtts = CASE voice_id
      WHEN 'shared_cinematic_trailer' THEN 'Damien Black'
      WHEN 'shared_cyberpunk_narrator' THEN 'Claribel Dervla'
      WHEN 'shared_podcast_host' THEN 'Royston Min'
      WHEN 'shared_audiobook_storyteller' THEN 'Alison Dietlinde'
      WHEN 'shared_fantasy_sage' THEN 'Craig Gutsy'
      WHEN 'shared_tech_instructor' THEN 'Daisy Studious'
      WHEN 'shared_asmr_whisperer' THEN 'Gracie Wise'
      WHEN 'shared_news_anchor' THEN 'Andrew Chipper'
      ELSE speaker_name
    END
    WHERE speaker_name_xtts IS NULL
      AND category IN ('system', 'community')
      AND engine_compatibility LIKE '%xtts%';
  `);
  seedSystemPresets(instance);
  db = instance;
  return instance;
}

function seedSystemPresets(instance: DatabaseSync) {
  const presets: VoiceRecord[] = [
    // XTTS v2 ships with named Coqui speakers in addition to voice cloning.
    // Keep these as real system presets so the main speech voice is selectable
    // without forcing every user to upload a reference recording.
    { voice_id:'xtts_ana_florence', speaker_name:'Ana Florence', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Natural','Narration'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_claribel_dervla', speaker_name:'Claribel Dervla', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Clear','Natural'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_daisy_studious', speaker_name:'Daisy Studious', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Warm','Narration'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_andrew_chipper', speaker_name:'Andrew Chipper', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Natural','Narration'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_craig_gutsy', speaker_name:'Craig Gutsy', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Deep','Steady'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_royston_min', speaker_name:'Royston Min', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Natural','Casual'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_alison_dietlinde', speaker_name:'Alison Dietlinde', gender:'Female', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Articulate','Clear'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_damien_black', speaker_name:'Damien Black', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Rich','Dramatic'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_gracie_wise', speaker_name:'Gracie Wise', gender:'Female', age_group:'Senior', primary_language:'en', accent_dialect:'English', tone_tags:['Gentle','Warm'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'xtts_tammie_ema', speaker_name:'Tammie Ema', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Brisk','Engaging'], engine_compatibility:['xtts'], xtts_embedding_path:null, bark_prompt_path:null, preview_audio_url:null, category:'system', favorite:false },
    // English Bark System Presets
    { voice_id:'bark_en_speaker_0', speaker_name:'Bark Speaker 0 (EN)', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Narration','Natural'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_1', speaker_name:'Bark Speaker 1 (EN)', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Warm','Narration'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_2', speaker_name:'Bark Speaker 2 (EN)', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Deep','Narration'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_2', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_3', speaker_name:'Bark Speaker 3 (EN)', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Casual','Natural'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_3', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_4', speaker_name:'Bark Speaker 4 (EN)', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Corporate','Steady'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_4', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_5', speaker_name:'Bark Speaker 5 (EN)', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Energetic','Clear'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_5', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_6', speaker_name:'Bark Speaker 6 (EN)', gender:'Female', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Clear','Corporate'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_6', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_7', speaker_name:'Bark Speaker 7 (EN)', gender:'Male', age_group:'Senior', primary_language:'en', accent_dialect:'English', tone_tags:['Deep','Calming'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_7', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_8', speaker_name:'Bark Speaker 8 (EN)', gender:'Female', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Warm','Steady'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_8', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_en_speaker_9', speaker_name:'Bark Speaker 9 (EN)', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Natural','Narration'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_9', preview_audio_url:null, category:'system', favorite:false },
    // Multilingual Bark Presets
    { voice_id:'bark_es_speaker_0', speaker_name:'Bark Speaker 0 (ES)', gender:'Male', age_group:'Young Adult', primary_language:'es', accent_dialect:'Spanish', tone_tags:['Clear','Natural'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/es_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_es_speaker_1', speaker_name:'Bark Speaker 1 (ES)', gender:'Female', age_group:'Young Adult', primary_language:'es', accent_dialect:'Spanish', tone_tags:['Warm','Melodic'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/es_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_fr_speaker_0', speaker_name:'Bark Speaker 0 (FR)', gender:'Male', age_group:'Young Adult', primary_language:'fr', accent_dialect:'French', tone_tags:['Expressive','Smooth'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/fr_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_fr_speaker_1', speaker_name:'Bark Speaker 1 (FR)', gender:'Female', age_group:'Young Adult', primary_language:'fr', accent_dialect:'French', tone_tags:['Soft','Elegant'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/fr_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_de_speaker_0', speaker_name:'Bark Speaker 0 (DE)', gender:'Male', age_group:'Middle Aged', primary_language:'de', accent_dialect:'German', tone_tags:['Crisp','Authoritative'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/de_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_de_speaker_1', speaker_name:'Bark Speaker 1 (DE)', gender:'Female', age_group:'Young Adult', primary_language:'de', accent_dialect:'German', tone_tags:['Clear','Precise'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/de_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_it_speaker_0', speaker_name:'Bark Speaker 0 (IT)', gender:'Male', age_group:'Young Adult', primary_language:'it', accent_dialect:'Italian', tone_tags:['Lively','Expressive'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/it_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_it_speaker_1', speaker_name:'Bark Speaker 1 (IT)', gender:'Female', age_group:'Young Adult', primary_language:'it', accent_dialect:'Italian', tone_tags:['Warm','Passionate'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/it_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_ja_speaker_0', speaker_name:'Bark Speaker 0 (JA)', gender:'Female', age_group:'Young Adult', primary_language:'ja', accent_dialect:'Japanese', tone_tags:['Polite','Gentle'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/ja_speaker_0', preview_audio_url:null, category:'system', favorite:false },
    { voice_id:'bark_ja_speaker_1', speaker_name:'Bark Speaker 1 (JA)', gender:'Male', age_group:'Young Adult', primary_language:'ja', accent_dialect:'Japanese', tone_tags:['Calm','Anime'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'v2/ja_speaker_1', preview_audio_url:null, category:'system', favorite:false },
    // Shared / Community Curated Presets (Dual Engine Compatible)
    { voice_id:'shared_cinematic_trailer', speaker_name:'Damien Black (Trailer Voice)', speaker_name_xtts:'Damien Black', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'British English', tone_tags:['Dramatic','Epic','Narration'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_2', preview_audio_url:null, category:'community', favorite:true },
    { voice_id:'shared_cyberpunk_narrator', speaker_name:'Claribel Dervla (Cyberpunk AI)', speaker_name_xtts:'Claribel Dervla', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Crisp','Futuristic','Clean'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_5', preview_audio_url:null, category:'community', favorite:true },
    { voice_id:'shared_podcast_host', speaker_name:'Royston Min (Podcast Studio)', speaker_name_xtts:'Royston Min', gender:'Male', age_group:'Young Adult', primary_language:'en', accent_dialect:'American English', tone_tags:['Warm','Engaging','Casual'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_9', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_audiobook_storyteller', speaker_name:'Alison Dietlinde (Storyteller)', speaker_name_xtts:'Alison Dietlinde', gender:'Female', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Articulate','Soothing','Classic'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_8', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_fantasy_sage', speaker_name:'Craig Gutsy (Fantasy Elder)', speaker_name_xtts:'Craig Gutsy', gender:'Male', age_group:'Senior', primary_language:'en', accent_dialect:'English', tone_tags:['Deep','Resonant','Mythic'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_7', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_tech_instructor', speaker_name:'Daisy Studious (Tech Educator)', speaker_name_xtts:'Daisy Studious', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Clear','Confident','Instructive'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_6', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_asmr_whisperer', speaker_name:'Gracie Wise (ASMR Whisper)', speaker_name_xtts:'Gracie Wise', gender:'Female', age_group:'Young Adult', primary_language:'en', accent_dialect:'English', tone_tags:['Whisper','Gentle','Relaxing'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_1', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_news_anchor', speaker_name:'Andrew Chipper (Newsroom Prime)', speaker_name_xtts:'Andrew Chipper', gender:'Male', age_group:'Middle Aged', primary_language:'en', accent_dialect:'English', tone_tags:['Authoritative','Broadcast','Steady'], engine_compatibility:['xtts','bark'], xtts_embedding_path:null, bark_prompt_path:'v2/en_speaker_4', preview_audio_url:null, category:'community', favorite:false },
    { voice_id:'shared_pure_sfx_acoustic', speaker_name:'Pure Acoustic SFX (No Vocal Bias)', gender:'Non-binary', age_group:'Young Adult', primary_language:'en', accent_dialect:'Acoustic', tone_tags:['Applause','Laughter','Pure SFX'], engine_compatibility:['bark'], xtts_embedding_path:null, bark_prompt_path:'unconditioned', preview_audio_url:null, category:'community', favorite:false },
  ];
  const insert = instance.prepare(`INSERT OR IGNORE INTO voices (voice_id,speaker_name,speaker_name_xtts,gender,age_group,primary_language,accent_dialect,tone_tags,engine_compatibility,xtts_embedding_path,bark_prompt_path,preview_audio_url,category,favorite,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const now = new Date().toISOString();
  for (const voice of presets) insert.run(voice.voice_id,voice.speaker_name,voice.speaker_name_xtts ?? (voice.engine_compatibility.includes('xtts') ? voice.speaker_name : null),voice.gender,voice.age_group,voice.primary_language,voice.accent_dialect,JSON.stringify(voice.tone_tags),JSON.stringify(voice.engine_compatibility),voice.xtts_embedding_path,voice.bark_prompt_path,voice.preview_audio_url,voice.category,voice.favorite ? 1 : 0,now,now);
}

function mapRow(row: any): VoiceRecord {
  return {
    voice_id: String(row.voice_id), speaker_name: String(row.speaker_name), speaker_name_xtts: row.speaker_name_xtts || null, gender: row.gender,
    age_group: row.age_group, primary_language: String(row.primary_language), accent_dialect: String(row.accent_dialect),
    tone_tags: JSON.parse(String(row.tone_tags || '[]')), engine_compatibility: JSON.parse(String(row.engine_compatibility || '[]')),
    xtts_embedding_path: row.xtts_embedding_path || null, bark_prompt_path: row.bark_prompt_path || null,
    preview_audio_url: row.preview_audio_url || null, category: row.category, favorite: Boolean(row.favorite)
  };
}

export async function listVoices(filters: { category?: string; q?: string; gender?: string; language?: string; accent?: string; tone?: string } = {}): Promise<VoiceRecord[]> {
  const instance = getDb();
  const rows = instance.prepare(`SELECT * FROM voices WHERE (? = '' OR category = ?) AND (? = '' OR lower(speaker_name || ' ' || accent_dialect || ' ' || tone_tags) LIKE lower(?)) AND (? = '' OR gender = ?) AND (? = '' OR primary_language = ?) AND (? = '' OR lower(accent_dialect) LIKE lower(?)) AND (? = '' OR lower(tone_tags) LIKE lower(?)) ORDER BY favorite DESC, speaker_name ASC`).all(
    filters.category || '', filters.category || '', filters.q || '', `%${filters.q || ''}%`, filters.gender || '', filters.gender || '', filters.language || '', filters.language || '', filters.accent || '', `%${filters.accent || ''}%`, filters.tone || '', `%${filters.tone || ''}%`
  );
  return rows.map(mapRow);
}

export async function upsertVoice(voice: VoiceRecord): Promise<VoiceRecord> {
  const instance = getDb(); const now = new Date().toISOString();
  instance.prepare(`INSERT INTO voices (voice_id,speaker_name,speaker_name_xtts,gender,age_group,primary_language,accent_dialect,tone_tags,engine_compatibility,xtts_embedding_path,bark_prompt_path,preview_audio_url,category,favorite,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(voice_id) DO UPDATE SET speaker_name=excluded.speaker_name,speaker_name_xtts=excluded.speaker_name_xtts,gender=excluded.gender,age_group=excluded.age_group,primary_language=excluded.primary_language,accent_dialect=excluded.accent_dialect,tone_tags=excluded.tone_tags,engine_compatibility=excluded.engine_compatibility,xtts_embedding_path=excluded.xtts_embedding_path,bark_prompt_path=excluded.bark_prompt_path,preview_audio_url=excluded.preview_audio_url,category=excluded.category,favorite=excluded.favorite,updated_at=excluded.updated_at`).run(voice.voice_id,voice.speaker_name,voice.speaker_name_xtts ?? null,voice.gender,voice.age_group,voice.primary_language,voice.accent_dialect,JSON.stringify(voice.tone_tags),JSON.stringify(voice.engine_compatibility),voice.xtts_embedding_path,voice.bark_prompt_path,voice.preview_audio_url,voice.category,voice.favorite ? 1 : 0,now,now);
  return (await listVoices({ q: voice.voice_id }))[0] || voice;
}

export function setFavorite(voiceId: string, favorite: boolean): void {
  getDb().prepare('UPDATE voices SET favorite=?, updated_at=? WHERE voice_id=?').run(favorite ? 1 : 0, new Date().toISOString(), voiceId);
}

export function deleteVoice(voiceId: string): boolean {
  const result = getDb().prepare('DELETE FROM voices WHERE voice_id=?').run(voiceId);
  return Boolean(result && (result as any).changes > 0);
}

export function updateVoiceCategory(voiceId: string, category: 'system' | 'cloned' | 'community'): VoiceRecord | null {
  getDb().prepare('UPDATE voices SET category=?, updated_at=? WHERE voice_id=?').run(category, new Date().toISOString(), voiceId);
  const rows = getDb().prepare('SELECT * FROM voices WHERE voice_id=?').all(voiceId);
  return rows[0] ? mapRow(rows[0]) : null;
}

export { ACTIVE_DB_PATH as CURRENT_DB_PATH };
