# PanelForge Exact Code Change Archive — v1.6.132

**Date:** 2026-12-17 UTC  
**Purpose:** Exact snapshots for AudioDeck API integration tests, dependency lock synchronization, generation typing fix and passing CI.

The archive is self-referential. Its creation is recorded in the changelog and phase delivery log.


## tests/unified-audio-deck-api.test.ts

```text
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer, type Server } from 'node:http';
import { registerUnifiedAudioDeckServices } from '../unified-audio-deck-services.ts';
import { registerCreativeAssetServices } from '../creative-asset-services.ts';
import { registerAudioDeckExportServices } from '../audiodeck-export-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let sidecarServer: Server | undefined;
let baseUrl = '';
let projectId = '';
const synthesizedTexts: string[] = [];

function makeTestWav(): Buffer {
  const channels = 1; const rate = 24000; const bits = 16; const data = Buffer.alloc(rate * channels * bits / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bits / 8, 28); header.writeUInt16LE(channels * bits / 8, 32);
  header.writeUInt16LE(bits, 34); header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-audiodeck-test-'));
  sidecarServer = createServer((request, response) => {
    if (request.url === '/health') { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ ttsReady: true, availableVoices: ['bf_emma'], lang: 'en-gb' })); return; }
    if (request.url === '/tts' && request.method === 'POST') { let body = ''; request.on('data', chunk => { body += String(chunk); }); request.on('end', () => { try { const payload = JSON.parse(body) as { text?: string }; synthesizedTexts.push(payload.text || ''); response.writeHead(200, { 'Content-Type': 'audio/wav' }); response.end(makeTestWav()); } catch { response.writeHead(400).end(); } }); return; }
    response.writeHead(404).end();
  });
  await new Promise<void>(resolve => sidecarServer!.listen(0, '127.0.0.1', resolve));
  const sidecarAddress = sidecarServer.address();
  if (!sidecarAddress || typeof sidecarAddress === 'string') throw new Error('Mock voice sidecar did not bind to a TCP port.');
  process.env.AUDIODECK_KOKORO_SIDECAR_URL = 'http://127.0.0.1:' + sidecarAddress.port;
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = path.join(root, 'projects');
  process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR = path.join(root, 'outputs');
  process.env.UNIFIED_AUDIO_DECK_WORK_DIR = path.join(root, 'work');
  process.env.UNIFIED_AUDIO_DECK_EXPORT_DIR = path.join(root, 'exports');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  const local = () => true;
  registerCreativeAssetServices(app, { isLocalRequest: local });
  registerUnifiedAudioDeckServices(app, { isLocalRequest: local });
  registerAudioDeckExportServices(app, { isLocalRequest: local });
  server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  if (sidecarServer) await new Promise<void>((resolve, reject) => sidecarServer!.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
  for (const key of ['UNIFIED_AUDIO_DECK_PROJECTS_DIR','UNIFIED_AUDIO_DECK_OUTPUT_DIR','UNIFIED_AUDIO_DECK_WORK_DIR','UNIFIED_AUDIO_DECK_EXPORT_DIR','PANELFORGE_CREATIVE_ASSETS_DIR','AUDIODECK_KOKORO_SIDECAR_URL']) delete process.env[key];
});

test('AudioDeck project validation and portable project bundle round-trip', async t => {
  const created = await json<{ project: { id: string; schemaVersion: number; [key: string]: any } }>(
    await fetch(baseUrl + '/api/unified-audio-deck/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'API test project', productionType: 'audiobook' }),
    }),
  );
  projectId = created.project.id;
  assert.equal(created.project.schemaVersion, 1);

  const sceneId = crypto.randomUUID();
  const rowId = crypto.randomUUID();
  const speakerId = crypto.randomUUID();
  const validProject = {
    ...created.project,
    scenes: [{ id: sceneId, title: 'Chapter One', order: 0 }],
    scriptRows: [{ id: rowId, sceneId, order: 0, text: 'Hello PanelForge.', speakerId, status: 'ready', pronunciationOverrides: { PanelForge: 'Panel Forge' } }],
    speakers: [{ id: speakerId, name: 'Narrator', voiceProfileId: 'bf_emma', referenceAssets: [] }],
    timeline: { tracks: [] },
  };

  await t.test('rejects a script row whose scene reference is missing', async () => {
    const invalid = { ...validProject, scriptRows: [{ ...validProject.scriptRows[0], sceneId: crypto.randomUUID() }] };
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: invalid }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json() as { error?: string };
    assert.match(payload.error || '', /scene that no longer exists/i);
  });

  await t.test('saves and reopens a valid script and speaker structure', async () => {
    const saved = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    assert.equal(saved.project.scriptRows.length, 1);
    assert.equal(saved.project.speakers[0].name, 'Narrator');
    const reopened = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId));
    assert.equal(reopened.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(reopened.project.scriptRows[0].pronunciationOverrides.PanelForge, 'Panel Forge');
  });

  await t.test('validates installed voices and generates a WAV take through the local adapter contract', async () => {
    const unavailableVoice = { ...validProject, speakers: [{ ...validProject.speakers[0], voiceProfileId: 'not-installed' }] };
    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: unavailableVoice }),
    }));
    const rejected = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' });
    assert.equal(rejected.status, 400);
    assert.match(((await rejected.json()) as { error?: string }).error || '', /not installed or available/i);

    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' }));
    let job: { id: string; state: string; outputAsset?: { assetId: string; version: number }; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running' || job.state === 'preparing'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Speech generation did not complete.');
    assert.ok(job.outputAsset);
    assert.equal(synthesizedTexts[0], 'Hello Panel Forge.');
    const audio = await fetch(baseUrl + '/api/creative-assets/' + job.outputAsset!.assetId + '/' + job.outputAsset!.version + '/content');
    assert.equal(audio.status, 200);
    assert.ok((await audio.arrayBuffer()).byteLength > 44);
  });

  await t.test('exports and imports an editable portable project bundle', async () => {
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'project-bundle' }),
    }));
    let job: { id: string; state: string; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Project bundle export did not complete.');
    const download = await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id + '/download');
    assert.equal(download.status, 200);
    const bundle = Buffer.from(await download.arrayBuffer());
    assert.ok(bundle.length > 100);
    const imported = await json<{ project: { id: string; name: string; scriptRows: Array<{ text: string }>; generationJobs: Array<{ outputAsset?: { assetId: string; version: number } }> }; importedAssetCount: number }>(
      await fetch(baseUrl + '/api/unified-audio-deck/import-bundle', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: bundle,
      }),
    );
    assert.notEqual(imported.project.id, projectId);
    assert.equal(imported.project.name, 'API test project (Imported)');
    assert.equal(imported.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(imported.importedAssetCount, 1);
    assert.ok(imported.project.generationJobs[0].outputAsset);
  });
});

```


## package.json

```text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

```


## package-lock.json

```text
{
  "name": "react-example",
  "version": "0.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "react-example",
      "version": "0.0.0",
      "dependencies": {
        "@google/genai": "^3.8.0",
        "@tailwindcss/vite": "^4.3.3",
        "@vitejs/plugin-react": "^6.1.1",
        "dotenv": "^17.2.3",
        "express": "^4.21.2",
        "lucide-react": "^0.546.0",
        "motion": "^12.23.24",
        "react": "^19.0.1",
        "react-dom": "^19.0.1",
        "vite": "^8.3.0",
        "playwright-core": "^1.66.0"
      },
      "devDependencies": {
        "@types/express": "^4.17.21",
        "@types/node": "^22.14.0",
        "@types/react": "^19.3.0",
        "@types/react-dom": "^19.3.0",
        "autoprefixer": "^10.4.21",
        "esbuild": "^0.28.0",
        "tailwindcss": "^4.3.3",
        "tsx": "^4.21.0",
        "typescript": "^7.0.2"
      }
    },
    "node_modules/@esbuild/aix-ppc64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/aix-ppc64/-/aix-ppc64-0.28.2.tgz",
      "integrity": "sha512-XExcO+dvLKvVtNTibSTBej1NCAbaGhWn9Ww1ZPx80qsahhPFe/8jgWP0IchNe0F3HwkU7n8ejhH8bjonqht8mQ==",
      "cpu": [
        "ppc64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "aix"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/android-arm": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/android-arm/-/android-arm-0.28.2.tgz",
      "integrity": "sha512-kXXoiPVVGQcnIYGOeaovwOURpniDBpSq4A03qkQ+BMQqtGG6HYap3xne9C1O1yo4TR3qxlCX5IqqmX6fFo2Lqg==",
      "cpu": [
        "arm"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/android-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/android-arm64/-/android-arm64-0.28.2.tgz",
      "integrity": "sha512-5YfKeeI8qWfBZIX+u2xZC3Zlb3Os/gLS2sbEKM+I4ZOcsWmHS2WLysCcQZDAFRslDUU5Oiq44gf6PYN1vGwG5A==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/android-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/android-x64/-/android-x64-0.28.2.tgz",
      "integrity": "sha512-O387ite7SzUyCcy3JQX4P4bLtEA7bLLkx+esve5JHnyYfNTxcVpXZo9jhdB0lTKN44gztELTdU7nS8Nr16Fs1Q==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/darwin-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/darwin-arm64/-/darwin-arm64-0.28.2.tgz",
      "integrity": "sha512-n4KqkOQrraxHJcgjM1RvwbigfQKIKJVpM7xp+KsxiyUSrRdIXnt73VhrPAx0fV44hgfmIVKjxMN9J1t5jySVkw==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/darwin-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/darwin-x64/-/darwin-x64-0.28.2.tgz",
      "integrity": "sha512-uq6suIWYP37qzGddBKPw5QEQPi6HiLGsO7UmkpfyaYNQ3D+rN6w6WfwH+nuqcGXWvawGwxOEroO4YGnFh95azw==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/freebsd-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/freebsd-arm64/-/freebsd-arm64-0.28.2.tgz",
      "integrity": "sha512-n+I0BTSRIoy+d6RPKnEVwql5UwBJolytvY4mAOIEJorKlqgPII8ix6slVVrfZ5Tnj7glIZvloylbB/EJPMWEXw==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/freebsd-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/freebsd-x64/-/freebsd-x64-0.28.2.tgz",
      "integrity": "sha512-78XJTJkvPs0kz2w61301PJjXl4g7q3JqiYMZ/M/yVI73EHBrCRTgkhu9oqG7vPqq+a/yadEW8aD+agKlk5xrmg==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-arm": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-arm/-/linux-arm-0.28.2.tgz",
      "integrity": "sha512-XlDnu2q5yoqems+xay6wSAcg9DDD7K9RLKZEBOMZm3ckNpJBvOX20tSfby8KfrrhINDyv9V2YVZKY/SpoGJI8w==",
      "cpu": [
        "arm"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-arm64/-/linux-arm64-0.28.2.tgz",
      "integrity": "sha512-pW4AC0P3it8c7do9MVM4p51FzHzdM/TZrerurgRcHJ2WTa1VQ1CIq18xncfpBJw4ojkiZZrKW2yIBWBP92j6Ug==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-ia32": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-ia32/-/linux-ia32-0.28.2.tgz",
      "integrity": "sha512-CYbnj78HsIeA+DhgUKgFCfvNsTHFhMMrinUrMZpDXJXKN8T3XViTZ/+wtHeVxEWY8ewSzTFN+nRmSwO2tZaLUQ==",
      "cpu": [
        "ia32"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-loong64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-loong64/-/linux-loong64-0.28.2.tgz",
      "integrity": "sha512-buwkd8nsph4R+ajRvw0qM5Hja/TXQow3ptzWO2EbG/cqcIkHloRrdlBtQlshyYGTNFvfkfJ5tpPLVkY4DtsPfQ==",
      "cpu": [
        "loong64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-mips64el": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-mips64el/-/linux-mips64el-0.28.2.tgz",
      "integrity": "sha512-ZVykbDyk7519VwiNb9Lcj9m8XM6v5V9uKPvrEMkkEedVewf+0itkhahp4HDpgERXhwLRpWFypsGbG/J8s0QjJA==",
      "cpu": [
        "mips64el"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-ppc64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-ppc64/-/linux-ppc64-0.28.2.tgz",
      "integrity": "sha512-CAXl+Dtd9UUuJd8pKKdwh6MLm3MUMiqMPmhZ3tTSXPqfyQ3vDl6R5hZdZ/kYojK4ofXtdfSv1tFq8XzWx3heNQ==",
      "cpu": [
        "ppc64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-riscv64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-riscv64/-/linux-riscv64-0.28.2.tgz",
      "integrity": "sha512-GeXCej4IQtU1B+QlDV8W/RRvbzI3O/Stss+/bCXv4lZls5WGRtu2a+3JkA3i4qIUlMXpcHebWpF8AkJhATowuA==",
      "cpu": [
        "riscv64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-s390x": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-s390x/-/linux-s390x-0.28.2.tgz",
      "integrity": "sha512-3H1weTYZPxt/WOhByszQZybS9w5lKzUn1FDMsgEChbHWQwHYQQRfBxgCcZvPhjHfKyJjIievvMmEUawJrdY9Dg==",
      "cpu": [
        "s390x"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/linux-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/linux-x64/-/linux-x64-0.28.2.tgz",
      "integrity": "sha512-4xTZr1FUmSoQW4XIWmit3tzQrUTZM+N3P0XV8xROKYF50XfI7xeO90+1bZvNwxIufQ9hDQVRJH5YhgPVF8A/HQ==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/netbsd-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/netbsd-arm64/-/netbsd-arm64-0.28.2.tgz",
      "integrity": "sha512-sSATRjPeDBg3pdgHoQfoYBob11Kk1FGa9lui5RIHZCoCkJa9QKlvl3/vKz2usCmYYjs7ymJR/2Nnsqe+Hjt5nw==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "netbsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/netbsd-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/netbsd-x64/-/netbsd-x64-0.28.2.tgz",
      "integrity": "sha512-lqnzCV+mM0gIADaKihiCg6ifgfU2L3h5E33rNQBN1Y4MaVGnzryzmvvf7UHxprpQdE8hpqLolJ9Rl+SkIRDpyw==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "netbsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/openbsd-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/openbsd-arm64/-/openbsd-arm64-0.28.2.tgz",
      "integrity": "sha512-AL2qJILH7lNjrDmCQDvdxMfAUIv8KMNZOvrwAQ8i8//ntL9FflhOyMJ8OZSMBb8/AWXe3/5v5S20y3zCoZWKoQ==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "openbsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/openbsd-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/openbsd-x64/-/openbsd-x64-0.28.2.tgz",
      "integrity": "sha512-QtiuPytchRyC4rwUKhexJdQKvDuZ6hWloi3igqPQNUJCS1/v9EiO3UTOXR6A3FoMo4fnAKbWJdqaIwhOzh8qEw==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "openbsd"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/openharmony-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/openharmony-arm64/-/openharmony-arm64-0.28.2.tgz",
      "integrity": "sha512-WkhYDmpTjLvGlScA1rwjRUmhl4k8oXR3cIbtqWmELgU/dFeHHlEllxDvdWcNJV9rbzCexB5vz8gtNewWLgCT7Q==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "openharmony"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/sunos-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/sunos-x64/-/sunos-x64-0.28.2.tgz",
      "integrity": "sha512-GPMSkTOtMnv2U2F8gxe4Io6qmVs+YKyp832Etqqxr0hFngmXQ3rzwytelm3GIn7T4VviRUlf3sOgBOiTdvaf7g==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "sunos"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/win32-arm64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/win32-arm64/-/win32-arm64-0.28.2.tgz",
      "integrity": "sha512-PIhhEkE9uPBleRBrQEJpUn7MBnibZzbGzYWPmY3x+YoVg/95zbjB4CxPPOQ8l5tYYM4mMaCthF8/1DIfBQQyWQ==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/win32-ia32": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/win32-ia32/-/win32-ia32-0.28.2.tgz",
      "integrity": "sha512-YmJbfTlvU7Sdn9BB+4PRES4oB6pxgS37MAONj+hBr/cpXS1aBPKXxNnDbu+QCWPj0o9dgyxeq79g6c5P8KeuYA==",
      "cpu": [
        "ia32"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@esbuild/win32-x64": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/@esbuild/win32-x64/-/win32-x64-0.28.2.tgz",
      "integrity": "sha512-5ebpxr3nWMzrL/rnUI755Jkuee0bHL/Gq0WTF9lvcpv73wAp5eu8MfBUgWK9bhWvZjj7yX8etf/8tI8Ney695g==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/@google/genai": {
      "version": "3.8.0",
      "resolved": "https://registry.npmjs.org/@google/genai/-/genai-3.8.0.tgz",
      "integrity": "sha512-W5LDN0KLrC4XFePDBPhPh0VbWlL2NmoIWWgV85N9kUFyQ++WjwA3+lFphbk23y0159Auckn4vbPU1EcWcUUYWg==",
      "license": "Apache-2.0",
      "dependencies": {
        "google-auth-library": "^10.3.0",
        "p-retry": "^4.6.2",
        "protobufjs": "^7.6.5",
        "ws": "^8.21.0"
      },
      "engines": {
        "node": ">=22.0.0"
      },
      "peerDependencies": {
        "@modelcontextprotocol/sdk": "^1.25.2"
      },
      "peerDependenciesMeta": {
        "@modelcontextprotocol/sdk": {
          "optional": true
        }
      }
    },
    "node_modules/@jridgewell/gen-mapping": {
      "version": "0.3.13",
      "resolved": "https://registry.npmjs.org/@jridgewell/gen-mapping/-/gen-mapping-0.3.13.tgz",
      "integrity": "sha512-2kkt/7niJ6MgEPxF0bYdQ6etZaA+fQvDcLKckhy1yIQOzaoKjBBjSj63/aLVjYE3qhRt5dvM+uUyfCg6UKCBbA==",
      "license": "MIT",
      "dependencies": {
        "@jridgewell/sourcemap-codec": "^1.5.0",
        "@jridgewell/trace-mapping": "^0.3.24"
      }
    },
    "node_modules/@jridgewell/remapping": {
      "version": "2.3.5",
      "resolved": "https://registry.npmjs.org/@jridgewell/remapping/-/remapping-2.3.5.tgz",
      "integrity": "sha512-LI9u/+laYG4Ds1TDKSJW2YPrIlcVYOwi2fUC6xB43lueCjgxV4lffOCZCtYFiH6TNOX+tQKXx97T4IKHbhyHEQ==",
      "license": "MIT",
      "dependencies": {
        "@jridgewell/gen-mapping": "^0.3.5",
        "@jridgewell/trace-mapping": "^0.3.24"
      }
    },
    "node_modules/@jridgewell/resolve-uri": {
      "version": "3.1.3",
      "resolved": "https://registry.npmjs.org/@jridgewell/resolve-uri/-/resolve-uri-3.1.3.tgz",
      "integrity": "sha512-lhTtjtoEArWBjismtfS761S9Hlyn+nIZqOZVYoZ1Xn82PMNMVnk+jj/NhC4fAXGTs7ydONcJiR5vyQBTMDu27g==",
      "license": "MIT",
      "engines": {
        "node": ">=6.0.0"
      }
    },
    "node_modules/@jridgewell/sourcemap-codec": {
      "version": "1.6.0",
      "resolved": "https://registry.npmjs.org/@jridgewell/sourcemap-codec/-/sourcemap-codec-1.6.0.tgz",
      "integrity": "sha512-T7jf+5zgsZHwNJ4lvQ7/aezbyk0nNX+zJVWpmHA7VYsEx7a7qr5Rg5IbtJFqkgze5Y2sruq1RUY8Q837Od7iFw==",
      "license": "MIT"
    },
    "node_modules/@jridgewell/trace-mapping": {
      "version": "0.3.31",
      "resolved": "https://registry.npmjs.org/@jridgewell/trace-mapping/-/trace-mapping-0.3.31.tgz",
      "integrity": "sha512-zzNR+SdQSDJzc8joaeP8QQoCQr8NuYx2dIIytl1QeBEZHJ9uW6hebsrYgbz8hJwUQao3TWCMtmfV8Nu1twOLAw==",
      "license": "MIT",
      "dependencies": {
        "@jridgewell/resolve-uri": "^3.1.0",
        "@jridgewell/sourcemap-codec": "^1.4.14"
      }
    },
    "node_modules/@oxc-project/types": {
      "version": "0.161.0",
      "resolved": "https://registry.npmjs.org/@oxc-project/types/-/types-0.161.0.tgz",
      "integrity": "sha512-9vJdwWhmlmA/bqykS4fdREI7aDvCjoYucXAB8ARsIZWFLx/1NeNXhTPgQab6ZuDp99exJXBlY1mY/oJf7rXYqg==",
      "license": "MIT",
      "funding": {
        "url": "https://github.com/sponsors/oxc-project"
      }
    },
    "node_modules/@protobufjs/aspromise": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/@protobufjs/aspromise/-/aspromise-1.1.2.tgz",
      "integrity": "sha512-j+gKExEuLmKwvz3OgROXtrJ2UG2x8Ch2YZUxahh+s1F2HZ+wAceUNLkvy6zKCPVRkU++ZWQrdxsUeQXmcg4uoQ==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/base64": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/@protobufjs/base64/-/base64-1.1.2.tgz",
      "integrity": "sha512-AZkcAA5vnN/v4PDqKyMR5lx7hZttPDgClv83E//FMNhR2TMcLUhfRUBHCmSl0oi9zMgDDqRUJkSxO3wm85+XLg==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/codegen": {
      "version": "2.0.5",
      "resolved": "https://registry.npmjs.org/@protobufjs/codegen/-/codegen-2.0.5.tgz",
      "integrity": "sha512-zgXFLzW3Ap33e6d0Wlj4MGIm6Ce8O89n/apUaGNB/jx+hw+ruWEp7EwGUshdLKVRCxZW12fp9r40E1mQrf/34g==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/eventemitter": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/@protobufjs/eventemitter/-/eventemitter-1.1.1.tgz",
      "integrity": "sha512-vW1GmwMZNnL+gMRaovlh9yZX74kc+TTU3FObkkurpMaRtBfLP3ldjS9KQWlwZgraRE0+dheEEoAxdzcJQ8eXZg==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/fetch": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/@protobufjs/fetch/-/fetch-1.1.1.tgz",
      "integrity": "sha512-GpptLrs57adMSuHi3VNj0mAF8dwh36LMaYF6XyJ6JMWlVsc+t42tm1HSEDmOs3A8fC9yyeisgLhsTVQokOZ0zw==",
      "license": "BSD-3-Clause",
      "dependencies": {
        "@protobufjs/aspromise": "^1.1.1"
      }
    },
    "node_modules/@protobufjs/float": {
      "version": "1.0.2",
      "resolved": "https://registry.npmjs.org/@protobufjs/float/-/float-1.0.2.tgz",
      "integrity": "sha512-Ddb+kVXlXst9d+R9PfTIxh1EdNkgoRe5tOX6t01f1lYWOvJnSPDBlG241QLzcyPdoNTsblLUdujGSE4RzrTZGQ==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/path": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/@protobufjs/path/-/path-1.1.2.tgz",
      "integrity": "sha512-6JOcJ5Tm08dOHAbdR3GrvP+yUUfkjG5ePsHYczMFLq3ZmMkAD98cDgcT2iA1lJ9NVwFd4tH/iSSoe44YWkltEA==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/pool": {
      "version": "1.1.0",
      "resolved": "https://registry.npmjs.org/@protobufjs/pool/-/pool-1.1.0.tgz",
      "integrity": "sha512-0kELaGSIDBKvcgS4zkjz1PeddatrjYcmMWOlAuAPwAeccUrPHdUqo/J6LiymHHEiJT5NrF1UVwxY14f+fy4WQw==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@protobufjs/utf8": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/@protobufjs/utf8/-/utf8-1.1.2.tgz",
      "integrity": "sha512-b1UQwcEZ4yCnMCD8DAL1VlbvBJE9/IX4FTIp7BG1xYpf29SLazLSrqUkj4w7Y5y7cCVP6E5tcqqcI0xemPkHug==",
      "license": "BSD-3-Clause"
    },
    "node_modules/@rolldown/binding-android-arm-eabi": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-android-arm-eabi/-/binding-android-arm-eabi-1.4.0.tgz",
      "integrity": "sha512-XvouOmCwiV6erLhn4u3gtzT3RE/tXmtG+0HS4r7t1sbUmSLzK4ZUsi8/dexfb/jGEgmjdh+9vWjsOz6pjpHw0Q==",
      "cpu": [
        "arm"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-android-arm64": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-android-arm64/-/binding-android-arm64-1.4.0.tgz",
      "integrity": "sha512-Yp+iVZ3jPyljcLjH+0uJvcWZ4Gn92+hSoWyEJ76YL7LlPT1D5jxIdhi7tFdAJcszVVHn0bE3XnjWtoeMrQnGjA==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-darwin-arm64": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-darwin-arm64/-/binding-darwin-arm64-1.4.0.tgz",
      "integrity": "sha512-vROGxLbehwpEJznzoVmAt6unArrRCBVTXAaBnldxHCASDhenMULoPjqZzkWwnQ3/20C/pERj/adTTr9PQynl6w==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-darwin-x64": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-darwin-x64/-/binding-darwin-x64-1.4.0.tgz",
      "integrity": "sha512-A12NhHpNYUBQn6zyQ3Di58VvGdcJID2Knd0+fjOiEA9AnOYl/A4D61skc/J/2DNU4XUB6v59ALhuJQwPUFxXXw==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-freebsd-x64": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-freebsd-x64/-/binding-freebsd-x64-1.4.0.tgz",
      "integrity": "sha512-JQEGbCIyh3JiOZwWd4R4AJUSo0g6f4jdsJIkgFizVqw/57rc8j4a3VAw8gJUehSXTH0ZDPSUJWTvuexqZj63lQ==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-arm-gnueabihf": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-arm-gnueabihf/-/binding-linux-arm-gnueabihf-1.4.0.tgz",
      "integrity": "sha512-uIqIOaVL+fXepn9456vCfc6kd1Vej9juCiQHP55tifjtKOvl6k4zVTeEUNcJUHXCSSmDgcTuvMtQU8o9SaDQrQ==",
      "cpu": [
        "arm"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-arm64-gnu": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-arm64-gnu/-/binding-linux-arm64-gnu-1.4.0.tgz",
      "integrity": "sha512-OLLIjbthXdV25tvt0t/Jg1lOQb3BIIBRd3FwBpIR8w5pLJW5RkWwEEU6izcmh8kTBFOz79MKukqNrt5BNuYLCw==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-arm64-musl": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-arm64-musl/-/binding-linux-arm64-musl-1.4.0.tgz",
      "integrity": "sha512-m82cq/8eVjEwNHiqY50PWlMUH7H41PJVuj4B5i6oHjRLvst5uelqfE4ssd+pOcRW0bFn4cyzZ50gXimZghlwSg==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-ppc64-gnu": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-ppc64-gnu/-/binding-linux-ppc64-gnu-1.4.0.tgz",
      "integrity": "sha512-PE0c4F0YSFEu8Ce0QnCoI63gtFQqT2WrJM2PGN3lcR0iXL6CNLMx9h2NrGf4nOWurIvjKBUx8SJ0ol11jNvj+Q==",
      "cpu": [
        "ppc64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-s390x-gnu": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-s390x-gnu/-/binding-linux-s390x-gnu-1.4.0.tgz",
      "integrity": "sha512-dZdyz6Jopus+HPoGUnFu+y2zJoBdueWw+WV1B3nOaKi//sUnxp6gjLNYlb/srfPnFR/aSX4n3JbdhclzZgDRDA==",
      "cpu": [
        "s390x"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-x64-gnu": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-x64-gnu/-/binding-linux-x64-gnu-1.4.0.tgz",
      "integrity": "sha512-ORhO42q6+vHmpu9jns2WB3WoBYGLJLJYqtFJLRow0J+WqdGls0W6WTfYIPS6U0/j4JRzkcdH/KEAi1Pa83mcjQ==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-linux-x64-musl": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-linux-x64-musl/-/binding-linux-x64-musl-1.4.0.tgz",
      "integrity": "sha512-7vfFdVAExGFf2Kh9RDJKtID/M/p/BDohXjWXHonANmFu+cPgYqpTFjsm7KgBkKnBo1LYcz4yTn1QISl+W9GGzw==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-openharmony-arm64": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-openharmony-arm64/-/binding-openharmony-arm64-1.4.0.tgz",
      "integrity": "sha512-xR9cPk5OrPYlvVfbnI9VdomeeGweeuVAlcZ+KepplkhRkmG3+ySWW7tAvdPCfH0qXprZUSYUrK5zeGH8/YsyEw==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "openharmony"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-wasm32-wasi": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-wasm32-wasi/-/binding-wasm32-wasi-1.4.0.tgz",
      "integrity": "sha512-Bi7qc/VJz4duyeXTJ1nI0HO/D+maonNcInrCFx3llXWWVJvZWRWpWUPNnGcdmf9X+cZtX0vJaFWC7dVUKFGpvw==",
      "cpu": [
        "wasm32"
      ],
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "@oxc-project/types": "0.161.0"
      },
      "engines": {
        "node": "^20.19.0 || ^22.13.0 || >=23.5.0"
      }
    },
    "node_modules/@rolldown/binding-win32-arm64-msvc": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-win32-arm64-msvc/-/binding-win32-arm64-msvc-1.4.0.tgz",
      "integrity": "sha512-/MMbq8Mi+juPmbS28EBuGF9ehP3iN2ExyxuZFae8msWHV0bOsxGD4/9GS/awOTy351CakTPUMBWRHFXdKYjFgw==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/binding-win32-x64-msvc": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/@rolldown/binding-win32-x64-msvc/-/binding-win32-x64-msvc-1.4.0.tgz",
      "integrity": "sha512-5o9rlhYacTJjg6lmW/FxDNzVUhXja0OIsEZ0eexT5aauCaFlWu4bv5zCt2ZcXq3Wq2C6RWSEHjBemldmwIOj4A==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      }
    },
    "node_modules/@rolldown/pluginutils": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/@rolldown/pluginutils/-/pluginutils-1.1.2.tgz",
      "integrity": "sha512-9r1cDtD0TxNBF9lVoW3Xj29xy+K+6581w4SN++wpqCDp+PG7i6hL1iU6H3pxy0ULkApALahn4s8uvN/AsKAIWA==",
      "license": "MIT"
    },
    "node_modules/@tailwindcss/node": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/node/-/node-4.3.5.tgz",
      "integrity": "sha512-yT53FzV4ke0cr/BguDxhWMpm5MJu1O2muzk+tKw6lKHjODAsYArBbWwFbJiaksfzFv1tpkO9QHGzmfs1hJT66g==",
      "license": "MIT",
      "dependencies": {
        "@jridgewell/remapping": "^2.3.5",
        "enhanced-resolve": "^5.24.5",
        "jiti": "^2.7.0",
        "lightningcss": "1.33.0",
        "magic-string": "^1.1.0",
        "source-map-js": "^1.2.1",
        "tailwindcss": "4.3.5"
      }
    },
    "node_modules/@tailwindcss/oxide": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide/-/oxide-4.3.5.tgz",
      "integrity": "sha512-PynqGLZsZvwM9tqD/CUxkOIfyd6K5elZ2MooauzJryP/UqXYgi3yYbtt3N0Xe+MHV/eFKPFQCEfIKAqlAS1CBg==",
      "license": "MIT",
      "engines": {
        "node": ">= 20"
      },
      "optionalDependencies": {
        "@tailwindcss/oxide-android-arm64": "4.3.5",
        "@tailwindcss/oxide-darwin-arm64": "4.3.5",
        "@tailwindcss/oxide-darwin-x64": "4.3.5",
        "@tailwindcss/oxide-freebsd-x64": "4.3.5",
        "@tailwindcss/oxide-linux-arm-gnueabihf": "4.3.5",
        "@tailwindcss/oxide-linux-arm64-gnu": "4.3.5",
        "@tailwindcss/oxide-linux-arm64-musl": "4.3.5",
        "@tailwindcss/oxide-linux-x64-gnu": "4.3.5",
        "@tailwindcss/oxide-linux-x64-musl": "4.3.5",
        "@tailwindcss/oxide-wasm32-wasi": "4.3.5",
        "@tailwindcss/oxide-win32-arm64-msvc": "4.3.5",
        "@tailwindcss/oxide-win32-x64-msvc": "4.3.5"
      }
    },
    "node_modules/@tailwindcss/oxide-android-arm64": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-android-arm64/-/oxide-android-arm64-4.3.5.tgz",
      "integrity": "sha512-Se0z5xMqcSQanJD1IYmO0cGpK3iv0fp3ZsIT7xRJZ1Da5PghvNoc46zz4jIQn+aan3dV9T8AermFNN9QPmsh0Q==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-darwin-arm64": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-darwin-arm64/-/oxide-darwin-arm64-4.3.5.tgz",
      "integrity": "sha512-UPrgTDuUbvmqGMZuCnmI3FKee/tYKzKdp00/kuB4oSGB213VYg8QTdF7lVhnPoBXq/mIfJ+ILoBFqNOboWcMwQ==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-darwin-x64": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-darwin-x64/-/oxide-darwin-x64-4.3.5.tgz",
      "integrity": "sha512-E+p7HEtjI0b8D7kbbWxH067cGui6d4c79COGko9fAPVE3rwc1E7ld2HFCbaG86AOGWS5VKQYqZOaf38ya4uxTQ==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-freebsd-x64": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-freebsd-x64/-/oxide-freebsd-x64-4.3.5.tgz",
      "integrity": "sha512-yWEWcWyAG7rWOcTpJTjdhQ3pcaFY2h+0bqTRfgU3G2fz87ZU3AKdvdZKhslD+kyHnjBUWKvNdRYwIYC5dI1tIg==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-linux-arm-gnueabihf": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-arm-gnueabihf/-/oxide-linux-arm-gnueabihf-4.3.5.tgz",
      "integrity": "sha512-WmeVjtJhZlr+smpqcdR2kQkkn6arHIJnUIBxTO2EJcTLGY1ecVXNo2hbSn8xc0IH2aEtys936iMWKGyj0GaKnA==",
      "cpu": [
        "arm"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-linux-arm64-gnu": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-arm64-gnu/-/oxide-linux-arm64-gnu-4.3.5.tgz",
      "integrity": "sha512-DTCSyucc6ShMp1QMqV5R94Z7xlgNgUzkGmFF1rL5HH2Qjy4eSmEqy+YLGkqqYvWa4sILtgrBt1JjRKbneQtiFQ==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-linux-arm64-musl": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-arm64-musl/-/oxide-linux-arm64-musl-4.3.5.tgz",
      "integrity": "sha512-H9lsvO4x9E4nE4Hi8h7NHHw0O/kcVSu+iOyFHNGdYzazGgDjFHZbE6S3hQ8kMcbNXSBlMdNi67LV5EVqtpaJtw==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-linux-x64-gnu": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-gnu/-/oxide-linux-x64-gnu-4.3.5.tgz",
      "integrity": "sha512-4uxQvtBvPuIdl13WfUBj9xMZHH14PtHZ8OZdtLmdyDtG66sCa1t599NZT+jagkUzRtWhuul1qRZQ1nAJscXN5g==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-linux-x64-musl": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-musl/-/oxide-linux-x64-musl-4.3.5.tgz",
      "integrity": "sha512-0JQAzs7jwbA7O6+z/adU+Jk3AXwsu3npAhtr5escXS7TqEqWcaDV7qHuI+0Vy/KQRuVGnLQREcSJWYauyV3oqg==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-wasm32-wasi/-/oxide-wasm32-wasi-4.3.5.tgz",
      "integrity": "sha512-OJhFmlEfdzMr+avACdi40RPtnkW0B6hXyxL/8r+tnEHBWZji36CYRjEXrrvgBmaYsD3oEOBqwYFRKsYvzFe7Bw==",
      "bundleDependencies": [
        "@napi-rs/wasm-runtime",
        "@emnapi/core",
        "@emnapi/runtime",
        "@tybys/wasm-util",
        "@emnapi/wasi-threads",
        "tslib"
      ],
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "@emnapi/core": "^1.11.3",
        "@emnapi/runtime": "^1.11.3",
        "@emnapi/wasi-threads": "^1.2.3",
        "@napi-rs/wasm-runtime": "^1.2.2",
        "@tybys/wasm-util": "^0.10.3",
        "tslib": "^2.8.1"
      },
      "engines": {
        "node": "^20.19.0 || ^22.13.0 || >=23.5.0"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/core": {
      "version": "1.11.3",
      "inBundle": true,
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "@emnapi/wasi-threads": "1.2.3",
        "tslib": "^2.4.0"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/runtime": {
      "version": "1.11.3",
      "inBundle": true,
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "tslib": "^2.4.0"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/wasi-threads": {
      "version": "1.2.3",
      "inBundle": true,
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "tslib": "^2.4.0"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/@napi-rs/wasm-runtime": {
      "version": "1.2.2",
      "inBundle": true,
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "@tybys/wasm-util": "^0.10.3"
      },
      "engines": {
        "node": "^20.19.0 || ^22.13.0 || >=23.5.0"
      },
      "funding": {
        "type": "github",
        "url": "https://github.com/sponsors/Brooooooklyn"
      },
      "peerDependencies": {
        "@emnapi/core": "^1.7.1 || ^2.0.0-alpha.3",
        "@emnapi/runtime": "^1.7.1 || ^2.0.0-alpha.3"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/@tybys/wasm-util": {
      "version": "0.10.3",
      "inBundle": true,
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "tslib": "^2.4.0"
      }
    },
    "node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/tslib": {
      "version": "2.8.1",
      "inBundle": true,
      "license": "0BSD",
      "optional": true
    },
    "node_modules/@tailwindcss/oxide-win32-arm64-msvc": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-win32-arm64-msvc/-/oxide-win32-arm64-msvc-4.3.5.tgz",
      "integrity": "sha512-9o8jgthi+QE5eandnboiJT64VQfnIArfZzSTdgbhEK5aafdiu2jTW9Honi/mwYHxBZuH1vAC57IFyrh+0iK5Gg==",
      "cpu": [
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/oxide-win32-x64-msvc": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-win32-x64-msvc/-/oxide-win32-x64-msvc-4.3.5.tgz",
      "integrity": "sha512-XiKFfIy1RWe7qK4WqByxNW7Oz1/nkOy8o/BWhHminyV1PmpUd8Eedj5v2A8h2kpqeVlz6xRnwk9Fr/ZXNLcZfg==",
      "cpu": [
        "x64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">= 20"
      }
    },
    "node_modules/@tailwindcss/vite": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/@tailwindcss/vite/-/vite-4.3.5.tgz",
      "integrity": "sha512-BCNiY0a1ZjdOHVqw7kyb7U72BwfMF3dfUuN+tQsLWky/J5JOI/r7abibglXfygrZhVO/3u3V+E25kkKTeMkXaQ==",
      "license": "MIT",
      "dependencies": {
        "@tailwindcss/node": "4.3.5",
        "@tailwindcss/oxide": "4.3.5",
        "tailwindcss": "4.3.5"
      },
      "peerDependencies": {
        "vite": "^5.2.0 || ^6 || ^7 || ^8"
      }
    },
    "node_modules/@types/body-parser": {
      "version": "2.2.0",
      "resolved": "https://registry.npmjs.org/@types/body-parser/-/body-parser-2.2.0.tgz",
      "integrity": "sha512-2xqOfKcCjEVvPzOqRa3Db4+CzY45+urO0ib+EvtV5G8z2SRhjVsEI8C6fXZjd0gLEszk27Z3UTpSgTI5Nh5QTg==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/connect": "*",
        "@types/node": "*"
      }
    },
    "node_modules/@types/connect": {
      "version": "3.4.38",
      "resolved": "https://registry.npmjs.org/@types/connect/-/connect-3.4.38.tgz",
      "integrity": "sha512-K6uROf1LD88uDQqJCktA4yzL1YYAK6NgfsI0v/mTgyPKWsX1CnJ0XPSDhViejru1GcRkLWb8RlzFYJRqGUbaug==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/node": "*"
      }
    },
    "node_modules/@types/express": {
      "version": "4.17.25",
      "resolved": "https://registry.npmjs.org/@types/express/-/express-4.17.25.tgz",
      "integrity": "sha512-dVd04UKsfpINUnK0yBoYHDF3xu7xVH4BuDotC/xGuycx4CgbP48X/KF/586bcObxT0HENHXEU8Nqtu6NR+eKhw==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/body-parser": "*",
        "@types/express-serve-static-core": "^4.17.33",
        "@types/qs": "*",
        "@types/serve-static": "^1"
      }
    },
    "node_modules/@types/express-serve-static-core": {
      "version": "4.19.9",
      "resolved": "https://registry.npmjs.org/@types/express-serve-static-core/-/express-serve-static-core-4.19.9.tgz",
      "integrity": "sha512-QP2ESEe/ImWY0HDwNAnK9PvEffUyhLTnWkk7KXzHfyeWAnlrDe1fN77bXl6ia8KT3wPlmA7t9/VPRpnf4Ex9sg==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/node": "*",
        "@types/qs": "*",
        "@types/range-parser": "*",
        "@types/send": "*"
      }
    },
    "node_modules/@types/http-errors": {
      "version": "2.0.5",
      "resolved": "https://registry.npmjs.org/@types/http-errors/-/http-errors-2.0.5.tgz",
      "integrity": "sha512-r8Tayk8HJnX0FztbZN7oVqGccWgw98T/0neJphO91KkmOzug1KkofZURD4UaD5uH8AqcFLfdPErnBod0u71/qg==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/@types/mime": {
      "version": "1.3.5",
      "resolved": "https://registry.npmjs.org/@types/mime/-/mime-1.3.5.tgz",
      "integrity": "sha512-/pyBZWSLD2n0dcHE3hq8s8ZvcETHtEuF+3E7XVt0Ig2nvsVQXdghHVcEkIWjy9A0wKfTn97a/PSDYohKIlnP/w==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/@types/node": {
      "version": "22.20.7",
      "resolved": "https://registry.npmjs.org/@types/node/-/node-22.20.7.tgz",
      "integrity": "sha512-F/Mcc4pD3YwXQCG50hb8BjB5RmrOere6hge7n2XHf0V8tpkZOVEjwYv9Ql7n0MpMn8Bv7+q12P9w6UHsBm0Sfw==",
      "license": "MIT",
      "dependencies": {
        "undici-types": "~6.21.0"
      }
    },
    "node_modules/@types/qs": {
      "version": "6.15.1",
      "resolved": "https://registry.npmjs.org/@types/qs/-/qs-6.15.1.tgz",
      "integrity": "sha512-GZHUBZR9hckSUhrxmp1nG6NwdpM9fCunJwyThLW1X3AyHgd9IlHb6VANpQQqDr2o/qQp6McZ3y/IA2rVzKzSbw==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/@types/range-parser": {
      "version": "1.2.7",
      "resolved": "https://registry.npmjs.org/@types/range-parser/-/range-parser-1.2.7.tgz",
      "integrity": "sha512-hKormJbkJqzQGhziax5PItDUTMAM9uE2XXQmM37dyd4hVM+5aVl7oVxMVUiVQn2oCQFN/LKCZdvSM0pFRqbSmQ==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/@types/react": {
      "version": "19.3.3",
      "resolved": "https://registry.npmjs.org/@types/react/-/react-19.3.3.tgz",
      "integrity": "sha512-K8uWpJc4teiuOPdiP1umjeA9rGMgVPiXuoL66fcS1QlwBT1WMqY8PORmub9FadopIs+RCW6siYEs7Lpq+vDlog==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "csstype": "^3.2.2"
      }
    },
    "node_modules/@types/react-dom": {
      "version": "19.3.0",
      "resolved": "https://registry.npmjs.org/@types/react-dom/-/react-dom-19.3.0.tgz",
      "integrity": "sha512-ZI7bU42mZXXKHn/qNLEw2IrbiINU7X5+vfgdixBHkCNpYWXjKgfQ/P+uyGb5CjOLB9UcnTeg3rylQtV2hym44Q==",
      "dev": true,
      "license": "MIT",
      "peerDependencies": {
        "@types/react": "^19.3.0"
      }
    },
    "node_modules/@types/retry": {
      "version": "0.12.0",
      "resolved": "https://registry.npmjs.org/@types/retry/-/retry-0.12.0.tgz",
      "integrity": "sha512-wWKOClTTiizcZhXnPY4wikVAwmdYHp8q6DmC+EJUzAMsycb7HB32Kh9RN4+0gExjmPmZSAQjgURXIGATPegAvA==",
      "license": "MIT"
    },
    "node_modules/@types/send": {
      "version": "1.2.1",
      "resolved": "https://registry.npmjs.org/@types/send/-/send-1.2.1.tgz",
      "integrity": "sha512-arsCikDvlU99zl1g69TcAB3mzZPpxgw0UQnaHeC1Nwb015xp8bknZv5rIfri9xTOcMuaVgvabfIRA7PSZVuZIQ==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/node": "*"
      }
    },
    "node_modules/@types/serve-static": {
      "version": "1.15.10",
      "resolved": "https://registry.npmjs.org/@types/serve-static/-/serve-static-1.15.10.tgz",
      "integrity": "sha512-tRs1dB+g8Itk72rlSI2ZrW6vZg0YrLI81iQSTkMmOqnqCaNr/8Ek4VwWcN5vZgCYWbg/JJSGBlUaYGAOP73qBw==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/http-errors": "*",
        "@types/node": "*",
        "@types/send": "<1"
      }
    },
    "node_modules/@types/serve-static/node_modules/@types/send": {
      "version": "0.17.6",
      "resolved": "https://registry.npmjs.org/@types/send/-/send-0.17.6.tgz",
      "integrity": "sha512-Uqt8rPBE8SY0RK8JB1EzVOIZ32uqy8HwdxCnoCOsYrvnswqmFZ/k+9Ikidlk/ImhsdvBsloHbAlewb2IEBV/Og==",
      "dev": true,
      "license": "MIT",
      "dependencies": {
        "@types/mime": "^1",
        "@types/node": "*"
      }
    },
    "node_modules/@typescript/typescript-aix-ppc64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-aix-ppc64/-/typescript-aix-ppc64-7.0.2.tgz",
      "integrity": "sha512-MTKKkWB7p/0E9xi1d1tHtZ5PiLkGEMIq88pK2CubZjOsLtYTLqhgIgi6zepFa+9GHZ6h05NMCkQxGKiPXMxXtQ==",
      "cpu": [
        "ppc64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "aix"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-darwin-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-darwin-arm64/-/typescript-darwin-arm64-7.0.2.tgz",
      "integrity": "sha512-gowzar9MwS/aRWp6f3a4KUqzRjAZjOsmGNCM6LcTgXum+dBfgsBVMN+AgvOCCbguXyick6LJhpBszxMebJ8syA==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-darwin-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-darwin-x64/-/typescript-darwin-x64-7.0.2.tgz",
      "integrity": "sha512-SZ9xZInqApNlNGc9s0W1VSsktYSOe9cFqNOIqmN1Gs8SmkjKZYFt017G4VwPxASInODuAdbTW7sXiFUf893RgA==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-freebsd-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-freebsd-arm64/-/typescript-freebsd-arm64-7.0.2.tgz",
      "integrity": "sha512-W5NH4y/J0plIIS5b2xvTEkU7JFxyqdMAOgf+Ilhl0vHQXKO5dZoxd+C/jEtq56c4F3wk71RB4BMRQ2XdI+bwYQ==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-freebsd-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-freebsd-x64/-/typescript-freebsd-x64-7.0.2.tgz",
      "integrity": "sha512-UMGDx5sTpzNw3WiPebH7l90IWfJggEd+egHt/q6p7/Cm3zqoV7VxkGXt+3DxPIw8CcmvAB0j3sVVfbhX+M4Tpw==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-arm": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-arm/-/typescript-linux-arm-7.0.2.tgz",
      "integrity": "sha512-gffT3xPz9sR7j/YJExkyPntrI0P2EP9XbOyWzth2/Gs0RstK+90RBcO0ncXoXy/beYll1SXw846Nf2zdnEz0QQ==",
      "cpu": [
        "arm"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-arm64/-/typescript-linux-arm64-7.0.2.tgz",
      "integrity": "sha512-Qh4eU4/y3yDjnfjjyPYihMj5/ODIlmt+Bzu17OI+fiSRDW57QmU5SiN63exPRNJPKUzcc1INa1NXdrJ+MqHjUQ==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-loong64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-loong64/-/typescript-linux-loong64-7.0.2.tgz",
      "integrity": "sha512-uEHck9i8hoAzXPiYRib1O7miOnz23SxIeVl6F4LXox+qov1K35jHcEW6VHKvZI+pyvl7fZEP4MCU5LYvIq1GuQ==",
      "cpu": [
        "loong64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-mips64el": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-mips64el/-/typescript-linux-mips64el-7.0.2.tgz",
      "integrity": "sha512-R4KvAMnE43W5Qeqb0Ly56O3mWMWIAgsMyz36DCaycd5nbg/9kzm0liw3JocfRqyJY0KPmzFjbswozXyW0DnIYA==",
      "cpu": [
        "mips64el"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-ppc64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-ppc64/-/typescript-linux-ppc64-7.0.2.tgz",
      "integrity": "sha512-DORx5b3sd/4S7eayxm4FQv+A7CrkUIGRaHiwI8oiHTAI1fAPWhF4J0vAlkC8biAlHSVVwxMQ3tjZ2/DVbnQiiA==",
      "cpu": [
        "ppc64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-riscv64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-riscv64/-/typescript-linux-riscv64-7.0.2.tgz",
      "integrity": "sha512-wf0jqEDOjrPRnKwYRyyJDRo11KMbvMFrU+q4zqKyChODBzvlkbhNQfKvLxQCcwTpdDaXSHZTVuh0JoCrKCUMHQ==",
      "cpu": [
        "riscv64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-s390x": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-s390x/-/typescript-linux-s390x-7.0.2.tgz",
      "integrity": "sha512-IkwJc3L7yhytWd/ewjyxNDfOmswCm9GWMJT/ue/dU4aZNbwZeYAetq42VyLmsmSjvoX7z74X6ZaYCtzAr0EuGw==",
      "cpu": [
        "s390x"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-linux-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-linux-x64/-/typescript-linux-x64-7.0.2.tgz",
      "integrity": "sha512-EYdf2cNg7rgCWJnxCdJ+F3V39O8ihb37eHAu1LK8oAFizgTQbPOK7zHHXbPt8rX24COqODXeI3sIf0fCXG7H/A==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-netbsd-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-netbsd-arm64/-/typescript-netbsd-arm64-7.0.2.tgz",
      "integrity": "sha512-+polYF4MF04aPpO5FTkHran9yUQDSXqy5GiSDKpsll5jy3l3+g9QLhpf39T+ePtefhXLOGrLl0QIjkQP6VnelA==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "netbsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-netbsd-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-netbsd-x64/-/typescript-netbsd-x64-7.0.2.tgz",
      "integrity": "sha512-8YIT0EHM/3dq10ZOVF/A7pc/YSMtbcecct4rWtexrnSCHOPcpC2KTLXfTCR6vDpnSiY12heNb1GiN/wu+T/FyA==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "netbsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-openbsd-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-openbsd-arm64/-/typescript-openbsd-arm64-7.0.2.tgz",
      "integrity": "sha512-APT8+ClYnuYm1u9+kgGXoMj2VzWzcymwh2gNSQVySHfkRDGOTVkoWLjCmOQSaO+PoqQ57B0flRp9SA+7GnnkzQ==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "openbsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-openbsd-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-openbsd-x64/-/typescript-openbsd-x64-7.0.2.tgz",
      "integrity": "sha512-yX7s+Q0Dln0Dt9tEzZsAjXXR/+ytBM7AlglaqyeMPxQszJ1JhlJdZ6jLA+IzldHtflX81em7lDao1xXu+aRRkg==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "openbsd"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-sunos-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-sunos-x64/-/typescript-sunos-x64-7.0.2.tgz",
      "integrity": "sha512-dLJDGaLZ1D4HPQn62u1n8mBDkJREwMsAkCdkwd4Ieqw+x3TUyTsqY0YiBCtE6H6OzzgGk3iuZ3vFWRS+E8/d1g==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "sunos"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-win32-arm64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-win32-arm64/-/typescript-win32-arm64-7.0.2.tgz",
      "integrity": "sha512-Gyl1Vy6OsWesLzmq+EP0Fb7b4Nid5232AvcA2SFcdYreldpNtYFFofPjnt62y9hQy7VTaZp65ICJjuAQRaVcIQ==",
      "cpu": [
        "arm64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@typescript/typescript-win32-x64": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/@typescript/typescript-win32-x64/-/typescript-win32-x64-7.0.2.tgz",
      "integrity": "sha512-0BQ3HkAHHlKLSp1qRvf3SUhGpGsDuhB/jgFw75guyqbxJqEaS0Cw/VFO8i2nHglJUzQCRtMMR/IBAKE3ETMC4g==",
      "cpu": [
        "x64"
      ],
      "dev": true,
      "license": "Apache-2.0",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=16.20.0"
      }
    },
    "node_modules/@vitejs/plugin-react": {
      "version": "6.3.1",
      "resolved": "https://registry.npmjs.org/@vitejs/plugin-react/-/plugin-react-6.3.1.tgz",
      "integrity": "sha512-kYc/mQZ8hnpFXNJXdrbm6kUbLya+V+Q5o3V2j06tR+4lVSyY9Pgx0eBw+eYTVseNUiMY2hr/3PM/EHVOYNKuHw==",
      "license": "MIT",
      "dependencies": {
        "@rolldown/pluginutils": "^1.1.1"
      },
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      },
      "peerDependencies": {
        "@rolldown/plugin-babel": "^0.1.7 || ^0.2.0 || ^0.3.0",
        "babel-plugin-react-compiler": "^1.0.0",
        "oxc-transform-react": ">=0.152.0 <0.157.0",
        "vite": "^8.0.0"
      },
      "peerDependenciesMeta": {
        "@rolldown/plugin-babel": {
          "optional": true
        },
        "babel-plugin-react-compiler": {
          "optional": true
        },
        "oxc-transform-react": {
          "optional": true
        }
      }
    },
    "node_modules/accepts": {
      "version": "1.3.9",
      "resolved": "https://registry.npmjs.org/accepts/-/accepts-1.3.9.tgz",
      "integrity": "sha512-rE953YTErUDjIGLSJLf0OXT8AsdAFY8mI6ghNtJxWLNz5LqNYWCIJ8QfIZlDQI+QtmVUOGB59UrxMVdZ1Kni9Q==",
      "license": "MIT",
      "dependencies": {
        "mime-types": "~2.1.34",
        "negotiator": "~0.6.5"
      },
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/agent-base": {
      "version": "7.1.4",
      "resolved": "https://registry.npmjs.org/agent-base/-/agent-base-7.1.4.tgz",
      "integrity": "sha512-MnA+YT8fwfJPgBx3m60MNqakm30XOkyIoH1y6huTQvC0PwZG7ki8NacLBcrPbNoo8vEZy7Jpuk7+jMO+CUovTQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 14"
      }
    },
    "node_modules/array-flatten": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/array-flatten/-/array-flatten-1.1.1.tgz",
      "integrity": "sha512-PCVAQswWemu6UdxsDFFX/+gVeYqKAod3D3UVm91jHwynguOwAvYPhx8nNlM++NqRcK6CxxpUafjmhIdKiHibqg==",
      "license": "MIT"
    },
    "node_modules/autoprefixer": {
      "version": "10.7.1",
      "resolved": "https://registry.npmjs.org/autoprefixer/-/autoprefixer-10.7.1.tgz",
      "integrity": "sha512-31gytPEDUG/d6BMWYKP32EyyLmA0fxcR1sRuLsaOXrxq4qNVFcRLx9SUuWRqqoNzpynlxcyDHvCuOMjnWNJ9mQ==",
      "dev": true,
      "funding": [
        {
          "type": "opencollective",
          "url": "https://opencollective.com/postcss/"
        },
        {
          "type": "tidelift",
          "url": "https://tidelift.com/funding/github/npm/autoprefixer"
        },
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "MIT",
      "dependencies": {
        "browserslist": "^4.29.6",
        "caniuse-lite": "^1.0.30001828",
        "fraction.js": "^5.3.4",
        "picocolors": "^1.1.1",
        "postcss-value-parser": "^4.2.0"
      },
      "bin": {
        "autoprefixer": "bin/autoprefixer"
      },
      "engines": {
        "node": "^10 || ^12 || >=14"
      },
      "peerDependencies": {
        "postcss": "^8.1.0"
      }
    },
    "node_modules/base64-js": {
      "version": "1.5.1",
      "resolved": "https://registry.npmjs.org/base64-js/-/base64-js-1.5.1.tgz",
      "integrity": "sha512-AKpaYlHn8t4SVbOHCy+b5+KKgvR4vrsD8vbvrbiQJps7fKDTkjkDry6ji0rUJjC0kzbNePLwzxq8iypo41qeWA==",
      "funding": [
        {
          "type": "github",
          "url": "https://github.com/sponsors/feross"
        },
        {
          "type": "patreon",
          "url": "https://www.patreon.com/feross"
        },
        {
          "type": "consulting",
          "url": "https://feross.org/support"
        }
      ],
      "license": "MIT"
    },
    "node_modules/baseline-browser-mapping": {
      "version": "2.11.43",
      "resolved": "https://registry.npmjs.org/baseline-browser-mapping/-/baseline-browser-mapping-2.11.43.tgz",
      "integrity": "sha512-eIcauK+vxL4+QPckplIkzxBlJtVec3UlcoOQJIDr43rq+SmUTdfw/qzGx7MqjBYoE5VbwyZU4QYP7qlm9wI+9w==",
      "dev": true,
      "license": "Apache-2.0",
      "bin": {
        "baseline-browser-mapping": "dist/cli.cjs"
      },
      "engines": {
        "node": ">=6.0.0"
      }
    },
    "node_modules/bignumber.js": {
      "version": "9.3.1",
      "resolved": "https://registry.npmjs.org/bignumber.js/-/bignumber.js-9.3.1.tgz",
      "integrity": "sha512-Ko0uX15oIUS7wJ3Rb30Fs6SkVbLmPBAKdlm7q9+ak9bbIeFf0MwuBsQV6z7+X768/cHsfg+WlysDWJcmthjsjQ==",
      "license": "MIT",
      "engines": {
        "node": "*"
      }
    },
    "node_modules/body-parser": {
      "version": "1.20.9",
      "resolved": "https://registry.npmjs.org/body-parser/-/body-parser-1.20.9.tgz",
      "integrity": "sha512-FISIQxV5u91Y9gvuFq3q/tA/qTqLJn3AhRcEvyozyhJTh5OBFFtv827AdHU7Rbyct4r+Ba1/99oFa1Y3yuFsdw==",
      "license": "MIT",
      "dependencies": {
        "bytes": "~3.1.2",
        "content-type": "~1.0.5",
        "debug": "2.6.9",
        "depd": "2.0.0",
        "destroy": "~1.2.0",
        "http-errors": "~2.0.1",
        "iconv-lite": "~0.4.24",
        "on-finished": "~2.4.1",
        "qs": "~6.16.0",
        "raw-body": "~2.5.3",
        "type-is": "~1.6.18",
        "unpipe": "~1.0.0"
      },
      "engines": {
        "node": ">= 0.8",
        "npm": "1.2.8000 || >= 1.4.16"
      }
    },
    "node_modules/browserslist": {
      "version": "4.29.6",
      "resolved": "https://registry.npmjs.org/browserslist/-/browserslist-4.29.6.tgz",
      "integrity": "sha512-CmVVIQ3RVc5HxYEc9X84GvxK/C8C1wH8TlKAiO7uTxF8PDwt7r8t9Qk3J9NkMOVzX5O/HbLv3yzxZg9HPrnI9w==",
      "dev": true,
      "funding": [
        {
          "type": "opencollective",
          "url": "https://opencollective.com/browserslist"
        },
        {
          "type": "tidelift",
          "url": "https://tidelift.com/funding/github/npm/browserslist"
        },
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "MIT",
      "dependencies": {
        "baseline-browser-mapping": "^2.11.37",
        "caniuse-lite": "^1.0.30001826",
        "electron-to-chromium": "^1.5.486",
        "node-releases": "^2.0.64",
        "update-browserslist-db": "^1.4.0"
      },
      "bin": {
        "browserslist": "cli.js"
      },
      "engines": {
        "node": "^6 || ^7 || ^8 || ^9 || ^10 || ^11 || ^12 || >=13.7"
      }
    },
    "node_modules/buffer-equal-constant-time": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/buffer-equal-constant-time/-/buffer-equal-constant-time-1.0.1.tgz",
      "integrity": "sha512-zRpUiDwd/xk6ADqPMATG8vc9VPrkck7T07OIx0gnjmJAnHnTVXNQG3vfvWNuiZIkwu9KrKdA1iJKfsfTVxE6NA==",
      "license": "BSD-3-Clause"
    },
    "node_modules/bytes": {
      "version": "3.1.2",
      "resolved": "https://registry.npmjs.org/bytes/-/bytes-3.1.2.tgz",
      "integrity": "sha512-/Nf7TyzTx6S3yRJObOAV7956r8cr2+Oj8AC5dt8wSP3BQAoeX58NoHyCU8P8zGkNXStjTSi6fzO6F0pBdcYbEg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/call-bind-apply-helpers": {
      "version": "1.0.2",
      "resolved": "https://registry.npmjs.org/call-bind-apply-helpers/-/call-bind-apply-helpers-1.0.2.tgz",
      "integrity": "sha512-Sp1ablJ0ivDkSzjcaJdxEunN5/XvksFJ2sMBFfq6x0ryhQV/2b/KwFe21cMpmHtPOSij8K99/wSfoEuTObmuMQ==",
      "license": "MIT",
      "dependencies": {
        "es-errors": "^1.3.0",
        "function-bind": "^1.1.2"
      },
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/call-bound": {
      "version": "1.0.4",
      "resolved": "https://registry.npmjs.org/call-bound/-/call-bound-1.0.4.tgz",
      "integrity": "sha512-+ys997U96po4Kx/ABpBCqhA9EuxJaQWDQg7295H4hBphv3IZg0boBKuwYpt4YXp6MZ5AmZQnU/tyMTlRpaSejg==",
      "license": "MIT",
      "dependencies": {
        "call-bind-apply-helpers": "^1.0.2",
        "get-intrinsic": "^1.3.0"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/caniuse-lite": {
      "version": "1.0.30001832",
      "resolved": "https://registry.npmjs.org/caniuse-lite/-/caniuse-lite-1.0.30001832.tgz",
      "integrity": "sha512-0KbDOsXFf/+Ix/qEevRwpAiXFlsOzDcLU0dJsM9uc8G4q+6lzuJ60mz0qZoRPmdXD4lrd6Vl5iC1fn1zw8Qgvw==",
      "dev": true,
      "funding": [
        {
          "type": "opencollective",
          "url": "https://opencollective.com/browserslist"
        },
        {
          "type": "tidelift",
          "url": "https://tidelift.com/funding/github/npm/caniuse-lite"
        },
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "CC-BY-4.0"
    },
    "node_modules/content-disposition": {
      "version": "0.5.4",
      "resolved": "https://registry.npmjs.org/content-disposition/-/content-disposition-0.5.4.tgz",
      "integrity": "sha512-FveZTNuGw04cxlAiWbzi6zTAL/lhehaWbTtgluJh4/E95DqMwTmha3KZN1aAWA8cFIhHzMZUvLevkw5Rqk+tSQ==",
      "license": "MIT",
      "dependencies": {
        "safe-buffer": "5.2.1"
      },
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/content-type": {
      "version": "1.0.5",
      "resolved": "https://registry.npmjs.org/content-type/-/content-type-1.0.5.tgz",
      "integrity": "sha512-nTjqfcBFEipKdXCv4YDQWCfmcLZKm81ldF0pAopTvyrFGVbcR6P/VAAd5G7N+0tTr8QqiU0tFadD6FK4NtJwOA==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/cookie": {
      "version": "0.7.2",
      "resolved": "https://registry.npmjs.org/cookie/-/cookie-0.7.2.tgz",
      "integrity": "sha512-yki5XnKuf750l50uGTllt6kKILY4nQ1eNIQatoXEByZ5dWgnKqbnqmTrBE5B4N7lrMJKQ2ytWMiTO2o0v6Ew/w==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/cookie-signature": {
      "version": "1.0.7",
      "resolved": "https://registry.npmjs.org/cookie-signature/-/cookie-signature-1.0.7.tgz",
      "integrity": "sha512-NXdYc3dLr47pBkpUCHtKSwIOQXLVn8dZEuywboCOJY/osA0wFSLlSawr3KN8qXJEyX66FcONTH8EIlVuK0yyFA==",
      "license": "MIT"
    },
    "node_modules/csstype": {
      "version": "3.2.4",
      "resolved": "https://registry.npmjs.org/csstype/-/csstype-3.2.4.tgz",
      "integrity": "sha512-PoKaoPzQapnEoqUSnHx1u6W6ku8CVEgKsnpmmzU3m1nwkidpPBQ8V/Zq2+bWNrsOKoKLwTGdbx6xF7BXP1zLVQ==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/data-uri-to-buffer": {
      "version": "4.0.1",
      "resolved": "https://registry.npmjs.org/data-uri-to-buffer/-/data-uri-to-buffer-4.0.1.tgz",
      "integrity": "sha512-0R9ikRb668HB7QDxT1vkpuUBtqc53YyAwMwGeUFKRojY/NWKvdZ+9UYtRfGmhqNbRkTSVpMbmyhXipFFv2cb/A==",
      "license": "MIT",
      "engines": {
        "node": ">= 12"
      }
    },
    "node_modules/debug": {
      "version": "2.6.9",
      "resolved": "https://registry.npmjs.org/debug/-/debug-2.6.9.tgz",
      "integrity": "sha512-bC7ElrdJaJnPbAP+1EotYvqZsb3ecl5wi6Bfi6BJTUcNowp6cvspg0jXznRTKDjm/E7AdgFBVeAPVMNcKGsHMA==",
      "license": "MIT",
      "dependencies": {
        "ms": "2.0.0"
      }
    },
    "node_modules/depd": {
      "version": "2.0.0",
      "resolved": "https://registry.npmjs.org/depd/-/depd-2.0.0.tgz",
      "integrity": "sha512-g7nH6P6dyDioJogAAGprGpCtVImJhpPk/roCzdb3fIh61/s/nPsfR6onyMwkCAR/OlC3yBC0lESvUoQEAssIrw==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/destroy": {
      "version": "1.2.0",
      "resolved": "https://registry.npmjs.org/destroy/-/destroy-1.2.0.tgz",
      "integrity": "sha512-2sJGJTaXIIaR1w4iJSNoN0hnMY7Gpc/n8D4qSCJw8QqFWXf7cuAgnEHxBpweaVcPevC2l3KpjYCx3NypQQgaJg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8",
        "npm": "1.2.8000 || >= 1.4.16"
      }
    },
    "node_modules/detect-libc": {
      "version": "2.1.2",
      "resolved": "https://registry.npmjs.org/detect-libc/-/detect-libc-2.1.2.tgz",
      "integrity": "sha512-Btj2BOOO83o3WyH59e8MgXsxEQVcarkUOpEYrubB0urwnN10yQ364rsiByU11nZlqWYZm05i/of7io4mzihBtQ==",
      "license": "Apache-2.0",
      "engines": {
        "node": ">=8"
      }
    },
    "node_modules/dotenv": {
      "version": "17.4.2",
      "resolved": "https://registry.npmjs.org/dotenv/-/dotenv-17.4.2.tgz",
      "integrity": "sha512-nI4U3TottKAcAD9LLud4Cb7b2QztQMUEfHbvhTH09bqXTxnSie8WnjPALV/WMCrJZ6UV/qHJ6L03OqO3LcdYZw==",
      "license": "BSD-2-Clause",
      "engines": {
        "node": ">=12"
      },
      "funding": {
        "url": "https://dotenvx.com"
      }
    },
    "node_modules/dunder-proto": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/dunder-proto/-/dunder-proto-1.0.1.tgz",
      "integrity": "sha512-KIN/nDJBQRcXw0MLVhZE9iQHmG68qAVIBg9CqmUYjmQIhgij9U5MFvrqkUL5FbtyyzZuOeOt0zdeRe4UY7ct+A==",
      "license": "MIT",
      "dependencies": {
        "call-bind-apply-helpers": "^1.0.1",
        "es-errors": "^1.3.0",
        "gopd": "^1.2.0"
      },
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/ecdsa-sig-formatter": {
      "version": "1.0.11",
      "resolved": "https://registry.npmjs.org/ecdsa-sig-formatter/-/ecdsa-sig-formatter-1.0.11.tgz",
      "integrity": "sha512-nagl3RYrbNv6kQkeJIpt6NJZy8twLB/2vtz6yN9Z4vRKHN4/QZJIEbqohALSgwKdnksuY3k5Addp5lg8sVoVcQ==",
      "license": "Apache-2.0",
      "dependencies": {
        "safe-buffer": "^5.0.1"
      }
    },
    "node_modules/ee-first": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/ee-first/-/ee-first-1.1.1.tgz",
      "integrity": "sha512-WMwm9LhRUo+WUaRN+vRuETqG89IgZphVSNkdFgeb6sS/E4OrDIN7t48CAewSHXc6C8lefD8KKfr5vY61brQlow==",
      "license": "MIT"
    },
    "node_modules/electron-to-chromium": {
      "version": "1.5.504",
      "resolved": "https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.504.tgz",
      "integrity": "sha512-O0cyU+BBK9YG23S9lMVw0fshIhB/RKuQCs8pgeefj7YltmFlSrqLMDyiQHBP8xWlg+mhdE3lZsmwTrQm9CtTWA==",
      "dev": true,
      "license": "ISC"
    },
    "node_modules/encodeurl": {
      "version": "2.0.3",
      "resolved": "https://registry.npmjs.org/encodeurl/-/encodeurl-2.0.3.tgz",
      "integrity": "sha512-mIteYONiEfc4xWf2F1WXovh1c8npzS00vNeiUPdwFF+QlVJni+gNvpQltLMQhob8rew/bWWc/bGTuUr0EUGt0w==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/express"
      }
    },
    "node_modules/enhanced-resolve": {
      "version": "5.27.2",
      "resolved": "https://registry.npmjs.org/enhanced-resolve/-/enhanced-resolve-5.27.2.tgz",
      "integrity": "sha512-Cpp3nuaI7ZdgEsvVP6zzk08uxrfGTSUnDwijv6PZfe8qHjcUYv5X9bJF71WTt5HwOeaeVandf9zACK4jcWroNw==",
      "license": "MIT",
      "dependencies": {
        "graceful-fs": "^4.2.4",
        "tapable": "^2.3.3"
      },
      "engines": {
        "node": ">=10.13.0"
      }
    },
    "node_modules/es-define-property": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/es-define-property/-/es-define-property-1.0.1.tgz",
      "integrity": "sha512-e3nRfgfUZ4rNGL232gUgX06QNyyez04KdjFrF+LTRoOXmrOgFKDg4BCdsjW8EnT69eqdYGmRpJwiPVYNrCaW3g==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/es-errors": {
      "version": "1.3.0",
      "resolved": "https://registry.npmjs.org/es-errors/-/es-errors-1.3.0.tgz",
      "integrity": "sha512-Zf5H2Kxt2xjTvbJvP2ZWLEICxA6j+hAmMzIlypy4xcBg1vKVnx89Wy0GbS+kf5cwCVFFzdCFh2XSCFNULS6csw==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/es-object-atoms": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/es-object-atoms/-/es-object-atoms-1.1.2.tgz",
      "integrity": "sha512-HWcBoN6NileqtSydK2FqHbS/LoDd2pqrnQHLyJzBj4kOp/ky2MWMN694xOfkK8/SnUsW2DH7EfyVlydKCsm1Zw==",
      "license": "MIT",
      "dependencies": {
        "es-errors": "^1.3.0"
      },
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/esbuild": {
      "version": "0.28.2",
      "resolved": "https://registry.npmjs.org/esbuild/-/esbuild-0.28.2.tgz",
      "integrity": "sha512-HKVLS8dvII+xoKW9kmqxbRKrnWEXfJJr/FZhhJmiqIB0e053QNYFqOBouTMO/k5sID4MvCiUCvv8b9M4h32wIA==",
      "devOptional": true,
      "hasInstallScript": true,
      "license": "MIT",
      "bin": {
        "esbuild": "bin/esbuild"
      },
      "engines": {
        "node": ">=18"
      },
      "optionalDependencies": {
        "@esbuild/aix-ppc64": "0.28.2",
        "@esbuild/android-arm": "0.28.2",
        "@esbuild/android-arm64": "0.28.2",
        "@esbuild/android-x64": "0.28.2",
        "@esbuild/darwin-arm64": "0.28.2",
        "@esbuild/darwin-x64": "0.28.2",
        "@esbuild/freebsd-arm64": "0.28.2",
        "@esbuild/freebsd-x64": "0.28.2",
        "@esbuild/linux-arm": "0.28.2",
        "@esbuild/linux-arm64": "0.28.2",
        "@esbuild/linux-ia32": "0.28.2",
        "@esbuild/linux-loong64": "0.28.2",
        "@esbuild/linux-mips64el": "0.28.2",
        "@esbuild/linux-ppc64": "0.28.2",
        "@esbuild/linux-riscv64": "0.28.2",
        "@esbuild/linux-s390x": "0.28.2",
        "@esbuild/linux-x64": "0.28.2",
        "@esbuild/netbsd-arm64": "0.28.2",
        "@esbuild/netbsd-x64": "0.28.2",
        "@esbuild/openbsd-arm64": "0.28.2",
        "@esbuild/openbsd-x64": "0.28.2",
        "@esbuild/openharmony-arm64": "0.28.2",
        "@esbuild/sunos-x64": "0.28.2",
        "@esbuild/win32-arm64": "0.28.2",
        "@esbuild/win32-ia32": "0.28.2",
        "@esbuild/win32-x64": "0.28.2"
      }
    },
    "node_modules/escalade": {
      "version": "3.2.0",
      "resolved": "https://registry.npmjs.org/escalade/-/escalade-3.2.0.tgz",
      "integrity": "sha512-WUj2qlxaQtO4g6Pq5c29GTcWGDyd8itL8zTlipgECz3JesAiiOKotd8JU6otB3PACgG6xkJUyVhboMS+bje/jA==",
      "dev": true,
      "license": "MIT",
      "engines": {
        "node": ">=6"
      }
    },
    "node_modules/escape-html": {
      "version": "1.0.3",
      "resolved": "https://registry.npmjs.org/escape-html/-/escape-html-1.0.3.tgz",
      "integrity": "sha512-NiSupZ4OeuGwr68lGIeym/ksIZMJodUGOSCZ/FSnTxcrekbvqrgdUxlJOMpijaKZVjAJrWrGs/6Jy8OMuyj9ow==",
      "license": "MIT"
    },
    "node_modules/etag": {
      "version": "1.8.1",
      "resolved": "https://registry.npmjs.org/etag/-/etag-1.8.1.tgz",
      "integrity": "sha512-aIL5Fx7mawVa300al2BnEE4iNvo1qETxLrPI/o05L7z6go7fCw1J6EQmbK4FmJ2AS7kgVF/KEZWufBfdClMcPg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/express": {
      "version": "4.22.3",
      "resolved": "https://registry.npmjs.org/express/-/express-4.22.3.tgz",
      "integrity": "sha512-Bdcs4+3qlpVlx2NRn6fgX2Ue2/gGRaPeawebgclM0ERSCqDpA+owF1fdPwjJUTAJWMTuAaxjDf+hzb0/4eKvvw==",
      "license": "MIT",
      "dependencies": {
        "accepts": "~1.3.8",
        "array-flatten": "1.1.1",
        "body-parser": "~1.20.5",
        "content-disposition": "~0.5.4",
        "content-type": "~1.0.4",
        "cookie": "~0.7.1",
        "cookie-signature": "~1.0.6",
        "debug": "2.6.9",
        "depd": "2.0.0",
        "encodeurl": "~2.0.0",
        "escape-html": "~1.0.3",
        "etag": "~1.8.1",
        "finalhandler": "~1.3.1",
        "fresh": "~0.5.2",
        "http-errors": "~2.0.0",
        "merge-descriptors": "1.0.3",
        "methods": "~1.1.2",
        "on-finished": "~2.4.1",
        "parseurl": "~1.3.3",
        "path-to-regexp": "~0.1.13",
        "proxy-addr": "~2.0.7",
        "qs": "~6.16.0",
        "range-parser": "~1.2.1",
        "safe-buffer": "5.2.1",
        "send": "~0.19.0",
        "serve-static": "~1.16.2",
        "setprototypeof": "1.2.0",
        "statuses": "~2.0.1",
        "type-is": "~1.6.18",
        "utils-merge": "1.0.1",
        "vary": "~1.1.2"
      },
      "engines": {
        "node": ">= 0.10.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/express"
      }
    },
    "node_modules/extend": {
      "version": "3.0.2",
      "resolved": "https://registry.npmjs.org/extend/-/extend-3.0.2.tgz",
      "integrity": "sha512-fjquC59cD7CyW6urNXK0FBufkZcoiGG80wTuPujX590cB5Ttln20E2UB4S/WARVqhXffZl2LNgS+gQdPIIim/g==",
      "license": "MIT"
    },
    "node_modules/fdir": {
      "version": "6.5.0",
      "resolved": "https://registry.npmjs.org/fdir/-/fdir-6.5.0.tgz",
      "integrity": "sha512-tIbYtZbucOs0BRGqPJkshJUYdL+SDH7dVM8gjy+ERp3WAUjLEFJE+02kanyHtwjWOnwrKYBiwAmM0p4kLJAnXg==",
      "license": "MIT",
      "engines": {
        "node": ">=12.0.0"
      },
      "peerDependencies": {
        "picomatch": "^3 || ^4"
      },
      "peerDependenciesMeta": {
        "picomatch": {
          "optional": true
        }
      }
    },
    "node_modules/fetch-blob": {
      "version": "3.2.0",
      "resolved": "https://registry.npmjs.org/fetch-blob/-/fetch-blob-3.2.0.tgz",
      "integrity": "sha512-7yAQpD2UMJzLi1Dqv7qFYnPbaPx7ZfFK6PiIxQ4PfkGPyNyl2Ugx+a/umUonmKqjhM4DnfbMvdX6otXq83soQQ==",
      "funding": [
        {
          "type": "github",
          "url": "https://github.com/sponsors/jimmywarting"
        },
        {
          "type": "paypal",
          "url": "https://paypal.me/jimmywarting"
        }
      ],
      "license": "MIT",
      "dependencies": {
        "node-domexception": "^1.0.0",
        "web-streams-polyfill": "^3.0.3"
      },
      "engines": {
        "node": "^12.20 || >= 14.13"
      }
    },
    "node_modules/finalhandler": {
      "version": "1.3.2",
      "resolved": "https://registry.npmjs.org/finalhandler/-/finalhandler-1.3.2.tgz",
      "integrity": "sha512-aA4RyPcd3badbdABGDuTXCMTtOneUCAYH/gxoYRTZlIJdF0YPWuGqiAsIrhNnnqdXGswYk6dGujem4w80UJFhg==",
      "license": "MIT",
      "dependencies": {
        "debug": "2.6.9",
        "encodeurl": "~2.0.0",
        "escape-html": "~1.0.3",
        "on-finished": "~2.4.1",
        "parseurl": "~1.3.3",
        "statuses": "~2.0.2",
        "unpipe": "~1.0.0"
      },
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/formdata-polyfill": {
      "version": "4.0.10",
      "resolved": "https://registry.npmjs.org/formdata-polyfill/-/formdata-polyfill-4.0.10.tgz",
      "integrity": "sha512-buewHzMvYL29jdeQTVILecSaZKnt/RJWjoZCF5OW60Z67/GmSLBkOFM7qh1PI3zFNtJbaZL5eQu1vLfazOwj4g==",
      "license": "MIT",
      "dependencies": {
        "fetch-blob": "^3.1.2"
      },
      "engines": {
        "node": ">=12.20.0"
      }
    },
    "node_modules/forwarded": {
      "version": "0.2.0",
      "resolved": "https://registry.npmjs.org/forwarded/-/forwarded-0.2.0.tgz",
      "integrity": "sha512-buRG0fpBtRHSTCOASe6hD258tEubFoRLb4ZNA6NxMVHNw2gOcwHo9wyablzMzOA5z9xA9L1KNjk/Nt6MT9aYow==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/fraction.js": {
      "version": "5.3.4",
      "resolved": "https://registry.npmjs.org/fraction.js/-/fraction.js-5.3.4.tgz",
      "integrity": "sha512-1X1NTtiJphryn/uLQz3whtY6jK3fTqoE3ohKs0tT+Ujr1W59oopxmoEh7Lu5p6vBaPbgoM0bzveAW4Qi5RyWDQ==",
      "dev": true,
      "license": "MIT",
      "engines": {
        "node": "*"
      },
      "funding": {
        "type": "github",
        "url": "https://github.com/sponsors/rawify"
      }
    },
    "node_modules/framer-motion": {
      "version": "12.43.0",
      "resolved": "https://registry.npmjs.org/framer-motion/-/framer-motion-12.43.0.tgz",
      "integrity": "sha512-1eaL3RvR/kAlbG7UYcpMptEyzPoENO0c6w7ZnB3/hh2vSAz/6uGAFn6fdoqTBguNstf3MsFhJHsD/0DHiclG+g==",
      "license": "MIT",
      "dependencies": {
        "motion-dom": "^12.43.0",
        "motion-utils": "^12.39.0",
        "tslib": "^2.4.0"
      },
      "peerDependencies": {
        "@emotion/is-prop-valid": "*",
        "react": "^18.0.0 || ^19.0.0",
        "react-dom": "^18.0.0 || ^19.0.0"
      },
      "peerDependenciesMeta": {
        "@emotion/is-prop-valid": {
          "optional": true
        },
        "react": {
          "optional": true
        },
        "react-dom": {
          "optional": true
        }
      }
    },
    "node_modules/fresh": {
      "version": "0.5.2",
      "resolved": "https://registry.npmjs.org/fresh/-/fresh-0.5.2.tgz",
      "integrity": "sha512-zJ2mQYM18rEFOudeV4GShTGIQ7RbzA7ozbU9I/XBpm7kqgMywgmylMwXHxZJmkVoYkna9d2pVXVXPdYTP9ej8Q==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/fsevents": {
      "version": "2.3.3",
      "resolved": "https://registry.npmjs.org/fsevents/-/fsevents-2.3.3.tgz",
      "integrity": "sha512-5xoDfX+fL7faATnagmWPpbFtwh/R77WmMMqqHGS65C3vvB0YHrgF+B1YmZ3441tMj5n63k0212XNoJwzlhffQw==",
      "hasInstallScript": true,
      "license": "MIT",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": "^8.16.0 || ^10.6.0 || >=11.0.0"
      }
    },
    "node_modules/function-bind": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/function-bind/-/function-bind-1.1.2.tgz",
      "integrity": "sha512-7XHNxH7qX9xG5mIwxkhumTox/MIRNcOgDrxWsMt2pAr23WHp6MrRlN7FBSFpCpr+oVO0F744iUgR82nJMfG2SA==",
      "license": "MIT",
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/gaxios": {
      "version": "7.3.1",
      "resolved": "https://registry.npmjs.org/gaxios/-/gaxios-7.3.1.tgz",
      "integrity": "sha512-kB3rzJV7d9juLZh8/56QTXCwQfxyhdOMdyYk1HdQKFtF8TJTDTZQJtixWIwXdE9Jji91mC41DUNpjleo4L4eAQ==",
      "license": "Apache-2.0",
      "dependencies": {
        "extend": "^3.0.2",
        "https-proxy-agent": "^7.0.1",
        "node-fetch": "^3.3.2"
      },
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/gcp-metadata": {
      "version": "8.1.2",
      "resolved": "https://registry.npmjs.org/gcp-metadata/-/gcp-metadata-8.1.2.tgz",
      "integrity": "sha512-zV/5HKTfCeKWnxG0Dmrw51hEWFGfcF2xiXqcA3+J90WDuP0SvoiSO5ORvcBsifmx/FoIjgQN3oNOGaQ5PhLFkg==",
      "license": "Apache-2.0",
      "dependencies": {
        "gaxios": "^7.0.0",
        "google-logging-utils": "^1.0.0",
        "json-bigint": "^1.0.0"
      },
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/get-intrinsic": {
      "version": "1.3.0",
      "resolved": "https://registry.npmjs.org/get-intrinsic/-/get-intrinsic-1.3.0.tgz",
      "integrity": "sha512-9fSjSaos/fRIVIp+xSJlE6lfwhES7LNtKaCBIamHsjr2na1BiABJPo0mOjjz8GJDURarmCPGqaiVg5mfjb98CQ==",
      "license": "MIT",
      "dependencies": {
        "call-bind-apply-helpers": "^1.0.2",
        "es-define-property": "^1.0.1",
        "es-errors": "^1.3.0",
        "es-object-atoms": "^1.1.1",
        "function-bind": "^1.1.2",
        "get-proto": "^1.0.1",
        "gopd": "^1.2.0",
        "has-symbols": "^1.1.0",
        "hasown": "^2.0.2",
        "math-intrinsics": "^1.1.0"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/get-proto": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/get-proto/-/get-proto-1.0.1.tgz",
      "integrity": "sha512-sTSfBjoXBp89JvIKIefqw7U2CCebsc74kiY6awiGogKtoSGbgjYE/G/+l9sF3MWFPNc9IcoOC4ODfKHfxFmp0g==",
      "license": "MIT",
      "dependencies": {
        "dunder-proto": "^1.0.1",
        "es-object-atoms": "^1.0.0"
      },
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/google-auth-library": {
      "version": "10.9.1",
      "resolved": "https://registry.npmjs.org/google-auth-library/-/google-auth-library-10.9.1.tgz",
      "integrity": "sha512-i1ydyHrqcIxXkWh/uBmVkzCvIuq5yiK2ATndIe5XxKholrG/MTYP9xGYka4sQhrbIAgGjL2B6NOE7rFaiF3fXw==",
      "license": "Apache-2.0",
      "dependencies": {
        "base64-js": "^1.3.0",
        "ecdsa-sig-formatter": "^1.0.11",
        "gaxios": "^7.1.4",
        "gcp-metadata": "8.1.2",
        "google-logging-utils": "1.1.3",
        "jws": "^4.0.0"
      },
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/google-logging-utils": {
      "version": "1.1.3",
      "resolved": "https://registry.npmjs.org/google-logging-utils/-/google-logging-utils-1.1.3.tgz",
      "integrity": "sha512-eAmLkjDjAFCVXg7A1unxHsLf961m6y17QFqXqAXGj/gVkKFrEICfStRfwUlGNfeCEjNRa32JEWOUTlYXPyyKvA==",
      "license": "Apache-2.0",
      "engines": {
        "node": ">=14"
      }
    },
    "node_modules/gopd": {
      "version": "1.2.0",
      "resolved": "https://registry.npmjs.org/gopd/-/gopd-1.2.0.tgz",
      "integrity": "sha512-ZUKRh6/kUFoAiTAtTYPZJ3hw9wNxx+BIBOijnlG9PnrJsCcSjs1wyyD6vJpaYtgnzDrKYRSqf3OO6Rfa93xsRg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/graceful-fs": {
      "version": "4.2.12",
      "resolved": "https://registry.npmjs.org/graceful-fs/-/graceful-fs-4.2.12.tgz",
      "integrity": "sha512-iuyGF2E4oafQfPsRrG2wtY2ILupMhvtdrhzrxB+0VcjsPpSPttpfYdjnGFGsTi5MaJFjI1jOKHPQ6UTbTj9TAw==",
      "license": "BlueOak-1.0.0"
    },
    "node_modules/has-symbols": {
      "version": "1.1.0",
      "resolved": "https://registry.npmjs.org/has-symbols/-/has-symbols-1.1.0.tgz",
      "integrity": "sha512-1cDNdwJ2Jaohmb3sg4OmKaMBwuC48sYni5HUw2DvsC8LjGTLK9h+eb1X6RyuOHe4hT0ULCW68iomhjUoKUqlPQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/hasown": {
      "version": "2.0.4",
      "resolved": "https://registry.npmjs.org/hasown/-/hasown-2.0.4.tgz",
      "integrity": "sha512-T2UbfbBEF32wiepXIsMlTW9+dDYC6wMh/t/vYA4tuOMKqWz/n3vr1NFSxQiyP+zk2mXsoMA/i/7qV6LKut1t1A==",
      "license": "MIT",
      "dependencies": {
        "function-bind": "^1.1.2"
      },
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/http-errors": {
      "version": "2.0.1",
      "resolved": "https://registry.npmjs.org/http-errors/-/http-errors-2.0.1.tgz",
      "integrity": "sha512-4FbRdAX+bSdmo4AUFuS0WNiPz8NgFt+r8ThgNWmlrjQjt1Q7ZR9+zTlce2859x4KSXrwIsaeTqDoKQmtP8pLmQ==",
      "license": "MIT",
      "dependencies": {
        "depd": "~2.0.0",
        "inherits": "~2.0.4",
        "setprototypeof": "~1.2.0",
        "statuses": "~2.0.2",
        "toidentifier": "~1.0.1"
      },
      "engines": {
        "node": ">= 0.8"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/express"
      }
    },
    "node_modules/https-proxy-agent": {
      "version": "7.0.6",
      "resolved": "https://registry.npmjs.org/https-proxy-agent/-/https-proxy-agent-7.0.6.tgz",
      "integrity": "sha512-vK9P5/iUfdl95AI+JVyUuIcVtd4ofvtrOr3HNtM2yxC9bnMbEdp3x01OhQNnjb8IJYi38VlTE3mBXwcfvywuSw==",
      "license": "MIT",
      "dependencies": {
        "agent-base": "^7.1.2",
        "debug": "4"
      },
      "engines": {
        "node": ">= 14"
      }
    },
    "node_modules/https-proxy-agent/node_modules/debug": {
      "version": "4.4.3",
      "resolved": "https://registry.npmjs.org/debug/-/debug-4.4.3.tgz",
      "integrity": "sha512-RGwwWnwQvkVfavKVt22FGLw+xYSdzARwm0ru6DhTVA3umU5hZc28V3kO4stgYryrTlLpuvgI9GiijltAjNbcqA==",
      "license": "MIT",
      "dependencies": {
        "ms": "^2.1.3"
      },
      "engines": {
        "node": ">=6.0"
      },
      "peerDependenciesMeta": {
        "supports-color": {
          "optional": true
        }
      }
    },
    "node_modules/https-proxy-agent/node_modules/ms": {
      "version": "2.1.3",
      "resolved": "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz",
      "integrity": "sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==",
      "license": "MIT"
    },
    "node_modules/iconv-lite": {
      "version": "0.4.24",
      "resolved": "https://registry.npmjs.org/iconv-lite/-/iconv-lite-0.4.24.tgz",
      "integrity": "sha512-v3MXnZAcvnywkTUEZomIActle7RXXeedOR31wwl7VlyoXO4Qi9arvSenNQWne1TcRwhCL1HwLI21bEqdpj8/rA==",
      "license": "MIT",
      "dependencies": {
        "safer-buffer": ">= 2.1.2 < 3"
      },
      "engines": {
        "node": ">=0.10.0"
      }
    },
    "node_modules/inherits": {
      "version": "2.0.4",
      "resolved": "https://registry.npmjs.org/inherits/-/inherits-2.0.4.tgz",
      "integrity": "sha512-k/vGaX4/Yla3WzyMCvTQOXYeIHvqOKtnqBduzTHpzpQZzAskKMhZ2K+EnBiSM9zGSoIFeMpXKxa4dYeZIQqewQ==",
      "license": "ISC"
    },
    "node_modules/ipaddr.js": {
      "version": "1.9.1",
      "resolved": "https://registry.npmjs.org/ipaddr.js/-/ipaddr.js-1.9.1.tgz",
      "integrity": "sha512-0KI/607xoxSToH7GjN1FfSbLoU0+btTicjsQSWQlh/hZykN8KpmMf7uYwPW3R+akZ6R/w18ZlXSHBYXiYUPO3g==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.10"
      }
    },
    "node_modules/jiti": {
      "version": "2.7.0",
      "resolved": "https://registry.npmjs.org/jiti/-/jiti-2.7.0.tgz",
      "integrity": "sha512-AC/7JofJvZGrrneWNaEnJeOLUx+JlGt7tNa0wZiRPT4MY1wmfKjt2+6O2p2uz2+skll8OZZmJMNqeke7kKbNgQ==",
      "license": "MIT",
      "bin": {
        "jiti": "lib/jiti-cli.mjs"
      }
    },
    "node_modules/json-bigint": {
      "version": "1.0.0",
      "resolved": "https://registry.npmjs.org/json-bigint/-/json-bigint-1.0.0.tgz",
      "integrity": "sha512-SiPv/8VpZuWbvLSMtTDU8hEfrZWg/mH/nV/b4o0CYbSxu1UIQPLdwKOCIyLQX+VIPO5vrLX3i8qtqFyhdPSUSQ==",
      "license": "MIT",
      "dependencies": {
        "bignumber.js": "^9.0.0"
      }
    },
    "node_modules/jwa": {
      "version": "2.0.1",
      "resolved": "https://registry.npmjs.org/jwa/-/jwa-2.0.1.tgz",
      "integrity": "sha512-hRF04fqJIP8Abbkq5NKGN0Bbr3JxlQ+qhZufXVr0DvujKy93ZCbXZMHDL4EOtodSbCWxOqR8MS1tXA5hwqCXDg==",
      "license": "MIT",
      "dependencies": {
        "buffer-equal-constant-time": "^1.0.1",
        "ecdsa-sig-formatter": "1.0.11",
        "safe-buffer": "^5.0.1"
      }
    },
    "node_modules/jws": {
      "version": "4.0.1",
      "resolved": "https://registry.npmjs.org/jws/-/jws-4.0.1.tgz",
      "integrity": "sha512-EKI/M/yqPncGUUh44xz0PxSidXFr/+r0pA70+gIYhjv+et7yxM+s29Y+VGDkovRofQem0fs7Uvf4+YmAdyRduA==",
      "license": "MIT",
      "dependencies": {
        "jwa": "^2.0.1",
        "safe-buffer": "^5.0.1"
      }
    },
    "node_modules/lightningcss": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss/-/lightningcss-1.33.0.tgz",
      "integrity": "sha512-WkUDrojuJs0xkgGf2udWxa3yGBRxPtxUkB79i6aCZLRgc7PM8fZe9TosfPDcvEpQZbuFASnHYmRLBLUbmLOIIA==",
      "license": "MPL-2.0",
      "dependencies": {
        "detect-libc": "^2.0.3"
      },
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      },
      "optionalDependencies": {
        "lightningcss-android-arm64": "1.33.0",
        "lightningcss-darwin-arm64": "1.33.0",
        "lightningcss-darwin-x64": "1.33.0",
        "lightningcss-freebsd-x64": "1.33.0",
        "lightningcss-linux-arm-gnueabihf": "1.33.0",
        "lightningcss-linux-arm64-gnu": "1.33.0",
        "lightningcss-linux-arm64-musl": "1.33.0",
        "lightningcss-linux-x64-gnu": "1.33.0",
        "lightningcss-linux-x64-musl": "1.33.0",
        "lightningcss-win32-arm64-msvc": "1.33.0",
        "lightningcss-win32-x64-msvc": "1.33.0"
      }
    },
    "node_modules/lightningcss-android-arm64": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-android-arm64/-/lightningcss-android-arm64-1.33.0.tgz",
      "integrity": "sha512-gEpRTalKdosp4Bb8qWtc2iOgE5SeIHlpS1up9bFq2wAyYhl1UdTObYiHe98zEM9SQvSoqQZ1IQD0JNpg3Ml5pg==",
      "cpu": [
        "arm64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "android"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-darwin-arm64": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-darwin-arm64/-/lightningcss-darwin-arm64-1.33.0.tgz",
      "integrity": "sha512-Sciaz8eenNTKn9b3t7+xr0ipTp9YxKQY4npwQ3mrRuL0BAVHBLyZxofhaKBAVtzmtRZ/zTyo0/to4B1uWG/Djg==",
      "cpu": [
        "arm64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-darwin-x64": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-darwin-x64/-/lightningcss-darwin-x64-1.33.0.tgz",
      "integrity": "sha512-Z5UPAxzrjlWNNyGy6i65cJzzvgJ5D3T6wMvs+gWpY9d7qRhANrxqAp6LhxIgZhWEw18RfJTGcRxjuLIBr+m8XQ==",
      "cpu": [
        "x64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "darwin"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-freebsd-x64": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-freebsd-x64/-/lightningcss-freebsd-x64-1.33.0.tgz",
      "integrity": "sha512-QQM/Ti/hQajJwCY+RiWuCZ9sdtI/XQk7nDK5vC8kkdwixezOlDgvDx7+RT+QjK6FcFT4MpsuoBnHIo/O3StRRg==",
      "cpu": [
        "x64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "freebsd"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-linux-arm-gnueabihf": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-linux-arm-gnueabihf/-/lightningcss-linux-arm-gnueabihf-1.33.0.tgz",
      "integrity": "sha512-N7FVBe6iS24MlM6R/4RBTxGhQheZGs7tiQ9U32UtF75NzP5Q7xWPRqLBCKxlRQRk3rY1jCIPLzx7WzOhuUIRLQ==",
      "cpu": [
        "arm"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-linux-arm64-gnu": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-linux-arm64-gnu/-/lightningcss-linux-arm64-gnu-1.33.0.tgz",
      "integrity": "sha512-j2v/itmy4HlNxlc6voKXYgBqNi0Ng2LShg4z7GufpEgs05P+2suBVyi9I6YHq5uoVFx9ETin3eCEhLVyXGQnKg==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-linux-arm64-musl": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-linux-arm64-musl/-/lightningcss-linux-arm64-musl-1.33.0.tgz",
      "integrity": "sha512-yiO5ROMuYQgXbC60yjZU5CYSFZGKXL0HFATXt9mHJn1+zW55oCtMI9NfcVhYLMFDL7gV7oBPon/EmMMGg2OvtQ==",
      "cpu": [
        "arm64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-linux-x64-gnu": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-linux-x64-gnu/-/lightningcss-linux-x64-gnu-1.33.0.tgz",
      "integrity": "sha512-ar+Ju7LmcN0Jo4FpL4hpFybwNG9/3A/Br5KW2n2jyODg3MEZXaDYADdemoNS+BDNfMgKvylJLj4S5tyRActuAg==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "glibc"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-linux-x64-musl": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-linux-x64-musl/-/lightningcss-linux-x64-musl-1.33.0.tgz",
      "integrity": "sha512-RYiYbkokw0trfKqqzfF55lginwEPrD3OJDfTuJzFs1MK6iFnDenaz1fqLLtX4ITG3OktJQXOeTaw1awrBAlZPw==",
      "cpu": [
        "x64"
      ],
      "libc": [
        "musl"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "linux"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-win32-arm64-msvc": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-win32-arm64-msvc/-/lightningcss-win32-arm64-msvc-1.33.0.tgz",
      "integrity": "sha512-1K+MPfLSFVpphzpdbfkhlWk6wBrTObBzS2T6db10PNOZgR9GoVsAWzwNyuhUYYbTp23j+4RrncfujZ4uAzXvwA==",
      "cpu": [
        "arm64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/lightningcss-win32-x64-msvc": {
      "version": "1.33.0",
      "resolved": "https://registry.npmjs.org/lightningcss-win32-x64-msvc/-/lightningcss-win32-x64-msvc-1.33.0.tgz",
      "integrity": "sha512-OlEICDx/Xl0FqSp4bry8zFnCvGpig3Gl4gCquvYwHuqJKEC1+n9NgDniFvqHGmMv1ZkqDJrDqKKSykTDX+ehuA==",
      "cpu": [
        "x64"
      ],
      "license": "MPL-2.0",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">= 12.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/parcel"
      }
    },
    "node_modules/long": {
      "version": "5.3.2",
      "resolved": "https://registry.npmjs.org/long/-/long-5.3.2.tgz",
      "integrity": "sha512-mNAgZ1GmyNhD7AuqnTG3/VQ26o760+ZYBPKjPvugO8+nLbYfX6TVpJPseBvopbdY+qpZ/lKUnmEc1LeZYS3QAA==",
      "license": "Apache-2.0"
    },
    "node_modules/lucide-react": {
      "version": "0.546.0",
      "resolved": "https://registry.npmjs.org/lucide-react/-/lucide-react-0.546.0.tgz",
      "integrity": "sha512-Z94u6fKT43lKeYHiVyvyR8fT7pwCzDu7RyMPpTvh054+xahSgj4HFQ+NmflvzdXsoAjYGdCguGaFKYuvq0ThCQ==",
      "license": "ISC",
      "peerDependencies": {
        "react": "^16.5.1 || ^17.0.0 || ^18.0.0 || ^19.0.0"
      }
    },
    "node_modules/magic-string": {
      "version": "1.4.5",
      "resolved": "https://registry.npmjs.org/magic-string/-/magic-string-1.4.5.tgz",
      "integrity": "sha512-oLLC2+YvQUfAa+vxoufE/yc1icb87M9iXIRqAoR/2EhE/8cb3SF/+Gi0c2By1B+5Vz2e2vQtUvHiu1+63Znh+w==",
      "license": "MIT",
      "dependencies": {
        "@jridgewell/sourcemap-codec": "^1.6.0"
      }
    },
    "node_modules/math-intrinsics": {
      "version": "1.1.0",
      "resolved": "https://registry.npmjs.org/math-intrinsics/-/math-intrinsics-1.1.0.tgz",
      "integrity": "sha512-/IXtbwEk5HTPyEwyKX6hGkYXxM9nbj64B+ilVJnC/R6B0pH5G4V3b0pVbL7DBj4tkhBAppbQUlf6F6Xl9LHu1g==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      }
    },
    "node_modules/media-typer": {
      "version": "0.3.0",
      "resolved": "https://registry.npmjs.org/media-typer/-/media-typer-0.3.0.tgz",
      "integrity": "sha512-dq+qelQ9akHpcOl/gUVRTxVIOkAJ1wR3QAvb4RsVjS8oVoFjDGTc679wJYmUmknUF5HwMLOgb5O+a3KxfWapPQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/merge-descriptors": {
      "version": "1.0.3",
      "resolved": "https://registry.npmjs.org/merge-descriptors/-/merge-descriptors-1.0.3.tgz",
      "integrity": "sha512-gaNvAS7TZ897/rVaZ0nMtAyxNyi/pdbjbAwUpFQpN70GqnVfOiXpeUUMKRBmzXaSQ8DdTX4/0ms62r2K+hE6mQ==",
      "license": "MIT",
      "funding": {
        "url": "https://github.com/sponsors/sindresorhus"
      }
    },
    "node_modules/methods": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/methods/-/methods-1.1.2.tgz",
      "integrity": "sha512-iclAHeNqNm68zFtnZ0e+1L2yUIdvzNoauKU4WBA3VvH/vPFieF7qfRlwUZU+DA9P9bPXIS90ulxoUoCH23sV2w==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/mime": {
      "version": "1.6.0",
      "resolved": "https://registry.npmjs.org/mime/-/mime-1.6.0.tgz",
      "integrity": "sha512-x0Vn8spI+wuJ1O6S7gnbaQg8Pxh4NNHb7KSINmEWKiPE4RKOplvijn+NkmYmmRgP68mc70j2EbeTFRsrswaQeg==",
      "license": "MIT",
      "bin": {
        "mime": "cli.js"
      },
      "engines": {
        "node": ">=4"
      }
    },
    "node_modules/mime-db": {
      "version": "1.52.0",
      "resolved": "https://registry.npmjs.org/mime-db/-/mime-db-1.52.0.tgz",
      "integrity": "sha512-sPU4uV7dYlvtWJxwwxHD0PuihVNiE7TyAbQ5SWxDCB9mUYvOgroQOwYQQOKPJ8CIbE+1ETVlOoK1UC2nU3gYvg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/mime-types": {
      "version": "2.1.35",
      "resolved": "https://registry.npmjs.org/mime-types/-/mime-types-2.1.35.tgz",
      "integrity": "sha512-ZDY+bPm5zTTF+YpCrAU9nK0UgICYPT0QtT1NZWFv4s++TNkcgVaT0g6+4R2uI4MjQjzysHB1zxuWL50hzaeXiw==",
      "license": "MIT",
      "dependencies": {
        "mime-db": "1.52.0"
      },
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/motion": {
      "version": "12.43.0",
      "resolved": "https://registry.npmjs.org/motion/-/motion-12.43.0.tgz",
      "integrity": "sha512-BQgQbSa9Hn3/mtbib0MK53y6JSANa+YKUKlaYnWzAVDH424RYQ5LVpV3pNiWH00BA2z4ojsSdMzqT7g2FQwjuQ==",
      "license": "MIT",
      "dependencies": {
        "framer-motion": "^12.43.0",
        "tslib": "^2.4.0"
      },
      "peerDependencies": {
        "@emotion/is-prop-valid": "*",
        "react": "^18.0.0 || ^19.0.0",
        "react-dom": "^18.0.0 || ^19.0.0"
      },
      "peerDependenciesMeta": {
        "@emotion/is-prop-valid": {
          "optional": true
        },
        "react": {
          "optional": true
        },
        "react-dom": {
          "optional": true
        }
      }
    },
    "node_modules/motion-dom": {
      "version": "12.43.0",
      "resolved": "https://registry.npmjs.org/motion-dom/-/motion-dom-12.43.0.tgz",
      "integrity": "sha512-azKON4d9S65PEoFUiQTMTgPheEmzf2QngdRc50AKfJp9Q9mmcBVw22c8eMq9k8kxOFHdL7+WZY7N/5F/lwiDag==",
      "license": "MIT",
      "dependencies": {
        "motion-utils": "^12.39.0"
      }
    },
    "node_modules/motion-utils": {
      "version": "12.39.0",
      "resolved": "https://registry.npmjs.org/motion-utils/-/motion-utils-12.39.0.tgz",
      "integrity": "sha512-8nadJAJjTtqRkmRF36FoJTrywK9nnFmnPwnSMyxaOCU7GDjN9RTMJIxx9De8ErM+vpPhMccr/6fo5WciyQLnMQ==",
      "license": "MIT"
    },
    "node_modules/ms": {
      "version": "2.0.0",
      "resolved": "https://registry.npmjs.org/ms/-/ms-2.0.0.tgz",
      "integrity": "sha512-Tpp60P6IUJDTuOq/5Z8cdskzJujfwqfOTkrwIwj7IRISpnkJnT6SyJ4PCPnGMoFjC9ddhal5KVIYtAt97ix05A==",
      "license": "MIT"
    },
    "node_modules/nanoid": {
      "version": "3.3.20",
      "resolved": "https://registry.npmjs.org/nanoid/-/nanoid-3.3.20.tgz",
      "integrity": "sha512-uKdg2G3GNCKQn9byYOpxbGqrT2fGO5KRt5J/8b3pok8rT6qxGWF6hxMyJiEYtAf+FVyYuD9hRaDqX5uPFYJ4ZQ==",
      "funding": [
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "MIT",
      "bin": {
        "nanoid": "bin/nanoid.cjs"
      },
      "engines": {
        "node": "^10 || ^12 || ^13.7 || ^14 || >=15.0.1"
      }
    },
    "node_modules/napi-windows-process-start-time": {
      "version": "0.1.0",
      "resolved": "https://registry.npmjs.org/napi-windows-process-start-time/-/napi-windows-process-start-time-0.1.0.tgz",
      "integrity": "sha512-zHxhzKsIFu3elch3eFw69WEUGc79DFhbc3nD/WEOzWL/pFFLZRW13EHnuO0c+0YjncE5uCaS9ICHxOBXkb6vPw==",
      "cpu": [
        "x64",
        "arm64"
      ],
      "license": "MIT",
      "optional": true,
      "os": [
        "win32"
      ],
      "engines": {
        "node": ">=20"
      }
    },
    "node_modules/negotiator": {
      "version": "0.6.5",
      "resolved": "https://registry.npmjs.org/negotiator/-/negotiator-0.6.5.tgz",
      "integrity": "sha512-vW9jHoEh5h9LhFq1ty5UHkTKj41A4KXFxNhGt9NjLgftg+90zM0JztED16gRa9p+b/8R36ACwBTomlsQVgXnFQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/node-domexception": {
      "version": "1.0.0",
      "resolved": "https://registry.npmjs.org/node-domexception/-/node-domexception-1.0.0.tgz",
      "integrity": "sha512-/jKZoMpw0F8GRwl4/eLROPA3cfcXtLApP0QzLmUT/HuPCZWyB7IY9ZrMeKw2O/nFIqPQB3PVM9aYm0F312AXDQ==",
      "deprecated": "Use your platform's native DOMException instead",
      "funding": [
        {
          "type": "github",
          "url": "https://github.com/sponsors/jimmywarting"
        },
        {
          "type": "github",
          "url": "https://paypal.me/jimmywarting"
        }
      ],
      "license": "MIT",
      "engines": {
        "node": ">=10.5.0"
      }
    },
    "node_modules/node-fetch": {
      "version": "3.3.2",
      "resolved": "https://registry.npmjs.org/node-fetch/-/node-fetch-3.3.2.tgz",
      "integrity": "sha512-dRB78srN/l6gqWulah9SrxeYnxeddIG30+GOqK/9OlLVyLg3HPnr6SqOWTWOXKRwC2eGYCkZ59NNuSgvSrpgOA==",
      "license": "MIT",
      "dependencies": {
        "data-uri-to-buffer": "^4.0.0",
        "fetch-blob": "^3.1.4",
        "formdata-polyfill": "^4.0.10"
      },
      "engines": {
        "node": "^12.20.0 || ^14.13.1 || >=16.0.0"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/node-fetch"
      }
    },
    "node_modules/node-releases": {
      "version": "2.0.67",
      "resolved": "https://registry.npmjs.org/node-releases/-/node-releases-2.0.67.tgz",
      "integrity": "sha512-qgSZT38oj+YV4qyFmdPQEGRFQRP1l8a0wccOECrcrdGl9KldZlCXrEz7uOviThiOWR1KyqiQYeLrf7M9xRi1bg==",
      "dev": true,
      "license": "MIT",
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/object-inspect": {
      "version": "1.14.0",
      "resolved": "https://registry.npmjs.org/object-inspect/-/object-inspect-1.14.0.tgz",
      "integrity": "sha512-IVgHNlp/jwQX271+Xzoq9LZNTWXxZK+cEOrGBOBxXNbn7fapnZ+Ts6TVMgNOuAezwG2wdtnMX97tTPK6VEnuOQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/on-finished": {
      "version": "2.4.2",
      "resolved": "https://registry.npmjs.org/on-finished/-/on-finished-2.4.2.tgz",
      "integrity": "sha512-ATWUv387i+nLD49EiDoOft5scf32Vsdz3ktrQJG9bi7jRFmaXTssvyvj1EmeKVVgvesbqUtvQQvaS2TpTukAZQ==",
      "license": "MIT",
      "dependencies": {
        "ee-first": "1.1.1"
      },
      "engines": {
        "node": ">= 0.8"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/express"
      }
    },
    "node_modules/p-retry": {
      "version": "4.6.2",
      "resolved": "https://registry.npmjs.org/p-retry/-/p-retry-4.6.2.tgz",
      "integrity": "sha512-312Id396EbJdvRONlngUx0NydfrIQ5lsYu0znKVUzVvArzEIt08V1qhtyESbGVd1FGX7UKtiFp5uwKZdM8wIuQ==",
      "license": "MIT",
      "dependencies": {
        "@types/retry": "0.12.0",
        "retry": "^0.13.1"
      },
      "engines": {
        "node": ">=8"
      }
    },
    "node_modules/parseurl": {
      "version": "1.3.3",
      "resolved": "https://registry.npmjs.org/parseurl/-/parseurl-1.3.3.tgz",
      "integrity": "sha512-CiyeOxFT/JZyN5m0z9PfXw4SCBJ6Sygz1Dpl0wqjlhDEGGBP1GnsUVEL0p63hoG1fcj3fHynXi9NYO4nWOL+qQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/path-to-regexp": {
      "version": "0.1.13",
      "resolved": "https://registry.npmjs.org/path-to-regexp/-/path-to-regexp-0.1.13.tgz",
      "integrity": "sha512-A/AGNMFN3c8bOlvV9RreMdrv7jsmF9XIfDeCd87+I8RNg6s78BhJxMu69NEMHBSJFxKidViTEdruRwEk/WIKqA==",
      "license": "MIT"
    },
    "node_modules/picocolors": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/picocolors/-/picocolors-1.1.1.tgz",
      "integrity": "sha512-xceH2snhtb5M9liqDsmEw56le376mTZkEX/jEb/RxNFyegNul7eNslCXP9FDj/Lcu0X8KEyMceP2ntpaHrDEVA==",
      "license": "ISC"
    },
    "node_modules/picomatch": {
      "version": "4.0.7",
      "resolved": "https://registry.npmjs.org/picomatch/-/picomatch-4.0.7.tgz",
      "integrity": "sha512-qcJu88Q2IWqJsDD529JKMdwGm/dvInW4HvQnRwiH9JtihJvzGOscDtHE3x1pBKeUOTysQ8kVmLnJ2kJu7yhcGA==",
      "license": "MIT",
      "engines": {
        "node": ">=12"
      },
      "funding": {
        "url": "https://github.com/sponsors/jonschlinkert"
      }
    },
    "node_modules/playwright-core": {
      "version": "1.66.0",
      "resolved": "https://registry.npmjs.org/playwright-core/-/playwright-core-1.66.0.tgz",
      "integrity": "sha512-VjAtmvoI0E5oNYeas7l4sVNybr2Q0fW67YLQGdXQgYvG4YV2DivtSDRaKnVuJuRYhqE6lBs/Mbq7B0FELupSjA==",
      "license": "Apache-2.0",
      "bin": {
        "playwright-core": "cli.js"
      },
      "engines": {
        "node": ">=20"
      }
    },
    "node_modules/postcss": {
      "version": "8.5.34",
      "resolved": "https://registry.npmjs.org/postcss/-/postcss-8.5.34.tgz",
      "integrity": "sha512-P1Qzj0XXZjMda74C7qiVnBG90UKNbyNUAOeQRBW8X63RsIMV57gevRqjnkELdwtZ/S2/uQFksJhmwuN8xShLPw==",
      "funding": [
        {
          "type": "opencollective",
          "url": "https://opencollective.com/postcss/"
        },
        {
          "type": "tidelift",
          "url": "https://tidelift.com/funding/github/npm/postcss"
        },
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "MIT",
      "dependencies": {
        "nanoid": "^3.3.20",
        "picocolors": "^1.1.1",
        "source-map-js": "^1.2.4"
      },
      "engines": {
        "node": "^10 || ^12 || >=14"
      }
    },
    "node_modules/postcss-value-parser": {
      "version": "4.2.0",
      "resolved": "https://registry.npmjs.org/postcss-value-parser/-/postcss-value-parser-4.2.0.tgz",
      "integrity": "sha512-1NNCs6uurfkVbeXG4S8JFT9t19m45ICnif8zWLd5oPSZ50QnwMfK+H3jv408d4jw/7Bttv5axS5IiHoLaVNHeQ==",
      "dev": true,
      "license": "MIT"
    },
    "node_modules/protobufjs": {
      "version": "7.6.6",
      "resolved": "https://registry.npmjs.org/protobufjs/-/protobufjs-7.6.6.tgz",
      "integrity": "sha512-dYDWdjSl5RNb7SgPxGQcRU+GtvP7s2fpkrY0r432PcOIaZ0/rBcxEZnQN67iJhFuQiVw754JDoPruPCNdGsbjg==",
      "hasInstallScript": true,
      "license": "BSD-3-Clause",
      "dependencies": {
        "@protobufjs/aspromise": "^1.1.2",
        "@protobufjs/base64": "^1.1.2",
        "@protobufjs/codegen": "^2.0.5",
        "@protobufjs/eventemitter": "^1.1.1",
        "@protobufjs/fetch": "^1.1.1",
        "@protobufjs/float": "^1.0.2",
        "@protobufjs/path": "^1.1.2",
        "@protobufjs/pool": "^1.1.0",
        "@protobufjs/utf8": "^1.1.1",
        "@types/node": ">=13.7.0",
        "long": "^5.3.2"
      },
      "engines": {
        "node": ">=12.0.0"
      }
    },
    "node_modules/proxy-addr": {
      "version": "2.0.8",
      "resolved": "https://registry.npmjs.org/proxy-addr/-/proxy-addr-2.0.8.tgz",
      "integrity": "sha512-5nnx0yGyVUcY6t9RnWcARWtwT9F1D8O9rt08htPvnd49W1IgZtmLkhu9WfMzQj1cFxjHIO6connUNVW5k7AVyQ==",
      "license": "MIT",
      "dependencies": {
        "forwarded": "0.2.0",
        "ipaddr.js": "1.9.1"
      },
      "engines": {
        "node": ">= 0.10"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/express"
      }
    },
    "node_modules/qs": {
      "version": "6.16.2",
      "resolved": "https://registry.npmjs.org/qs/-/qs-6.16.2.tgz",
      "integrity": "sha512-VYdnB5S7/0IeXzBacUtwNAaM6d7Y/PgYnNC7bJCI6meqA/OgnsQbZMtVW8Dt2D1PHgbHGtYmhSoEIgvt7xZ2ZA==",
      "license": "BSD-3-Clause",
      "dependencies": {
        "es-define-property": "^1.0.1",
        "side-channel": "^1.1.1"
      },
      "engines": {
        "node": ">=0.6"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/range-parser": {
      "version": "1.2.1",
      "resolved": "https://registry.npmjs.org/range-parser/-/range-parser-1.2.1.tgz",
      "integrity": "sha512-Hrgsx+orqoygnmhFbKaHE6c296J+HTAQXoxEF6gNupROmmGJRoyzfG3ccAveqCBrwr/2yxQ5BVd/GTl5agOwSg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/raw-body": {
      "version": "2.5.3",
      "resolved": "https://registry.npmjs.org/raw-body/-/raw-body-2.5.3.tgz",
      "integrity": "sha512-s4VSOf6yN0rvbRZGxs8Om5CWj6seneMwK3oDb4lWDH0UPhWcxwOWw5+qk24bxq87szX1ydrwylIOp2uG1ojUpA==",
      "license": "MIT",
      "dependencies": {
        "bytes": "~3.1.2",
        "http-errors": "~2.0.1",
        "iconv-lite": "~0.4.24",
        "unpipe": "~1.0.0"
      },
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/react": {
      "version": "19.3.1",
      "resolved": "https://registry.npmjs.org/react/-/react-19.3.1.tgz",
      "integrity": "sha512-QNhWdt7nrgVWWQG58QuGsAR3jv3Hbe4mb4vz7w2csnHavciZJgda1CPNaldF6eVxv90ud3jUXpKlHL69gO38yw==",
      "license": "MIT",
      "engines": {
        "node": ">=0.10.0"
      }
    },
    "node_modules/react-dom": {
      "version": "19.3.1",
      "resolved": "https://registry.npmjs.org/react-dom/-/react-dom-19.3.1.tgz",
      "integrity": "sha512-Y0bARz53lhEC1NMCASs0/j+faB/zqt3R8hpvg1e8+61ZVJ4UL0UdC4cBbXfZMcIuhrfgeILTLe+ZeBCavQPtKQ==",
      "license": "MIT",
      "dependencies": {
        "scheduler": "^0.28.0"
      },
      "peerDependencies": {
        "react": "^19.3.1"
      }
    },
    "node_modules/retry": {
      "version": "0.13.1",
      "resolved": "https://registry.npmjs.org/retry/-/retry-0.13.1.tgz",
      "integrity": "sha512-XQBQ3I8W1Cge0Seh+6gjj03LbmRFWuoszgK9ooCpwYIrhhoO80pfq4cUkU5DkknwfOfFteRwlZ56PYOGYyFWdg==",
      "license": "MIT",
      "engines": {
        "node": ">= 4"
      }
    },
    "node_modules/rolldown": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/rolldown/-/rolldown-1.4.0.tgz",
      "integrity": "sha512-Ta8smLdthVphb6Zmlyv4YisqDiIYDEbBq1YredOKKeZ2BiA20iQNdXH2Ox6k8y0g+sqH3JOu46rvnaU2MmO8nQ==",
      "license": "MIT",
      "dependencies": {
        "@oxc-project/types": "=0.161.0",
        "@rolldown/pluginutils": "^1.0.0"
      },
      "bin": {
        "rolldown": "bin/cli.mjs"
      },
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      },
      "optionalDependencies": {
        "@rolldown/binding-android-arm-eabi": "1.4.0",
        "@rolldown/binding-android-arm64": "1.4.0",
        "@rolldown/binding-darwin-arm64": "1.4.0",
        "@rolldown/binding-darwin-x64": "1.4.0",
        "@rolldown/binding-freebsd-x64": "1.4.0",
        "@rolldown/binding-linux-arm-gnueabihf": "1.4.0",
        "@rolldown/binding-linux-arm64-gnu": "1.4.0",
        "@rolldown/binding-linux-arm64-musl": "1.4.0",
        "@rolldown/binding-linux-ppc64-gnu": "1.4.0",
        "@rolldown/binding-linux-s390x-gnu": "1.4.0",
        "@rolldown/binding-linux-x64-gnu": "1.4.0",
        "@rolldown/binding-linux-x64-musl": "1.4.0",
        "@rolldown/binding-openharmony-arm64": "1.4.0",
        "@rolldown/binding-wasm32-wasi": "1.4.0",
        "@rolldown/binding-win32-arm64-msvc": "1.4.0",
        "@rolldown/binding-win32-x64-msvc": "1.4.0"
      }
    },
    "node_modules/safe-buffer": {
      "version": "5.2.1",
      "resolved": "https://registry.npmjs.org/safe-buffer/-/safe-buffer-5.2.1.tgz",
      "integrity": "sha512-rp3So07KcdmmKbGvgaNxQSJr7bGVSVk5S9Eq1F+ppbRo70+YeaDxkw5Dd8NPN+GD6bjnYm2VuPuCXmpuYvmCXQ==",
      "funding": [
        {
          "type": "github",
          "url": "https://github.com/sponsors/feross"
        },
        {
          "type": "patreon",
          "url": "https://www.patreon.com/feross"
        },
        {
          "type": "consulting",
          "url": "https://feross.org/support"
        }
      ],
      "license": "MIT"
    },
    "node_modules/safer-buffer": {
      "version": "2.1.2",
      "resolved": "https://registry.npmjs.org/safer-buffer/-/safer-buffer-2.1.2.tgz",
      "integrity": "sha512-YZo3K82SD7Riyi0E1EQPojLz7kpepnSQI9IyPbHHg1XXXevb5dJI7tpyN2ADxGcQbHG7vcyRHk0cbwqcQriUtg==",
      "license": "MIT"
    },
    "node_modules/scheduler": {
      "version": "0.28.0",
      "resolved": "https://registry.npmjs.org/scheduler/-/scheduler-0.28.0.tgz",
      "integrity": "sha512-juorfCmIkIw8tT+p5BXSm6PJjQF/ycEYmKyzURCIt/RaZIhL+PulbQ9Yu2z1HdOJDdqDTlxA1+xKBmHXJsczAw==",
      "license": "MIT"
    },
    "node_modules/send": {
      "version": "0.19.2",
      "resolved": "https://registry.npmjs.org/send/-/send-0.19.2.tgz",
      "integrity": "sha512-VMbMxbDeehAxpOtWJXlcUS5E8iXh6QmN+BkRX1GARS3wRaXEEgzCcB10gTQazO42tpNIya8xIyNx8fll1OFPrg==",
      "license": "MIT",
      "dependencies": {
        "debug": "2.6.9",
        "depd": "2.0.0",
        "destroy": "1.2.0",
        "encodeurl": "~2.0.0",
        "escape-html": "~1.0.3",
        "etag": "~1.8.1",
        "fresh": "~0.5.2",
        "http-errors": "~2.0.1",
        "mime": "1.6.0",
        "ms": "2.1.3",
        "on-finished": "~2.4.1",
        "range-parser": "~1.2.1",
        "statuses": "~2.0.2"
      },
      "engines": {
        "node": ">= 0.8.0"
      }
    },
    "node_modules/send/node_modules/ms": {
      "version": "2.1.3",
      "resolved": "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz",
      "integrity": "sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==",
      "license": "MIT"
    },
    "node_modules/serve-static": {
      "version": "1.16.3",
      "resolved": "https://registry.npmjs.org/serve-static/-/serve-static-1.16.3.tgz",
      "integrity": "sha512-x0RTqQel6g5SY7Lg6ZreMmsOzncHFU7nhnRWkKgWuMTu5NN0DR5oruckMqRvacAN9d5w6ARnRBXl9xhDCgfMeA==",
      "license": "MIT",
      "dependencies": {
        "encodeurl": "~2.0.0",
        "escape-html": "~1.0.3",
        "parseurl": "~1.3.3",
        "send": "~0.19.1"
      },
      "engines": {
        "node": ">= 0.8.0"
      }
    },
    "node_modules/setprototypeof": {
      "version": "1.2.0",
      "resolved": "https://registry.npmjs.org/setprototypeof/-/setprototypeof-1.2.0.tgz",
      "integrity": "sha512-E5LDX7Wrp85Kil5bhZv46j8jOeboKq5JMmYM3gVGdGH8xFpPWXUMsNrlODCrkoxMEeNi/XZIwuRvY4XNwYMJpw==",
      "license": "ISC"
    },
    "node_modules/side-channel": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/side-channel/-/side-channel-1.1.1.tgz",
      "integrity": "sha512-6x6dK6zJdpTzF4sQeNYxwtvBzf6Eg4GtlesS94HOvTudUeyK2WXAaIfmDgsyslYrRBeFIlsi54AYsFGUuhmvrQ==",
      "license": "MIT",
      "dependencies": {
        "es-errors": "^1.3.0",
        "object-inspect": "^1.13.4",
        "side-channel-list": "^1.0.1",
        "side-channel-map": "^1.0.1",
        "side-channel-weakmap": "^1.0.2"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/side-channel-list": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/side-channel-list/-/side-channel-list-1.0.1.tgz",
      "integrity": "sha512-mjn/0bi/oUURjc5Xl7IaWi/OJJJumuoJFQJfDDyO46+hBWsfaVM65TBHq2eoZBhzl9EchxOijpkbRC8SVBQU0w==",
      "license": "MIT",
      "dependencies": {
        "es-errors": "^1.3.0",
        "object-inspect": "^1.13.4"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/side-channel-map": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/side-channel-map/-/side-channel-map-1.0.1.tgz",
      "integrity": "sha512-VCjCNfgMsby3tTdo02nbjtM/ewra6jPHmpThenkTYh8pG9ucZ/1P8So4u4FGBek/BjpOVsDCMoLA/iuBKIFXRA==",
      "license": "MIT",
      "dependencies": {
        "call-bound": "^1.0.2",
        "es-errors": "^1.3.0",
        "get-intrinsic": "^1.2.5",
        "object-inspect": "^1.13.3"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/side-channel-weakmap": {
      "version": "1.0.2",
      "resolved": "https://registry.npmjs.org/side-channel-weakmap/-/side-channel-weakmap-1.0.2.tgz",
      "integrity": "sha512-WPS/HvHQTYnHisLo9McqBHOJk2FkHO/tlpvldyrnem4aeQp4hai3gythswg6p01oSoTl58rcpiFAjF2br2Ak2A==",
      "license": "MIT",
      "dependencies": {
        "call-bound": "^1.0.2",
        "es-errors": "^1.3.0",
        "get-intrinsic": "^1.2.5",
        "object-inspect": "^1.13.3",
        "side-channel-map": "^1.0.1"
      },
      "engines": {
        "node": ">= 0.4"
      },
      "funding": {
        "url": "https://github.com/sponsors/ljharb"
      }
    },
    "node_modules/source-map-js": {
      "version": "1.3.0",
      "resolved": "https://registry.npmjs.org/source-map-js/-/source-map-js-1.3.0.tgz",
      "integrity": "sha512-pdUVfIWcK0kCgK831ibqkZDcL7I9zljjOu0TQFnA+fiQ6y1CYqYB7RkTOHHO45FGMg5P/Mvk/+4ToQ7gAYAL5Q==",
      "license": "BSD-3-Clause",
      "engines": {
        "node": ">=6.0.0"
      }
    },
    "node_modules/statuses": {
      "version": "2.0.2",
      "resolved": "https://registry.npmjs.org/statuses/-/statuses-2.0.2.tgz",
      "integrity": "sha512-DvEy55V3DB7uknRo+4iOGT5fP1slR8wQohVdknigZPMpMstaKJQWhwiYBACJE3Ul2pTnATihhBYnRhZQHGBiRw==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/tailwindcss": {
      "version": "4.3.5",
      "resolved": "https://registry.npmjs.org/tailwindcss/-/tailwindcss-4.3.5.tgz",
      "integrity": "sha512-FcQk9BuffmEHJP2G0XmB2SplU1aLTI7j07Kunk+U74Ny+XiWOtzXz9aujFZ/avntw1e2cOv/3PkgzflQ7gX2vQ==",
      "license": "MIT"
    },
    "node_modules/tapable": {
      "version": "2.3.6",
      "resolved": "https://registry.npmjs.org/tapable/-/tapable-2.3.6.tgz",
      "integrity": "sha512-PLvwBVHOkT+I3o03s88ZTNf9xid1+7kS5qGKxIXUsC8iEfpmvRYCzptLiajDcpbS8tVmMUlAFQk9NdgF1UUQWA==",
      "license": "MIT",
      "engines": {
        "node": ">=6"
      },
      "funding": {
        "type": "opencollective",
        "url": "https://opencollective.com/webpack"
      }
    },
    "node_modules/tinyglobby": {
      "version": "0.2.17",
      "resolved": "https://registry.npmjs.org/tinyglobby/-/tinyglobby-0.2.17.tgz",
      "integrity": "sha512-wXR/dYpcqKmfWpEdZjiKJOwCNFndD0DMnrW/cYjVGttEkBfVgcLFHoNrlj47mjOVic9yyNu65alsgF4NQyTa2g==",
      "license": "MIT",
      "dependencies": {
        "fdir": "^6.5.0",
        "picomatch": "^4.0.4"
      },
      "engines": {
        "node": ">=12.0.0"
      },
      "funding": {
        "url": "https://github.com/sponsors/SuperchupuDev"
      }
    },
    "node_modules/toidentifier": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/toidentifier/-/toidentifier-1.0.1.tgz",
      "integrity": "sha512-o5sSPKEkg/DIQNmH43V0/uerLrpzVedkUh8tGNvaeXpfpuwjKenlSox/2O/BTlZUtEe+JG7s5YhEz608PlAHRA==",
      "license": "MIT",
      "engines": {
        "node": ">=0.6"
      }
    },
    "node_modules/tslib": {
      "version": "2.9.1",
      "resolved": "https://registry.npmjs.org/tslib/-/tslib-2.9.1.tgz",
      "integrity": "sha512-a4Ux9VKuIMHsOS7ENbEq6hK2ZGYIT27Rtl0E4eD9KqwxhKiQeMZE/9xb3IdYwWaSOyIBQLExhQgXDTYoiCxnWA==",
      "license": "0BSD"
    },
    "node_modules/tsx": {
      "version": "4.23.15",
      "resolved": "https://registry.npmjs.org/tsx/-/tsx-4.23.15.tgz",
      "integrity": "sha512-Yiex1Ovn8z2xPpOWckIiysV1SSyRMY9BkLF++q0yKiDxCqRhosKfMg3janKkiLBwZ5c/YryloKwGZcrEmtwxKw==",
      "devOptional": true,
      "license": "MIT",
      "dependencies": {
        "esbuild": "~0.28.0"
      },
      "bin": {
        "tsx": "dist/cli.mjs"
      },
      "engines": {
        "node": ">=18.0.0"
      },
      "optionalDependencies": {
        "fsevents": "~2.3.3"
      }
    },
    "node_modules/type-is": {
      "version": "1.6.18",
      "resolved": "https://registry.npmjs.org/type-is/-/type-is-1.6.18.tgz",
      "integrity": "sha512-TkRKr9sUTxEH8MdfuCSP7VizJyzRNMjj2J2do2Jr3Kym598JVdEksuzPQCnlFPW4ky9Q+iA+ma9BGm06XQBy8g==",
      "license": "MIT",
      "dependencies": {
        "media-typer": "0.3.0",
        "mime-types": "~2.1.24"
      },
      "engines": {
        "node": ">= 0.6"
      }
    },
    "node_modules/typescript": {
      "version": "7.0.2",
      "resolved": "https://registry.npmjs.org/typescript/-/typescript-7.0.2.tgz",
      "integrity": "sha512-8FYau96o3NKOhbjKi/qNvG/W5jhzxkbdm5sj9AbZ/5T5sWqn3hJgLfGx27sRKZWTvyzCP8dLRBTf5tBTSRVUNA==",
      "dev": true,
      "license": "Apache-2.0",
      "bin": {
        "tsc": "bin/tsc"
      },
      "engines": {
        "node": ">=16.20.0"
      },
      "optionalDependencies": {
        "@typescript/typescript-aix-ppc64": "7.0.2",
        "@typescript/typescript-darwin-arm64": "7.0.2",
        "@typescript/typescript-darwin-x64": "7.0.2",
        "@typescript/typescript-freebsd-arm64": "7.0.2",
        "@typescript/typescript-freebsd-x64": "7.0.2",
        "@typescript/typescript-linux-arm": "7.0.2",
        "@typescript/typescript-linux-arm64": "7.0.2",
        "@typescript/typescript-linux-loong64": "7.0.2",
        "@typescript/typescript-linux-mips64el": "7.0.2",
        "@typescript/typescript-linux-ppc64": "7.0.2",
        "@typescript/typescript-linux-riscv64": "7.0.2",
        "@typescript/typescript-linux-s390x": "7.0.2",
        "@typescript/typescript-linux-x64": "7.0.2",
        "@typescript/typescript-netbsd-arm64": "7.0.2",
        "@typescript/typescript-netbsd-x64": "7.0.2",
        "@typescript/typescript-openbsd-arm64": "7.0.2",
        "@typescript/typescript-openbsd-x64": "7.0.2",
        "@typescript/typescript-sunos-x64": "7.0.2",
        "@typescript/typescript-win32-arm64": "7.0.2",
        "@typescript/typescript-win32-x64": "7.0.2"
      }
    },
    "node_modules/undici-types": {
      "version": "6.21.0",
      "resolved": "https://registry.npmjs.org/undici-types/-/undici-types-6.21.0.tgz",
      "integrity": "sha512-iwDZqg0QAGrg9Rav5H4n0M64c3mkR59cJ6wQp+7C4nI0gsmExaedaYLNO44eT4AtBBwjbTiGPMlt2Md0T9H9JQ==",
      "license": "MIT"
    },
    "node_modules/unpipe": {
      "version": "1.0.0",
      "resolved": "https://registry.npmjs.org/unpipe/-/unpipe-1.0.0.tgz",
      "integrity": "sha512-pjy2bYhSsufwWlKwPc+l3cN7+wuJlK6uz0YdJEOlQDbl6jo/YlPi4mb8agUkVC8BF7V8NuzeyPNqRksA3hztKQ==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/update-browserslist-db": {
      "version": "1.4.0",
      "resolved": "https://registry.npmjs.org/update-browserslist-db/-/update-browserslist-db-1.4.0.tgz",
      "integrity": "sha512-WPJuOnjI9FWDct4fB+ej4Mz8opLaw5CDcZ2t44tFZ0vIQVYWzBhWR3mkixuUj/A7+vY4V9+ApOZ2YYLwdgq46w==",
      "dev": true,
      "funding": [
        {
          "type": "opencollective",
          "url": "https://opencollective.com/browserslist"
        },
        {
          "type": "tidelift",
          "url": "https://tidelift.com/funding/github/npm/browserslist"
        },
        {
          "type": "github",
          "url": "https://github.com/sponsors/ai"
        }
      ],
      "license": "MIT",
      "dependencies": {
        "escalade": "^3.2.0",
        "picocolors": "^1.1.1"
      },
      "bin": {
        "update-browserslist-db": "cli.js"
      },
      "peerDependencies": {
        "browserslist": ">= 4.21.0"
      }
    },
    "node_modules/utils-merge": {
      "version": "1.0.1",
      "resolved": "https://registry.npmjs.org/utils-merge/-/utils-merge-1.0.1.tgz",
      "integrity": "sha512-pMZTvIkT1d+TFGvDOqodOclx0QWkkgi6Tdoa8gC8ffGAAqz9pzPTZWAybbsHHoED/ztMtkv/VoYTYyShUn81hA==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.4.0"
      }
    },
    "node_modules/vary": {
      "version": "1.1.2",
      "resolved": "https://registry.npmjs.org/vary/-/vary-1.1.2.tgz",
      "integrity": "sha512-BNGbWLfd0eUPabhkXUVm0j8uuvREyTh5ovRa/dyow/BqAbZJyC+5fU+IzQOzmAKzYqYRAISoRhdQr3eIZ/PXqg==",
      "license": "MIT",
      "engines": {
        "node": ">= 0.8"
      }
    },
    "node_modules/vite": {
      "version": "8.4.2",
      "resolved": "https://registry.npmjs.org/vite/-/vite-8.4.2.tgz",
      "integrity": "sha512-d4dCHvfwICKgIMhjM/z7jeDck0b8i/Wx+gXXKNPeJ/kWiwssd8b0euHVSV1AXPJfnT/WcTIaxsueWBemexUpzw==",
      "license": "MIT",
      "dependencies": {
        "lightningcss": "^1.33.0",
        "picomatch": "^4.0.7",
        "postcss": "^8.5.34",
        "rolldown": "~1.4.0",
        "tinyglobby": "^0.2.17"
      },
      "bin": {
        "vite": "bin/vite.js"
      },
      "engines": {
        "node": "^20.19.0 || >=22.12.0"
      },
      "funding": {
        "url": "https://github.com/vitejs/vite?sponsor=1"
      },
      "optionalDependencies": {
        "fsevents": "~2.3.3",
        "napi-windows-process-start-time": "^0.1.0"
      },
      "peerDependencies": {
        "@types/node": "^20.19.0 || >=22.12.0",
        "@vitejs/devtools": "^0.7.1 || ^0.8.0 || ^0.9.0",
        "esbuild": "^0.27.0 || ^0.28.0",
        "jiti": ">=1.21.0",
        "less": "^4.0.0",
        "sass": "^1.70.0",
        "sass-embedded": "^1.70.0",
        "stylus": ">=0.54.8",
        "sugarss": "^5.0.0",
        "terser": "^5.16.0",
        "tsx": "^4.8.1",
        "yaml": "^2.4.2"
      },
      "peerDependenciesMeta": {
        "@types/node": {
          "optional": true
        },
        "@vitejs/devtools": {
          "optional": true
        },
        "esbuild": {
          "optional": true
        },
        "jiti": {
          "optional": true
        },
        "less": {
          "optional": true
        },
        "sass": {
          "optional": true
        },
        "sass-embedded": {
          "optional": true
        },
        "stylus": {
          "optional": true
        },
        "sugarss": {
          "optional": true
        },
        "terser": {
          "optional": true
        },
        "tsx": {
          "optional": true
        },
        "yaml": {
          "optional": true
        }
      }
    },
    "node_modules/web-streams-polyfill": {
      "version": "3.3.3",
      "resolved": "https://registry.npmjs.org/web-streams-polyfill/-/web-streams-polyfill-3.3.3.tgz",
      "integrity": "sha512-d2JWLCivmZYTSIoge9MsgFCZrt571BikcWGYkjC1khllbTeDlGqZ2D8vD8E/lJa8WGWbb7Plm8/XJYV7IJHZZw==",
      "license": "MIT",
      "engines": {
        "node": ">= 8"
      }
    },
    "node_modules/ws": {
      "version": "8.23.1",
      "resolved": "https://registry.npmjs.org/ws/-/ws-8.23.1.tgz",
      "integrity": "sha512-1rzWDSN0NOi3tpwgHsQExjWRoKUGtjCkJ2gZRaaRtzhYLboMytOI9pj9PU7yCgY37auqdd4OyLofZDbkeuZmPA==",
      "license": "MIT",
      "engines": {
        "node": ">=10.0.0"
      },
      "peerDependencies": {
        "bufferutil": "^4.0.1",
        "utf-8-validate": ">=5.0.2"
      },
      "peerDependenciesMeta": {
        "bufferutil": {
          "optional": true
        },
        "utf-8-validate": {
          "optional": true
        }
      }
    }
  }
}

```


## unified-audio-deck-services.ts

```text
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
    const safeProject = latest ? { ...project, generationJobs: latest.generationJobs, assets: [...(project.assets || []), ...(latest.assets || [])].filter((reference, index, all) => all.findIndex(item => item.assetId === reference.assetId && item.version === reference.version) === index) } : project;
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
      const lower = speech.toLocaleLowerCase(); const needle = word.toLocaleLowerCase();
      let cursor = 0; let rebuilt = ''; let index = lower.indexOf(needle, cursor);
      while (index >= 0) {
        const before = index > 0 ? speech[index - 1] : '';
        const after = speech[index + word.length] ?? '';
        const isWord = (character: string) => Boolean(character) && /[\p{L}\p{N}_]/u.test(character);
        rebuilt += speech.slice(cursor, index);
        if (!isWord(before) && !isWord(after)) rebuilt += spoken;
        else rebuilt += speech.slice(index, index + word.length);
        cursor = index + word.length;
        index = lower.indexOf(needle, cursor);
      }
      speech = rebuilt + speech.slice(cursor);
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
  if (Array.isArray(project.generationJobs)) for (const job of project.generationJobs) if (job?.outputAsset) references.push({ reference: job.outputAsset });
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
    if (item.sourceOutMs !== undefined && resolved.technical?.durationMs !== undefined && item.sourceOutMs > resolved.technical.durationMs + 100) return 'A timeline clip source-out point exceeds the registered audio duration.';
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
      if (!Number.isSafeInteger(clip.startMs) || clip.startMs < 0 || clip.startMs > 86400000) return 'Timeline clip positions must be non-negative whole milliseconds.';
      if (clip.sourceInMs !== undefined && (!Number.isSafeInteger(clip.sourceInMs) || clip.sourceInMs < 0 || clip.sourceInMs > 86400000)) return 'Clip source-in points must be non-negative whole milliseconds.';
      if (clip.sourceOutMs !== undefined && (!Number.isSafeInteger(clip.sourceOutMs) || clip.sourceOutMs < 1 || clip.sourceOutMs > 86400000 || (clip.sourceInMs ?? 0) >= clip.sourceOutMs)) return 'Clip source-out must be after its source-in point.';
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
      const speaker = project.speakers.find(item => item.id === row.speakerId); const voiceId = speaker?.voiceProfileId || process.env.KOKORO_VOICE || 'bf_emma'; if (descriptor.voices.length && !descriptor.voices.includes(voiceId)) return res.status(400).json({ error: 'The selected voice ID "' + voiceId + '" is not installed or available. Refresh Engines & Resources and choose one of the detected voice IDs.' }); const job = { id: crypto.randomUUID(), takeId: crypto.randomUUID(), sceneId: row.sceneId, scriptRowId: row.id, speakerId: row.speakerId, engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified' as const, engineLicenseWarning: 'Exact model and voice-pack rights have not been audited; do not assume commercial-use or redistribution permission.', generationInput: { text: row.text, voiceId, language: row.language || speaker?.language || process.env.KOKORO_LANG || 'en-gb', pauseAfterMs: row.pauseAfterMs ?? 0, pronunciationOverrides: row.pronunciationOverrides, speakerName: speaker?.name }, state: 'queued' as const, createdAt: new Date().toISOString(), totalChunks: 0, completedChunks: 0, events: [{ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info' as const, stage: 'queued', message: 'Take queued for the local CPU voice engine.' }] };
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
      const pendingJobs = backup.generationJobs.filter(job => job.state === 'queued' || job.state === 'running' || job.state === 'preparing').map(job => job.id);
      await writeProject(root, backup);
      for (const jobId of pendingJobs) enqueueSpeechJob(backup.id, jobId);
      return res.json({ project: backup, message: 'Backup restored. The project that was current immediately before restoration was retained as the new backup; unfinished takes were re-queued.' });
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

```


## .github/workflows/panelforge-validation.yml

```text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: panelforge-validation-${{ github.ref }}
  cancel-in-progress: true

jobs:
  validate:
    name: TypeScript and production build
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Production build
        run: npm run build

```


## README.md

```text
# Jinkymark Studio — Telemetry, Jinky AI & GIF Story

A full-featured PC hardware telemetry monitor, Sensor Panel template designer, 100-state gauge studio, parametric vector bezel customiser, local SDXL render studio (**Jinkymark Render Studio**), **Jinky** local LLM workbench, and **GIF Story Maker** (`C:\PanelForge`).

---

## Key Capabilities

### 1. Live PC Hardware Telemetry & Local Bridge
- **CPU & GPU**: Core/package temperatures, hotspot/VRAM junction temps, clock speeds, utilization percentages, package power, and wattage.
- **Motherboard, Cooling & RAM**: VRM/chipset temps, DIMM usage & thermal telemetry, CPU cooler / case fan / AIO pump RPMs.
- **Power & Storage**: Core voltage, `+12V / +5V / +3.3V` PSU rails, NVMe/SSD temperatures, and SMART health indicators.
- **PC Bridge**: Uses the existing local LibreHardwareMonitor HTTP JSON server through Jinkymark Studio's same-PC relay (`127.0.0.1:8085`), avoiding browser cross-origin restrictions. Enable LibreHardwareMonitor → Options → Remote Web Server → Run. Live sensor views show only readings received from a connected source; missing or stale data is shown as unavailable. Custom HTTP/WebSocket sources remain configurable.

### 2. Visual SensorPanel Designer
- Multi-resolution canvas presets (`2560 × 1440 QHD`, `1920 × 1080 FHD`, `1920 × 480 Case Bar`, `1280 × 800`, `1024 × 600`, `800 × 480`).
- Built-in templates including **Crimson Carbon 1440p** and **Crimson Carbon Blank (Modular 1440p)** where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and hardware icon is independently movable, resizable, and recolorable.
- Drag-and-drop widgets, resize handles, grid snapping, layer Z-order, lock/visibility controls, template JSON export/import, and borderless fullscreen display mode (`Launch Display`).

### 3. 100-State Gauge Studio & 100-Variation Matrix
- Upload numbered image sequences (`0..99` / `0..100` PNG, WebP, SVG) or slice grid sprite sheets (`10 × 10`, etc.) into 101-state gauges.
- **100-Variation Gauge Matrix (`5 × 5 × 2 × 2`)**: Combine 5 geometries (`Full Circle`, `270° Open Arc`, `180° Semi-Circle`, `Horizontal Bar`, `Vertical Pill`), 5 indicator styles (`Solid`, `Gradient`, `Needle`, `Dot Pin`, `Segmented 10/20/100`), 2 scale modes (`Minimal`, `Graduated`), and `Dark/Light` surfaces—plus Traffic-Light thresholds (`0–60` / `61–85` / `86–100`), Eco/Sport/Cyan cluster themes, skeuomorphic bezels, and target benchmark pins.

### 4. Vector & Textures Studio
- **Parametric Vector Bezels & Customiser**: Real-time sliders for outer radius, bevel thickness (`--ring-width`), radial tick marks (`0–100`), chamfered inner rings, CNC corner notches (`0/4/8/12`), metallic sheen, glow intensity (`--glow-intensity`), and CSS-variable theme states (`Dark`, `Light`, `Warning`, `Critical`). Exports **SVG**, **HTML+CSS Variables**, **React TSX**, **Vue SFC**, **Python (.py)** scripts, and **2D DXF** vector files, plus optional AI Bezel Spec prompts via Gemini (`gemini-4-hydrogen`).
- **Jinkymark Render Studio (SDXL & Forge Engine)**:
  - **Advanced Inpainting & Outpainting**: Interactive canvas mask painter (paint/erase/invert/reset/blur), denoising control, and directional `+25%` canvas outpaint expansion.
  - **Seamless Image Prompts**: 4 multi-slot reference inputs supporting IP-Adapter, PyraCanny, Depth, CPDS, or Img2Img weight & stop-at blending.
  - **Multi-Prompt Support**: Simultaneous `BREAK`-separated weighted prompt segments.
  - **Diverse Model Compatibility**: Live checkpoint switcher, LoRA stack with weights, and Refiner checkpoint support.
  - **Customizable Aspect Ratios**: Native SDXL 1MP presets (`1024×1024`, `1344×768`, `1408×640`, etc.) and custom pixel dimensions.
  - **Advanced Style Control**: Style preset chips plus live contrast, saturation, sharpness, CFG, sampler, and scheduler controls.
  - **Prompt Reweighting**: Built-in A1111 `(term:weight)` editor and token badge parser.
  - **High-Quality Face Swapping**: InsightFace / ReActor integration (`CodeFormer` / `GFPGAN` restoration).
  - **Hardware Performance Profiles**: Tuned presets including **RTX 3070 Ti 8GB · SDXL Lightning (6 steps)**.
- **Procedural Surface Textures**: Zero-download local canvas renderer for Brushed Titanium, 3K Carbon Fibre, Knurled Brass, Backlit Glass Pods, and Sci-Fi HUD overlays up to `2560 × 1440 PNG`.

### 5. Font Studio
- Browse, preview, toggle, download, or upload custom `.ttf`, `.otf`, `.woff`, `.woff2` fonts (with built-in LCD/7-segment and monospace telemetry presets).

### 6. Jinky Local Inference
- Open **Jinky** to check the local llama.cpp API, start or stop the service, and have a persistent local conversation with streamed responses.
- Task mode can route questions, explanations, local/web research, plan-only requests, and build/edit planning. Automatic routing uses visible deterministic phrase rules. Optional web search uses server-side **Tavily** only when `TAVILY_API_KEY` is configured in `.env` (restart Jinkymark Studio after editing `.env`; cited sources appear on the reply).
- When Jinky outputs a standalone single-file HTML, HTML/CSS/JS, or SVG app/page, the **Live App Preview** panel automatically opens alongside the conversation (with a sandboxed `<iframe sandbox="allow-scripts allow-forms">` isolated from Jinkymark Studio storage and local APIs), supports Preview/Source tabs, Reload, Copy HTML, Save `.html`, side or bottom docking, drag-resizable width and height, full-viewport Expand/Restore, and Close (`X`).
- Jinky role profiles can be selected automatically or explicitly (request analyst, planner, repository explorer, frontend, backend/sensor, implementer, verifier/reviewer). They are deterministic prompts for one model and do not grant broader workspace access or extra tools.
- Build requests targeting Jinkymark Studio workspace files first return a plan or clarification. After reviewing a plan, the user can explicitly prepare a patch request for selected files; clarification replies must be answered before patch mode is enabled.
- The project browser lets the user select up to five text files under the configured workspace (12,000 characters combined) and attach them to a prompt. It hides known credential locations and filenames, private-key/container formats, binaries, model weights, and downloaded/runtime folders; it cannot detect secrets embedded in otherwise ordinary source files. For complete selected files, Jinky can propose one unified diff affecting only existing selected files. Jinkymark Studio checks each changed path and source hash, previews whether the complete patch applies cleanly, and requires a separate confirmation listing all affected files before writing. File creation/deletion and arbitrary commands are unavailable.
- Default model and runtime paths reference the existing files under `C:\Gina_AI`; Jinkymark Studio does not copy or download the model/runtime. Optional `JINKY_LLAMA_SERVER_PATH`, `JINKY_MODEL_PATH`, `JINKY_PORT`, `JINKY_WORKSPACE_PATH`, and `TAVILY_API_KEY` values can be configured in `.env`.
- The service binds to `127.0.0.1:8080` by default. Its initial launch profile is 28 GPU layers, a 4096-token context, and six CPU threads; these are configured values, not measured performance. The model loads only when **Start Jinky** is selected.
- For a Jinkymark Studio-managed model process, Jinky shows elapsed loading time while the model is starting and records the measured process-to-ready duration when the health endpoint becomes ready.
- Jinky's validation panel can run only the existing `npm run lint` (`tsc --noEmit`) or `npm run build` (`vite build`) scripts after a confirmation. It reports captured output, exit status, and elapsed time, allows cancellation, checks that no pre/post hooks were added, and never installs dependencies or accepts a custom command. The build writes generated output to `dist/`.
- Prompt/output token counts and output speed appear only when llama.cpp reports token usage. Time to first output and total request time are measured in the browser; unavailable metrics are shown as unavailable. Conversation, preview layout, and recent prompts are stored in this browser's local storage.

---

## Windows Setup & Installation (`C:\PanelForge`)

Recommended for **RTX 3070 Ti (8 GB GDDR6X) + Ryzen 5 5600X**:

1. Place this project in `C:\PanelForge`.
2. Double-click **`Install-PanelForge.bat`**. It displays each source URL, download destination, and progress step while installing:
   - System runtime checks (`Node.js LTS`, `Git`, `Python 3.10`)
   - Jinkymark Studio npm dependencies (`node_modules`)
   - **PresentMon 2.6.1 x64** from its official release, with SHA-256 and Windows signature verification, into `tools\PresentMon\`
   - **SD WebUI Forge** cloned from `https://github.com/lllyasviel/stable-diffusion-webui-forge.git` into `forge-webui\`
   - **RealVisXL V4.0 Lightning** (`~6.46 GB`) downloaded from Hugging Face into `forge-webui\models\Stable-diffusion\`
   - Automatic `--api --cors-allow-origins=* --xformers --skip-python-version-check` configuration in `forge-webui\webui-user.bat`
   - Optional **ReActor (InsightFace)** extension clone into `forge-webui\extensions\sd-webui-reactor`
3. Answer `Y` when prompted at the end of the installer—or double-click **`Start-PanelForge.bat`** anytime to launch both SD WebUI Forge (`http://127.0.0.1:7860`) and Jinkymark Studio (`http://localhost:3000`).

---

### Music Studio (Phase 20 · Local Audio)
- **ACE-Step 1.5**: local health/model inventory checks plus asynchronous `/release_task` and `/query_result` jobs for singing (`text2music`), source-track cover (`cover`), continuation (`complete`) and selected-region regeneration (`repaint`). Cover/repaint use an imported source track; continuation passes the source as reference audio. Cover strength and repaint start/end times are configurable. Status checks remain read-only; jobs start only after an explicit user action. Configure `ACESTEP_API_URL` (default `http://127.0.0.1:8001`).
- **AudioCraft**: local MusicGen Small instrumental generation and AudioGen Medium sound effects when weights and Python packages are already installed. On the RTX 3070 Ti 8 GB profile, the 1.5B Medium models are routed to CPU by default to avoid VRAM overcommit; expect slower generation. AudioCraft documents a 16 GB GPU target for AudioGen Medium ([official AudioGen guide](https://github.com/facebookresearch/audiocraft/blob/main/docs/AUDIOGEN.md)).
- **Demucs**: vocals/instrumental stem separation when its checkpoint is already cached locally.
- **Persistent Track Library**: imported audio, generated WAVs and Demucs stems are rediscovered from the local Music Studio storage folder when the workspace reopens. Saved tracks can be selected again as sources for cover, continuation, repaint or stem separation.
- **Sequential GPU use**: only one heavy Music Studio worker runs at a time. Worker logs, job state, cancellation and WAV outputs are shown in the workspace.
- **Offline safety**: workers set Hugging Face/Transformers offline mode. The service can reuse the existing `C:\Gina_AI` Python environment and audio model folder as read-only fallbacks, without copying or modifying Gina files. Missing weights or packages are reported; no automatic downloads or dependency installations occur.
- **Basic & Expert workspaces**: Basic keeps the common prompt, presets and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature.
- **Musical presets**: Text to Song provides 24 genre presets, 16 mood presets, 12 vocal-style presets and 8 BPM presets. The Instrumental-only toggle clears lyrics and routes the request to MusicGen rather than the ACE-Step singing path.
- **AI Lyrics Generator**: creates original lyrics through the currently configured local Jinky/llama-server model, using the active model and sampling profile. Jinky must already be running; no cloud model, API key or external lyric service is used. Generated lyrics can be edited and sent directly to ACE-Step singing.
- **Source-audio workflows**: Open **Song Cover**, **Extend**, or **Edit**, import a source track in Track Library, select it in the task panel, enter the desired musical direction, then start the job. Song Cover uses ACE-Step `cover` with adjustable source influence; Extend uses `complete` with the source as reference audio; Edit uses `repaint` with explicit start/end seconds. These tasks use the existing local ACE-Step API and its server-side file path access. ACE-Step does not expose cancellation in the current API contract. The task routes are implemented in source; Windows runtime confirmation remains pending.

---

## Development Order & Deferred Video Studio
- **Video Studio (Phase 19) is on standby and is the final implementation stage.** It will not be built until the other phases are implemented/reviewed and a separate hardware-limit discussion is completed. The design must account for the RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline, realistic clip duration/resolution/FPS limits, segmented long-video workflows, VRAM/RAM peaks, CPU fallback, disk usage and OOM recovery. No Video Studio model/dependency downloads or implementation are authorised while it is on standby.
- **Next planned stage: Phase 21 Voice Audio Generation.** The existing Jinky Voice Mode already uses CPU-only Kokoro TTS and Faster-Whisper STT; the planned standalone UnifiedAudioDeck is not yet implemented. Bark's official MIT model is a short-segment candidate with small-model/offload options for 8 GB cards. XTTS v2 weights use CPML, which restricts model and output use to non-commercial purposes. Confirm licence compatibility before selecting XTTS. Voice engines must not be assumed to run concurrently on the 8 GB GPU; preserve local-only voice samples.

## Automatic AI Change Tracking
Every code change in this project is logged with version numbers, explanations, and exact code in **`PROJECT_CHANGELOG.md`** (enforced via **`AGENTS.md`**).


---

## Licensing, third-party components & usage rights

- **PanelForge application source:** MIT License — see [LICENSE](LICENSE).
- **Original project documentation and Help text:** Creative Commons Attribution 4.0 — see [documentation licence](LICENSES/DOCUMENTATION-LICENSE.md).
- **AI models, weights, voice packs, fonts, extensions and other third-party components:** each keeps its own terms. See the [model and engine licence register](MODEL_AND_ENGINE_LICENSES.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
- **Generated media and user inputs:** see [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md).
- **Privacy and data handling:** see [Privacy and Data Handling](PRIVACY_AND_DATA_HANDLING.md).
- **Security reporting:** see [SECURITY.md](SECURITY.md).

A public repository or MIT-licensed application does not make every bundled, downloaded or connected model commercially usable. Check the exact model and asset licence before use. Unverified components are not commercially cleared. XTTS v2 is non-commercial only under CPML.


### Runtime model licence warnings

Image Studio, GIF Story's ComfyUI model settings, and Music Studio now display a licence status for the selected model artefacts before the user proceeds. Exact canonical Bark and XTTS v2 identifiers are recognised; unknown model files remain **Unverified — do not assume permission**. This first warning layer is not an exact hash/revision audit and does not yet intercept downloads/imports or gate generation. Check [MODEL_AND_ENGINE_LICENSES.md](MODEL_AND_ENGINE_LICENSES.md) for scope and outstanding audits.

### Extended runtime licence warnings (v1.6.117)

The same conservative status panel now also appears in Jinkymark Render Studio for the active checkpoint/refiner/LoRAs, in Jinky for the selected GGUF and optional vision projector, in the Jinky Voice Sidecar for Kokoro/Whisper model and voice assets, and on each Font Studio card before activation. These assets remain Unverified until their exact upstream sources, versions and hashes are checked. The UI does not itself grant commercial permission.

---

## Connected Creative Ecosystem — planned architecture

PanelForge is being designed so compatible outputs from its studios can be reused across other studios: scripts and text, images, vector artwork, GIFs/animation, music, narration, audio and sound effects. The planned shared asset system will preserve original files, native studio projects, exact asset versions and source history while making cross-studio hand-off explicit and safe.

**Implementation status (2026-12-17):** Phase 21 UnifiedAudioDeck has been approved. Stage 21.1 has introduced the local shared-asset registry, versioned asset metadata, Music Studio output/import publishing, and initial AudioDeck project-storage APIs. These are backend foundations only: there is not yet a user-facing AudioDeck workspace or general cross-studio asset browser, and Windows runtime validation is pending. The full Asset Library remains proposed under undecided Phase 24; Video Studio remains the final implementation stage on standby.

See [docs/CONNECTED_CREATIVE_ECOSYSTEM.md](docs/CONNECTED_CREATIVE_ECOSYSTEM.md) for the complete specification, implementation order, acceptance checklist and restart instructions.


## Clear descriptions throughout the interface
PanelForge's UI explanation standard requires concise descriptions for tabs, sections, settings and actions, using inline hints, mouseover/focus tooltips or Help guides as appropriate. The goal is to make each feature understandable without cluttering the interface or forcing every explanation into the Help drawer. See [docs/UI_EXPLANATION_STANDARDS.md](docs/UI_EXPLANATION_STANDARDS.md). Existing UI coverage is being treated as an audit task; it is not yet claimed complete.


## Unified AudioDeck — initial workspace
The AudioDeck workspace is now exposed in the main navigation for local narration, audiobook, dialogue, voiceover and hybrid project organisation. The initial implementation includes project management, scenes/chapters, script rows and speaker profiles. Voice synthesis, cloning, timeline editing and export are later stages and are not yet available. Runtime validation remains pending. See [the Phase 21 implementation plan](docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md).


### AudioDeck Script Studio improvements
AudioDeck now supports scene/chapter rename and ordering, script-row ordering, per-row pronunciation mappings (`word = spoken form`), draft/ready review state, speaker assignment and safer deletion. The server rejects malformed scene, row or speaker references and invalid ordering. This remains a script/speaker editor: speech generation, cloning, timeline and export are not yet implemented.


### Unified AudioDeck engine preflight
AudioDeck includes a local engine inventory and resource preflight. Kokoro is discovered through the existing loopback Jinky voice sidecar without starting, stopping or modifying it. Exact model and voice-pack rights remain Unverified; no commercial clearance is implied. Host RAM readings come from the operating system, while GPU telemetry remains explicitly unavailable until a real probe is connected.

## Unified AudioDeck — Phase 21
AudioDeck is a local-first production workspace for narration, audiobooks, dialogue, voiceovers and hybrid audio. It includes Script Studio and Speaker Library, local Kokoro CPU take generation with chunk checkpoints/recovery, a non-destructive multitrack timeline with waveform seeking and synchronized mix preview, local audio import and Music Studio handoff, master/track/clip export, portable ZIP project bundles and validated backup restore.

- Speech engine: existing local Kokoro ONNX CPU sidecar only; no extra model downloads.
- Resource scheduler: serialises AudioDeck generation and export tasks; GPU telemetry remains unavailable until a real probe is connected.
- Licence: exact Kokoro model and voice-pack rights remain Unverified. Do not assume commercial use or redistribution permission. Reference recordings require rights/consent confirmation and are not cloned or uploaded.
- Export: WAV when FFmpeg is available; MP3/FLAC only when the respective encoders are detected. Portable ZIP bundles are uncompressed and limited to 512 MB.
- Validation: source implementation is committed; final build, API, FFmpeg, ZIP round-trip and Windows runtime tests remain pending the agreed final test window.


### AudioDeck voice-direction capability note
Speaker accent/voice notes and per-row delivery notes are preserved as production metadata. The current Kokoro CPU adapter selects an installed voice ID and language but does not apply free-text acting direction, emotion or accent conditioning. These notes are retained for editors and future compatible engines; do not expect them to alter current synthesis.


AudioDeck validates manually selected Kokoro voice IDs against the live local voice inventory before queueing generation when the sidecar reports its installed voices. Refresh Engines & Resources and select a detected ID if a profile contains an unavailable voice.


### AudioDeck automated validation
The repository validation workflow runs TypeScript checking, AudioDeck API integration tests (including a mock local Kokoro sidecar generation path and portable project bundle round-trip), and a production build. The tests do not replace Windows hardware/model/FFmpeg acceptance testing.

```


## PROJECT_ISSUES_AND_FIXES.md

```text
# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archives `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` and `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` are committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.

## LIC-002 — Extend runtime licence status to remaining active model and asset selectors

- **Observed gap:** The v1.6.116 shared warning covered Image Studio, GIF Story and Music Studio but not Render Studio, Jinky GGUF/vision, the Kokoro/Whisper voice sidecar or Font Studio.
- **Attempted fix (v1.6.117):** Reused the shared conservative warning panel in Render Studio's active checkpoint/refiner/LoRA controls, Jinky's selected GGUF/mmproj area, the Jinky voice settings card, and each Font Studio card before activation. Updated in-app Help and compliance documentation.
- **Status:** Implemented in GitHub source; no build or Windows runtime validation run. All newly covered third-party assets remain Unverified until exact versions, sources and hashes are audited.

## PLAN-004 — Phase 21 UnifiedAudioDeck implementation plan prepared (2026-12-17)

- **Intent:** Convert the existing Phase 21 requirements and Connected Creative Ecosystem baseline into a repository-specific, staged implementation plan before any application code or model/dependency work.
- **Repository evidence reviewed:** `AGENTS.md`, current changelog and handover, `BUILD_ROADMAP.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, Music Studio UI/backend/worker, `server.ts`, feature catalogue and Jinky voice client path. The inspected main baseline was `9e231e712a2174070145e490def0b249b59ca134`.
- **Recommended plan:** `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`. It defines the minimum shared asset contract/registry, Music Studio publishing and AudioDeck consumption, project/script/speaker/job/take/timeline models, candidate engine adapter strategy, hardware/resource gates, staged 21.1–21.7 delivery, target files and acceptance/regression tests.
- **Important constraints:** AudioDeck remains separate from Jinky chat voice. Bark/XTTS/Kokoro remain candidates pending exact compatibility, licence, local availability and measured hardware review. XTTS v2 CPML non-commercial terms must be visible if selected. No engine is selected or downloaded by this plan.
- **Approval:** User explicitly approved the plan on 2026-12-17. Stage 21.1 implementation is authorised; later stages remain separately gated.
- **Stage 21.1 action (v1.6.122):** Added shared asset contracts and local registry, safe registration/hash verification, Music Studio generated/imported output publishing, AudioDeck project types/storage APIs, server route registration, storage ignore rules and environment-variable documentation.
- **Status:** Stage 21.1 backend foundation committed; build/lint, automated API tests and Windows runtime validation pending. No dependency/model downloads or cross-project transfers. Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred.


## UI-DISC-001 — Missing or unclear explanations across tabs and controls
- **Reported:** 2026-12-17 by the user. Many PanelForge tabs and controls do not explain what they are or what they do.
- **Evidence:** User identified the Local GGUF Model Selector tooltip as a positive example; broader UI audit has not yet been performed.
- **Decision:** Approved project-wide UI explanation/discoverability standard in `docs/UI_EXPLANATION_STANDARDS.md`.
- **Required approach:** Use concise tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides depending on the item. Do not force every explanation into Help. Avoid clutter and do not rely on hover-only content for essential warnings/instructions.
- **Current status:** Standard documented; existing UI audit and implementation remain outstanding. Apply the standard to every new UI element and improve existing areas incrementally when touched.
- **Validation:** Documentation write/read-back only; no UI source changes or runtime validation in this checkpoint.


## Phase 21.2 — Script and Speaker Management delivery record (v1.6.124)
- **Scope:** Introduce project-persisted script rows, speaker metadata, and a first AudioDeck workspace UI for project/scene/script/speaker management.
- **Implementation:** Source changes are recorded in v1.6.124. Older schema-v1 projects read with an empty scriptRows collection; opening alone does not rewrite project files.
- **Known limitation:** Speech generation, voice cloning, engine loading, audio timeline and export are not implemented in this stage and are explicitly described as unavailable in the UI.
- **Validation status:** GitHub writes/read-back only. Build, lint, API tests and Windows runtime behaviour remain unverified until the final test window.


## v1.6.125 — AudioDeck script integrity and editing safeguards
- **Observed gap:** The initial editor could not reorder script rows, edit pronunciation overrides or reorder/rename/delete scenes. The project API validated the outer project shape and shared asset references but did not verify scene and speaker relationships inside script rows.
- **Change attempted:** Added editor controls and server-side checks for unique scene/row/speaker IDs, valid scene and speaker references, valid status/pause/override data, bounded text fields, and continuous scene/row ordering. Scene/speaker deletion now explains and confirms the related in-memory changes.
- **Files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `unified-audio-deck-services.ts`.
- **Status:** Implemented in source; not runtime-confirmed. Build/API/runtime testing is deferred to the agreed final test window.


## v1.6.126 — AudioDeck engine inventory and resource preflight
- **Observed gap:** AudioDeck had engine/resource type placeholders but no live inventory or host resource preflight. Source review also found an unescaped apostrophe in the AudioDeck feature catalogue how-to string.
- **Change attempted:** Added a read-only local Kokoro sidecar health adapter and resource endpoint. The adapter validates loopback-only endpoints, reports real sidecar readiness and actual voice IDs, marks exact model/voice rights Unverified, and leaves GPU metrics null pending a real probe. Added a visible Engines & Resources tab and corrected the catalogue string quoting.
- **Files:** `audiodeck-engine-services.ts`, `src/types/unifiedAudioDeck.ts`, `server.ts`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Status:** Implemented in source and queued for final validation; not runtime-confirmed. No Jinky sidecar source changes.

## v1.6.127 — AudioDeck generation, timeline, export and cross-studio implementation
- Observed gaps: AudioDeck had script/speaker editing and engine discovery but no runnable speech adapter, generation lifecycle, non-destructive timeline, export, portable bundle round-trip, backup restore or direct Music Studio handoff.
- Changes attempted: Added a typed local Kokoro CPU adapter; persistent serial scheduler and resource modes; snapshot-based chunked speech generation with local recovery/retry; WAV assembly and registry publishing; track/clip timeline editing and validation; Web Audio synchronized preview and decoded waveforms; local audio import; master/track/clip export with encoder detection; stored ZIP project bundle export/import with CRC/path/reference checks; backup restore; Music Studio handoff; asset licensing metadata propagation.
- Important limitations: Only Kokoro CPU is implemented. Voice cloning and other candidate engines are not implemented. Exact model/voice rights remain Unverified. No dependencies or models were added.
- Affected files: see the v1.6.127 section in PHASE_DELIVERY_LOG.md.
- Status: Implemented in source and GitHub read-back verified; not runtime-confirmed. No build, lint, API, FFmpeg, ZIP round-trip, Windows or model synthesis tests have been run. Retain as pending final validation.


## v1.6.128 — AudioDeck generation used stale saved script content
- **Observed gap:** The Generate take action submitted a request against the server's saved project without first saving the current editor state. Unsaved script text, readiness, speaker, language or pronunciation changes could therefore be rejected or ignored, making the generated take differ from what the editor displayed.
- **Evidence/root cause:** `generateRow` posted directly to `/api/unified-audio-deck/projects/:id/script-rows/:rowId/generate`; unlike export, it did not call the existing project save routine first. The server intentionally reads the persisted row and snapshots that exact data into the take.
- **Fix attempted:** Generation now saves the current project first and only queues the take if the save succeeds. The pronunciation tooltip now accurately states that whole-word, case-insensitive replacements are applied before synthesis.
- **Affected file:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Status:** Source change committed/read back; runtime confirmation pending final test window.


## v1.6.129 — Clarify metadata-only voice direction fields
- **Observed gap:** Speaker accent/voice notes and script delivery notes were displayed next to generation controls without clearly stating that the current Kokoro adapter does not use free-text direction or accent conditioning. This could imply those notes changed the generated performance.
- **Evidence/root cause:** The speech adapter request accepts text, voice ID, language and speed only; `runSpeechJob` does not pass delivery/accent notes to the sidecar.
- **Change:** Added contextual tooltips to both fields explaining that they are preserved as project metadata and do not alter current Kokoro synthesis. Updated the Phase 21 specification and README.
- **Affected files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`.
- **Status:** Source/documentation change committed; runtime UI confirmation pending final test window.


## v1.6.130 — Reject unavailable AudioDeck voice IDs before queueing
- **Observed gap:** Speaker profiles allow a manually entered Kokoro voice ID. An unknown ID could be accepted into the generation queue and fail later inside the sidecar, after a job/take had already been created.
- **Change:** The generation API now compares the selected/default voice ID against the live engine inventory when that inventory provides voice IDs. It returns a clear 400 response before creating a job if the voice is not installed/available. When the sidecar does not report a voice list, the adapter's normal synthesis error remains authoritative.
- **Affected file:** `unified-audio-deck-services.ts`.
- **Status:** Source committed/read back; runtime validation pending.


## v1.6.131 — Add repeatable repository validation workflow
- **Observed gap:** The repository had no GitHub Actions workflow to run its existing TypeScript validation (`npm run lint`) and production build (`npm run build`) after source changes.
- **Change:** Added `.github/workflows/panelforge-validation.yml` for pushes and pull requests targeting `main`, plus manual `workflow_dispatch`. It uses Node.js 22, `npm ci`, `npm run lint` and `npm run build`. Permissions are read-only and concurrency cancels superseded runs.
- **Status:** Workflow file committed and enabled. GitHub reports no workflow runs yet; no passing CI result is claimed. The current connector could not dispatch a run.


## v1.6.132 — Final CI validation and AudioDeck API test coverage
- **Observed issues from automated validation:** (1) `npm ci` initially failed because `package.json` declared `playwright-core@^1.66.0` while the lockfile root dependency and package entry were missing; (2) after lock correction, TypeScript identified the widened `engineLicenseStatus: 'unverified'` literal in the generation job object; (3) new integration-test runs exposed test-harness omissions (the Creative Asset routes were not registered in the test Express app) and a missing test response type field.
- **Fixes:** Added the exact registry integrity entry for the already-declared Playwright Core package to `package-lock.json`; preserved the licence status as a literal with `as const`; registered Creative Asset routes in the integration-test harness; corrected the imported-project test type.
- **New automated coverage:** Project creation; rejection of a missing scene reference; valid script/speaker save and reopen; rejection of an unavailable voice ID; local adapter synthesis through a mock loopback Kokoro sidecar; generated WAV registration/content resolution; portable ZIP bundle export/import including generated asset remapping.
- **Final evidence:** GitHub Actions run `50006448839` completed successfully: `npm ci`, `npm run lint`, `npm run test:audiodeck` (5 tests, 5 passed, 0 failed), and `npm run build`. npm audit reported 0 vulnerabilities in that run.
- **Status:** Linux CI checks pass. Windows runtime, actual installed Kokoro model synthesis, FFmpeg encoder/export, actual user project storage, RTX/RAM behaviour and Jinky/Music Studio regression remain untested on the user's PC.

```


## docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md

```text
# Phase 21 UnifiedAudioDeck — Repository Implementation Plan

**Record:** v1.6.121  
**Date:** 2026-12-17 UTC  
**Status:** Approved by the user on 2026-12-17. Stage 21.1 backend foundation is committed; Stage 21.2 script/speaker management is now being implemented. Later engine, generation, timeline and export stages remain gated.  
**Repository baseline inspected:** `main` at `9e231e712a2174070145e490def0b249b59ca134`  
**Scope:** Standalone voice/audio production workspace, built on the Connected Creative Ecosystem contract.

## 1. Decision and approval boundary

This plan is the deliverable for the current work session. The user's instruction to prepare the plan is **not** approval to implement Phase 21, add dependencies, install Python packages, download models, or activate generation engines.

Recommended direction:
- Build UnifiedAudioDeck as a separate production workspace; do not merge it into Jinky's conversational voice controls.
- Build the minimum reusable creative-asset contract and registry foundation in Phase 21.1, then integrate Music Studio and AudioDeck through that shared contract.
- Keep native Music Studio and AudioDeck projects independently editable. The future full Asset Library / Creative Project shell remains Phase 24 and undecided.
- Use engine adapters so model choice can be changed without rewriting project, script, timeline or export formats.
- Do not lock Bark or XTTS v2 as mandatory engines. Reassess exact model revisions, licence terms, local availability, hardware fit and output rights before engine selection.
- Conservative resource mode is the default; one heavy GPU model at a time. Preserve Kokoro CPU as a possible fallback only through a deliberately isolated adapter and verified local availability.

Approval required before Stage 21.1 implementation and before any later engine/dependency/model acquisition. The user can approve the plan as a whole or request changes; each stage still has its own completion and validation gate.

## 2. Repository facts established during inspection

- Current branch is `main`; inspected head is `9e231e712a2174070145e490def0b249b59ca134`.
- Existing Music Studio UI is `src/components/musicStudio/MusicStudioWorkspace.tsx`; its backend is `music-studio-services.ts`, registered by `server.ts`.
- Music Studio already stores imported/generated audio and stems beneath its own configurable storage root, exposes track discovery and job output routes, and serialises its worker jobs. This is a useful integration source, but its current path-based track library is not yet the shared versioned asset contract.
- Music Studio service registration currently occurs directly in `server.ts`; a new service module can follow the existing registration pattern.
- The feature catalogue is `src/data/featureCatalog.ts`; the master offline Help content is `PROJECT_FEATURE_CATALOG.md`, with the searchable Help UI in `src/components/help/HelpDrawer.tsx`.
- Jinky's conversational voice path already exists in `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx`. It must remain operational and separate.
- The inspected recursive repository tree showed no Bark or XTTS v2 implementation.
- The current roadmap records the RTX 3070 Ti 8 GB, Ryzen 5 5600X and 32 GB RAM baseline. No new runtime measurement was performed in this planning task.
- The package manifest does not currently declare a dedicated audio timeline/editor library or a new AudioDeck engine dependency. No dependency is selected by this plan.

These are repository observations, not claims of Windows runtime validation.

## 3. Target user experience

UnifiedAudioDeck is a standalone workspace for five production types:

1. Narration.
2. Audiobooks and chapter-based narration.
3. Multi-character dialogue.
4. Voiceovers.
5. Hybrid productions combining speech, music, ambience and effects.

A user should be able to create a project, write or import a script, organise scenes/chapters and speaker rows, assign voices, generate individual takes, compare alternatives, arrange approved clips with music/effects, save and reopen the project, and export a finished master plus individual tracks.

The workspace should have:
- Project browser and production-type setup.
- Script Studio with scenes/chapters and ordered rows.
- Speaker/Voice Library with reusable local profiles.
- Generation queue and take comparison.
- Non-destructive multitrack Audio Timeline.
- Export, project recovery and diagnostics.
- Real chronological Live Action Feed with truthful job state, elapsed time, stage, severity and expandable details.

Do not expose controls for capabilities that an installed/selected engine does not support.

## 4. Shared creative-asset foundation — mandatory first stage

### 4.1 Contract

Recommended new type modules:
- `src/types/creativeAssets.ts`
- `src/types/unifiedAudioDeck.ts`

The asset manifest should be schema-versioned and include:
- Stable `assetId` independent of file path.
- Immutable/versioned `assetVersion`.
- Display name, media family, MIME type, extension and format.
- Managed storage reference resolved only by the backend; never accept arbitrary filesystem paths from renderer/UI clients.
- Byte size and SHA-256 content hash.
- Creation/import time, source studio, source project, source job/take and origin type.
- Parent/source asset ID and exact version for derived assets.
- Relevant measured audio metadata: duration, sample rate, channels, bit depth, codec and measured loudness only when actually available.
- Availability/integrity state and optional tags/notes.
- Rights/licence metadata as a future extension point only; do not infer permission or implement the deferred licensing work here.

Project references must pin exact asset IDs and versions. Updating an asset creates a new version or a derived asset; it must not silently mutate a version already used by a project.

### 4.2 Registry and storage

Recommended backend module: `creative-asset-services.ts`.

Responsibilities:
- Register completed outputs and user imports.
- Resolve and validate asset IDs/versions.
- List/search assets by supported filters.
- Verify file existence, size and hash.
- Return safe local playback/download handles, not unrestricted filesystem paths.
- Record provenance and derived-from relationships.
- Report missing/unavailable assets and support explicit relinking.
- Protect referenced assets from silent deletion/replacement.

Use a managed data root with a configurable environment setting and a documented default under PanelForge's own storage. Keep metadata separate from large media files. Use atomic metadata writes and safe path canonicalisation. Before choosing SQLite or another index technology, inspect the supported Node runtime and existing installed capabilities; do not add a native database dependency merely for convenience. The first implementation should remain simple, recoverable and migratable.

### 4.3 Capability declarations

Define explicit per-studio capability records for:
- Media families and formats accepted.
- Import, reference, preview, edit and export support.
- Whether a destination edits natively, embeds a reference, or imports a flattened copy.
- Required conversions and known limitations.

Phase 21 needs audio/music and structured text/script capabilities first. Do not claim Image, GIF, Video or other studios are integrated until each has a tested adapter. Video Studio stays deferred.

### 4.4 Music Studio integration

Modify `music-studio-services.ts` only after the shared contract exists:
- Register completed generated audio and stems as shared assets with source job/action provenance.
- Register imported tracks as user-imported assets.
- Add a safe asset-reference listing/resolution path for AudioDeck.
- Preserve current Music Studio storage and its existing track workflows during migration.
- Avoid moving or duplicating large source files. The registry should reference managed originals where safe.
- Keep existing API routes compatible; do not break existing track selection or ACE-Step/AudioCraft/Demucs jobs.

The first end-to-end proof is Music Studio → shared asset registry → AudioDeck timeline → save/reopen with the exact same asset version.

### Stage 21.1 implementation checkpoint — v1.6.122
- Implemented schema-v1 shared asset and AudioDeck project types.
- Added a local-only shared asset registry API. Registry records contain stable IDs, version, source provenance, file size, SHA-256, media family, MIME/extension, timestamps and a private server-side storage path. Renderer-facing records omit storage paths.
- Asset registration is a server-internal operation that requires an approved studio storage root and checks real paths to prevent symlink/path escape. Existing file bytes are not moved or rewritten. Re-registering unchanged bytes is idempotent; changed bytes at the same path are rejected rather than silently mutating a version.
- Added local-only asset list, metadata, content and SHA-256 verification endpoints.
- Music Studio now publishes generated MusicGen/AudioGen/Demucs outputs, ACE-Step outputs and imported tracks to the registry. Registry failures are logged as warnings without falsely failing an otherwise completed Music Studio generation/import.
- Added local-only AudioDeck project create/list/read/update APIs with schema version 1, the five production types, an empty initial project structure, atomic JSON replacement and a `.bak` copy on update. Unknown project fields are retained during supported-schema updates; unsupported schema versions are rejected without saving.
- Defined persistent generation job/take/event contracts and the hardware resource-gate snapshot contract. Resource telemetry is nullable until a real probe supplies it; no activity or GPU values are fabricated. New project documents initialise `generationJobs: []`.
- Storage defaults: `storage/creative-assets/` and `storage/unified-audio-deck/projects/`; optional overrides are `PANELFORGE_CREATIVE_ASSETS_DIR` and `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Both storage trees are ignored by Git and the variables are documented in `.env.example`.
- No UI, voice engines, script editor, timeline, conversion pipeline, dependency or model download is included in this stage checkpoint.
- **Validation status:** Source was committed and re-read from GitHub. TypeScript build/lint, automated API tests, Windows path behaviour, atomic-replace behaviour and full Music Studio runtime integration have not yet been run.

## 5. AudioDeck project and data model

Recommended project entities:
- **Project:** ID, schema version, name, production type, timestamps, project settings, selected export profile.
- **Scene/chapter:** stable ID, order, title and optional notes.
- **Script row:** stable ID, scene ID, order, text, speaker ID, voice/engine profile reference, language, pronunciation overrides, supported delivery instructions, pause/silence settings and row status.
- **Speaker profile:** stable ID, display name, selected voice adapter/profile, language/accent metadata only where supplied, user notes, favourites and local reference-sample asset references.
- **Generation job/take:** unique job and take IDs, row/speaker references, engine ID/version, settings, timestamps, state, log events, output asset ID/version and failure details.
- **Timeline track/clip:** stable IDs, track role, exact asset ID/version, start position, source in/out, gain, fades, mute/solo/lock and ordering.
- **Project dependency:** exact shared asset references, including Music Studio music/effects and generated speech.

Persist the project in a versioned, human-recoverable project document beneath a dedicated AudioDeck project directory. Save atomically, keep backups, validate migrations, and never discard unknown future fields when opening a project created by a newer version. The project bundle export should include the editable project document and only the media the user chooses to package.

## 6. Backend and frontend file plan

The following are proposed target paths, not files created in this planning update. Confirm actual app navigation/registration points against the current tree immediately before implementation.

| Area | Proposed path | Responsibility |
|---|---|---|
| Shared contract | `src/types/creativeAssets.ts` | Asset manifest, version, provenance and studio capability types |
| AudioDeck types | `src/types/unifiedAudioDeck.ts` | Project, scene, row, speaker, job/take and timeline contracts |
| Shared backend | `creative-asset-services.ts` | Registry, safe storage resolution, integrity and reference APIs |
| AudioDeck backend | `unified-audio-deck-services.ts` | Project CRUD, script/speaker CRUD, engine inventory, job queue, timeline/export APIs |
| Engine contracts | `src/types/voiceEngine.ts` or equivalent | Engine adapter interface and capability declarations |
| Engine adapters | `tools/voice_engines/` (one adapter per approved engine) | Isolated engine invocation and output validation |
| UI workspace | `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` | Main production workspace and mode navigation |
| Script UI | `src/components/unifiedAudioDeck/ScriptStudio.tsx` | Scene/chapter and row editing |
| Voice UI | `src/components/unifiedAudioDeck/VoiceLibrary.tsx` | Local speaker profiles and voice selection |
| Generation UI | `src/components/unifiedAudioDeck/GenerationQueue.tsx` | Queue, progress, retry and take comparison |
| Timeline UI | `src/components/unifiedAudioDeck/AudioTimeline.tsx` | Non-destructive multitrack arrangement |
| Export UI | `src/components/unifiedAudioDeck/ExportPanel.tsx` | Master, track and project bundle export |
| Shared client | `src/utils/creativeAssets.ts` | Typed API client and safe asset-reference actions |
| Help/catalogue | `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, relevant Help/InfoTooltip content | In-app and offline user guidance |
| Integration | `server.ts`, actual app navigation/root component, `music-studio-services.ts` | Service registration, workspace exposure and Music Studio publishing |
| Project records | `BUILD_ROADMAP.md`, issue/phase/changelog/handover/archive records | Status, delivery and recoverability |

No UI or backend file should be created until the user approves the plan.

## 7. Engine strategy and licence gate

Use an adapter interface with capability reporting, health/availability checks, resource requirements, supported languages, voice-profile support, maximum practical chunk size, cancellation support and output format.

Candidates previously discussed:
- **Kokoro ONNX:** existing CPU voice technology in the Jinky sidecar; possible low-resource fallback, but reuse must be assessed without coupling AudioDeck to Jinky chat or changing its current path.
- **Bark:** candidate for expressive short segments, not a proven long-form audiobook engine. Its full model is unsuitable to assume on an 8 GB GPU; any small/offload profile needs measured validation.
- **XTTS v2:** candidate only if its CPML non-commercial restriction is acceptable for the user's intended use. It must never be labelled commercially cleared.

Do not make Bark/XTTS mandatory or download either during this phase-plan task. Before engine selection, verify exact source/revision, code and weight licences separately, language/voice quality, supported Python/runtime versions, disk footprint, CPU/GPU memory peaks, generation speed and recovery behaviour. The deferred licensing work remains deferred; this gate is only to avoid an unsafe engine choice, not to start the broader licence audit.

Voice cloning/reference-sample workflow:
- Explicit user-initiated action and clear confirmation.
- Local-only storage and processing by default.
- No upload, remote API or community sharing without a separately named, disclosed and approved service.
- Record consent/source and references; provide deletion/export controls and dependency warnings before removing a referenced voice.
- Do not generate a clone of a person without appropriate rights/consent.

## 8. Hardware and reliability design

Baseline from project records: RTX 3070 Ti 8 GB, Ryzen 5 5600X, 32 GB RAM. Treat as a planning baseline, not measured capacity.

Recommended defaults and controls:
- Conservative mode on first launch.
- One heavy GPU model resident/active at a time; coordinate with existing PanelForge GPU workloads instead of starting a competing process.
- Queue or defer GPU jobs while Image Studio, Render Studio, GIF/ComfyUI or other heavy tasks are active where reliable telemetry is available.
- CPU fallback only when the chosen engine supports it and measured performance is acceptable.
- Short, bounded script chunks; preserve successful chunks/takes when a later chunk fails.
- Retry individual rows without replacing successful takes.
- Explicit cancellation only where the engine actually supports cancellation.
- Preflight disk-space and output-path checks; no automatic cleanup of user assets.
- Catch out-of-memory failures, release engine resources, retain completed work and offer a safe retry path.
- Conservative/Balanced/Performance presets must be based on measurements; do not advertise a preset as safe before target-PC testing.
- Live Action Feed must report actual engine load, queue, stage, elapsed time, output verification and failures. No simulated percentage or invented ETA.

## 9. Delivery stages and file-level acceptance gates

### 21.1 — Shared foundation and project storage
Deliver asset types/schema, registry, safe storage resolver, AudioDeck project schema/storage, atomic save/recovery, job model and resource-gate contract.

Acceptance:
- Asset ID/version/provenance persists across restart.
- Hash/size/file existence validation works.
- Unsafe paths and unsupported references are rejected.
- Exact versions remain pinned in projects.
- Music Studio publishing can register a completed existing output without moving/overwriting it.
- No full Asset Library UI or Creative Project shell is introduced.

### 21.2 — Script and speaker management
Deliver production types, scenes/chapters, ordered script rows, speaker profiles, language/pronunciation/delivery overrides and local voice-library references.

Acceptance:
- Create/edit/reorder/delete scenes and rows safely.
- Reusable speakers can be assigned across scenes.
- Project save/reopen preserves IDs, order and settings.
- Deleting a referenced speaker/sample prompts with dependency information.

### 21.3 — Engine adapters and resource manager
Deliver adapter contract, diagnostics, inventory, resource scheduler and only the explicitly selected engine adapters.

Acceptance:
- Missing engine/weights are reported accurately; no auto-download.
- Only supported controls are exposed for each engine.
- GPU concurrency is blocked/queued by the resource policy.
- CPU fallback is tested if claimed.
- Jinky conversational TTS/STT remains unaffected.

### 21.4 — Generation, chunks and takes
Deliver queued jobs, chunk state, output validation, per-row retry and take comparison.

Acceptance:
- Unique job/take IDs and real states/logs.
- Completed chunks survive failure/restart.
- Failed or retried takes do not overwrite successful takes.
- Success is shown only after output existence, size and format are verified.
- Cancellation is only offered where supported.

### 21.5 — Non-destructive audio timeline
Deliver track/clip model, waveform display, scrub/playback, trim/split/move/duplicate/remove, gain/fades, silence/gaps/overlaps, crossfades, mute/solo/lock, undo/redo and autosave.

Acceptance:
- Edits are reversible and preserve source assets.
- Music Studio asset insertion uses exact shared asset references, not arbitrary paths.
- Save/reopen restores timeline and exact asset versions.
- Unsupported formats are rejected or use an explicit derived conversion.

### 21.6 — Export and recovery
Deliver WAV master, MP3/FLAC only where verified encoders exist, individual track/clip export, portable project bundle, backup and recovery.

Acceptance:
- Export settings are visible and loss/format limitations are explained.
- Bundle reopens with scenes, speakers, settings, takes, timeline and media references intact.
- Missing media is reported with a relink workflow.
- Disk-full/interrupted export does not corrupt the source project.

### 21.7 — Cross-studio integration and documentation
Deliver the Music Studio ↔ AudioDeck workflow, publish/insert/open actions, exact-version dependency checks, Help/catalogue/description updates and final delivery records.

Acceptance:
- Generate or import music in Music Studio, register it, insert it into AudioDeck, save/reopen and verify the same asset version.
- Export AudioDeck narration/dialogue as reusable shared assets with provenance.
- Existing Music Studio jobs/library and Jinky voice chat remain functional.
- Help, feature descriptions, README, roadmap, issue history, dependencies, changelog, archive and phase log are updated as applicable.
- Full Windows workflow is directly tested before runtime-confirmed status.

## 10. Test strategy

Run tests in layers; do not wait until the end to discover contract or storage defects.

1. **Schema/unit:** version validation, ID uniqueness, asset provenance, hash validation, project migrations, path traversal rejection, capability filtering.
2. **Service/API:** local-request restrictions, project CRUD, atomic writes, job lifecycle, output validation, asset register/resolve, missing-file and relink handling.
3. **Integration:** Music Studio generated/imported output → registry → AudioDeck; derived conversion preserves source; exact versions survive reopen.
4. **UI:** scene/row editing, speaker assignment, queue/take comparison, timeline edits, undo/redo, export and Help descriptions.
5. **Recovery/failure:** app restart mid-queue, failed chunk, disk full, engine crash, OOM, missing asset, interrupted export and stale project schema.
6. **Regression:** Music Studio ACE-Step/AudioCraft/Demucs flows, track library, Jinky conversational TTS/STT, and unrelated studio launch/navigation.
7. **Target Windows validation:** actual hardware/resource telemetry, no fabricated progress, real output playback, complete project save/reopen/export cycle.

No test has been run by this plan. Build/lint/runtime validation remains pending until implementation and the user's normal validation window.

## 11. Risks and explicit non-goals

- **Engine licence/usage mismatch:** do not select XTTS v2 for unrestricted/commercial workflows; show a clear non-commercial restriction if ever offered. Exact licence/asset compliance work remains deferred.
- **8 GB VRAM contention:** sequential resource management and CPU fallback are mandatory; no concurrent heavy model assumption.
- **Audio quality/latency:** engine capability and language/voice quality require actual comparative tests before default selection.
- **Large media storage:** reference files, do not duplicate them unnecessarily; check disk space and retain integrity metadata.
- **Native project compatibility:** keep the project schema versioned and independently editable.
- **Shared-asset scope creep:** Phase 21 implements only the minimum contract/registry and audio/text capabilities. Phase 24 full Library UI, Creative Project graph and global shell remain undecided.
- **Video:** Phase 19 remains final-stage standby. No video dependencies, models or workflows are part of Phase 21.
- **Licensing:** no licence-document overhaul or blanket clearance is part of this work.

## 12. Approval checklist

The plan is **proposed** and awaits explicit user approval. Approval should cover:
- [ ] Phase 21 scope and five production types.
- [ ] Minimum shared asset contract/registry as the first implementation stage.
- [ ] Music Studio integration through exact shared asset references.
- [ ] Separate AudioDeck workspace and preservation of Jinky voice chat.
- [ ] Engine-adapter strategy with Bark/XTTS/Kokoro treated as candidates pending gates.
- [ ] Hardware-aware queueing, chunk recovery and Conservative default.
- [ ] Staged 21.1–21.7 delivery and acceptance tests.

The user may approve the plan as written or ask for changes. Do not begin implementation, dependency installation or model downloads until approval is explicit.

## 13. Resume instructions for every AI

Any AI continuing PanelForge work must read `AGENTS.md`, this plan, `docs/WORK_SESSION_HANDOVER.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, the current roadmap and latest changelog; verify `main` and recent commits; and record its own material actions in the repository. This plan is shared project context, not an approval token. The user-selected AI tool does not change the approval gate.


### Stage 21.2 implementation checkpoint — v1.6.124
- Added project-persisted script-row records with stable IDs, scene association/order, text, optional speaker assignment, language, pronunciation override map, delivery notes, pause duration and draft/ready state.
- Expanded speaker profiles with optional language/accent metadata while retaining voice-profile and exact reference-asset hooks for later stages.
- Added a dedicated AudioDeck top-level workspace with project creation/opening, scene/chapter management, editable script rows, speaker profile management and speaker assignment. Saves use the existing local project API and backup mechanism.
- Added explanatory tab/section/control hints and explicit UI copy that voice generation, cloning and timeline editing are not available yet. No engine is started or downloaded.
- Older schema-v1 project documents are normalised with an empty scriptRows array when read; schema version is unchanged and no existing project is rewritten merely by opening it.
- **Validation:** GitHub write/read-back only. Build/lint/API/runtime checks remain deferred to the user's agreed final test window; this stage is not runtime-validated.


### Stage 21.2 completion candidate — v1.6.125
- Added script-row reorder controls that maintain continuous per-scene ordering, plus draft/ready review status and an editable word-to-spoken-form pronunciation map.
- Added scene rename, reorder and deletion. Deleting a scene explicitly confirms and removes its associated script rows from the in-memory project; persistence occurs only when the user saves.
- Improved speaker removal confirmation and visible assignment counts; removing a speaker clears matching script assignments in the current unsaved project.
- Added server-side structural validation for unique IDs, valid scene/speaker references, bounded field sizes, valid pauses/status/override maps and continuous scene/row ordering. Invalid projects are rejected without saving.
- Expanded inline explanations for project saving, scene ordering, pronunciation overrides, readiness status and speaker assignments.
- **Validation:** source review and GitHub write/read-back only. No build, lint, automated API tests or Windows runtime checks; do not mark Stage 21.2 runtime-validated. User's final test-window preference remains in force.


### User authorisation to continue all Phase 21 stages — 2026-12-17
The user has explicitly instructed the assistant to continue until Unified AudioDeck is fully implemented and ready for Phase 22, adding sensible recommendations and implementation details without seeking confirmation for each item. This supersedes the earlier per-stage confirmation wording for the already-approved Phase 21 scope. It does not supersede mandatory project constraints: licensing implementation remains deferred; exact unverified assets must be labelled Unverified; no commercial permission may be inferred; Video Studio remains last/on standby; Jinky conversational voice remains protected; and comprehensive tests remain deferred until implementation is complete.

### Stage 21.3 checkpoint — v1.6.126
- Added typed engine descriptors and explicit licence-status metadata.
- Added local-only `/api/unified-audio-deck/engines` discovery for the existing Kokoro ONNX sidecar health endpoint. The adapter is read-only and never starts/stops the Jinky sidecar.
- Inventory reports actual ready/offline/missing-dependency/missing-model/error state, actual voice IDs and inferred language set. Exact Kokoro model/voice assets are marked Unverified with a clear commercial/redistribution warning.
- Added `/api/unified-audio-deck/resources` with real host RAM values and null GPU values until actual GPU telemetry is integrated. Conservative is the default.
- Configured sidecar URLs are restricted to loopback HTTP.
- Added an AudioDeck Engines & Resources tab with refreshable inventory, clear licence warning and host RAM display.
- Fixed a malformed apostrophe in the existing feature-catalogue how-to string found during source review.
- **Validation:** GitHub source writes/read-back only. No build, lint, API or Windows runtime tests. No dependencies or downloads.

## Stage 21.3–21.7 implementation close-out candidate — v1.6.127

### Stage 21.3 — Engine adapters and resource management
- Added a typed AudioDeck speech-adapter contract and a local Kokoro ONNX CPU adapter. Engine inventory and synthesis use the same adapter rather than coupling generation directly to HTTP routes.
- Loopback-only endpoint enforcement is retained. The adapter inspects the existing sidecar and does not start, stop, reconfigure or modify Jinky's conversational voice path.
- Added a shared serial task scheduler used by AudioDeck speech generation and FFmpeg export jobs. It exposes actual active task, start time and queued count; no estimated progress is substituted.
- Conservative, Balanced and Performance resource modes are persisted locally. The current Kokoro CPU adapter remains serial in all three modes; future adapters can apply additional profile-specific policies.
- GPU telemetry remains unavailable/null until a real probe is connected. No GPU engine is started.

### Stage 21.4 — Generation queue, takes and recovery
- A Ready script row can queue a unique take. Each take snapshots the exact spoken text, pronunciation overrides, voice ID, language, pause and speaker name at queue time.
- Speech text is chunked, synthesized sequentially and checkpointed as local PCM WAV files. Completed valid chunks are reused after an interruption; corrupt checkpoints are regenerated.
- Queued/running jobs are recovered after application restart. Failed jobs can be resumed; retry assigns a new take ID so an existing successful output is never overwritten.
- WAV chunks are validated for PCM compatibility before they are combined. The finished WAV is written atomically, receives measured duration/sample-rate/channel metadata and is registered with SHA-256 provenance in the shared Creative Asset Registry.
- Job events, chunk counts, errors, take playback and Unverified licence warnings are visible in the Live Action Feed and Take list.

### Stage 21.5 — Non-destructive multitrack timeline
- Added ordered tracks for narration, dialogue, music, ambience, effects and other audio; tracks support name/role, gain, mute, solo and lock.
- Added exact-version asset insertion from the shared registry and direct local audio import. Source files are never moved or rewritten.
- Clips support position, source-in/out trims, move by time steps, split, duplicate, remove, clip gain, fade-in and fade-out. Overlap, gaps and fades support crossfade-style transitions.
- Added undo/redo, decoded waveform display with seek, and synchronized Web Audio mix preview that respects clip timing, trims, gain, fades, track mute and solo.
- Server-side validation checks track/clip IDs, roles, ranges, media family, exact asset versions and available duration metadata.

### Stage 21.6 — Export, portable bundles and recovery
- Added real FFmpeg encoder discovery. WAV is offered when FFmpeg is available; MP3 and FLAC are enabled only when their encoders are detected.
- Added master mix, individual track WAV and individual clip WAV export. The FFmpeg filter graph respects timeline source trims, positions, gain, mute/solo and available fade metadata.
- Export jobs are queued through the shared serial scheduler, persist status/events/progress and recover after application restart. Completed exports are registered as derived shared assets.
- Exported assets inherit the most restrictive known source licence status; missing/unreviewed source rights remain Unverified and non-commercial-only sources propagate that restriction.
- Added portable stored-ZIP project bundles containing project JSON, an asset manifest, exact referenced media bytes and technical/licensing metadata. AudioDeck can import its own bundle, verify CRCs and paths, register local copies and remap asset references to new IDs.
- Added validated .bak inspection and restore. The current project is preserved as the new backup before a restore is written.

### Stage 21.7 — Connected workflow and documentation
- Music Studio track library now has a direct Use in AudioDeck handoff. AudioDeck opens with the matching registered asset selected for insertion.
- AudioDeck can also import local audio directly and use all compatible shared registry audio/music assets.
- Updated the feature catalogue, README, UI explanations, roadmap, delivery/issue history, dependency status and AI handover.
- No full Asset Library UI was implemented; that remains Phase 24 and undecided.

### Explicit capability boundaries
- Implemented engine: existing Kokoro ONNX CPU sidecar only. Bark, XTTS and other engines were not installed or downloaded.
- Speaker reference samples can be attached from registered local audio only after a rights/consent confirmation. This stores a local reference; it does not clone a voice or upload audio.
- Voice cloning, automatic sidecar lifecycle management, subtitle/caption production and video production are not claimed as implemented.
- The portable ZIP format is uncompressed and limited to 512 MB; it is designed for bundles created by AudioDeck itself.
- Timeline browser preview is limited to 40 MB of unique source audio per preview session. Large files remain available for FFmpeg export.
- Exact Kokoro model and voice-pack licence rights remain Unverified. Licensing implementation/audit is still deferred.

### Stage status and validation
Source implementation status: Stages 21.1 through 21.7 are implemented in source and committed to main, subject to final source audit and the agreed final test window. This is not a runtime-validated delivery.
Validation performed: GitHub source write/read-back and static source review only. No TypeScript build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime test, model synthesis or hardware stress test was run. Do not mark AudioDeck fully validated until the final test window passes.
Dependencies/models/downloads: None added or downloaded. No changes to Gina_AI or Jinky sidecar source.


### Final source audit follow-up — v1.6.128
- Generate take now persists the current editor state before queueing. This ensures the backend's immutable take snapshot matches the text, Ready state, speaker, language, pause and pronunciation settings currently visible in the editor.
- Pronunciation replacement is case-insensitive and whole-word and is applied before chunking/synthesis; the UI hint has been aligned to this behaviour.
- The phase remains pending final validation. Do not advance to Phase 22 until the complete final acceptance matrix in this plan is passed and recorded.


### Current Kokoro direction limitation — v1.6.129
Speaker accent/voice notes and script delivery notes are persisted for production reference, but the current Kokoro CPU adapter does not support free-text acting direction, emotion or accent conditioning. Only its installed voice ID, supported language, speed and pre-synthesis pronunciation substitutions affect generated speech. The UI now explains this distinction so saved metadata is not misrepresented as active engine control.


### Voice inventory validation — v1.6.130
Before creating a generation job, the local API checks the selected/default voice ID against the live Kokoro inventory when available. An unavailable ID is rejected before a take is queued, with guidance to refresh Engines & Resources and choose a detected voice. No voice/model files are downloaded or changed.


### Automated build gate — v1.6.131
A GitHub Actions workflow now runs `npm ci`, `npm run lint` and `npm run build` on pushes/pull requests to `main`, with `workflow_dispatch` for a manual run. It uses Node 22 and read-only repository permissions. The workflow is enabled but no run has been observed yet; do not report a pass until a completed run is read. It does not cover Windows runtime, Kokoro synthesis, FFmpeg output, ZIP round-trip or hardware/resource tests.


### Automated API coverage and CI result — v1.6.132
- Added `tests/unified-audio-deck-api.test.ts` using Node's test runner and a mock loopback Kokoro sidecar. Coverage includes project create/save/reopen, rejection of invalid scene references, pre-queue rejection of unavailable voice IDs, local adapter WAV synthesis, Creative Asset registration/content resolution, and portable bundle export/import with generated asset remapping.
- `package.json` now exposes `npm run test:audiodeck`; GitHub Actions runs it between TypeScript validation and production build.
- Fixed the existing `playwright-core` package-lock mismatch (the dependency was already declared and recorded as installed in the dependency inventory), and a TypeScript literal-widening error in generation job creation.
- **Final CI evidence:** Run `50006448839` completed successfully on Linux: clean `npm ci`; TypeScript validation passed; 5/5 AudioDeck API tests passed; Vite production build passed; npm audit reported 0 vulnerabilities.
- **Still required before Phase 22:** Windows application startup, actual Kokoro sidecar/model synthesis, FFmpeg WAV/MP3/FLAC encoder discovery and exports, real ZIP round-trip with large assets, project backup recovery/restart, RTX 3070 Ti/RAM behaviour, long-generation recovery and Music Studio/Jinky regression tests.

```


## BUILD_ROADMAP.md

```text
# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

**Decision:** Agreed architecture direction; documentation/design only. Runtime implementation is not started by this entry.

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](docs/CONNECTED_CREATIVE_ECOSYSTEM.md).

### Architectural requirements
- Establish a shared asset registry/library with stable IDs, exact versions, content hashes, provenance, technical metadata and availability state.
- Preserve originals and native studio projects. Cross-studio use references an exact version; copying, conversion and replacement are explicit operations that create traceable derived versions.
- Each studio declares supported media families, formats, constraints and import/reference/edit/export capabilities.
- Standardise Send to / Open with / Insert existing asset / Import copy / Create converted copy / Replace with version actions.
- Introduce a Creative Project that groups specialist studio projects and exact asset references without replacing native project formats.
- Track asset dependencies and warn before destructive operations; never silently update downstream projects or regenerate them.
- Provide explicit conversion with source preservation, provenance, settings, truthful logs and failure recovery.

### Delivery order and phase alignment
1. Architecture contract and schemas are designed before Phase 21 implementation.
2. Phase 21.1 should provide the minimum reusable asset-reference/registry foundation needed by AudioDeck and Music Studio; avoid a bespoke incompatible AudioDeck library.
3. Phase 21.7 should prove a real Music Studio ↔ AudioDeck hand-off, save/reopen and exact-version retention.
4. Phase 24 remains the proposed full Asset Library/global integration phase and remains **Undecided** until separately approved. Its full UI and Creative Project orchestration are not authorised by this documentation.
5. Image Studio, GIF Story, Designer and other studios integrate through the same contract in their approved work.
6. Phase 19 Video Studio remains the final implementation stage on standby; no video implementation, model/dependency downloads or activation are authorised.

### Current status and constraints
- This entry is a design baseline and handover record, not evidence of implementation or runtime support.
- Phase 21 remains in design/review and is not implementation-approved by this entry.
- Phase 24 remains undecided.
- Phase 19 remains deferred and last.
- Preserve RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource controls, serial heavy GPU scheduling, resumable workloads and truthful Live Action Feed.
- Keep Gina_AI read-only and untouched. No transfers, dependencies, models or downloads are part of this documentation-only change.
- Licensing work remains deferred to the dedicated later stage.

See `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` for the complete specification, work packages, acceptance checklist and restart instructions.


## v1.6.119 — Mandatory suggestion and session handover continuity

**Decision:** The user requires every material project suggestion/recommendation and resulting decision/action to be documented as work progresses, so the exact last state can be recovered in a later conversation.

- This is a mandatory workflow rule, not merely an optional end-of-phase summary.
- Record material suggestions with rationale and status; distinguish user approval/rejection/deferral from recommendations.
- Each work batch records inspected/changed files, branch/commit, completed/deferred work, dependencies/downloads/transfers, validation evidence, blockers and exact next action.
- docs/WORK_SESSION_HANDOVER.md is the session recovery record and resume checklist. AGENTS.md makes the rule mandatory.
- This does not approve Phase 21 implementation, Phase 24 implementation, Video Studio or licensing work. Existing phase gates remain unchanged.


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.

```


## docs/WORK_SESSION_HANDOVER.md

```text
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
**Date:** 2026-12-17 UTC  
**Status:** Mandatory workflow rule; effective immediately.

## Purpose
Ensure every material suggestion, decision and action is preserved in the repository so work can resume exactly after a new conversation, interruption or context loss. Project-critical knowledge must never exist only in chat.

## 1. What must be recorded
Record recommendations, proposed features, architecture, scope, phase order, implementation plans, approvals, rejections, modifications, deferrals, constraints, blockers, validation outcomes and next actions. Casual conversation and minor wording choices do not need entries; if forgetting an item could change what is built, why, when, how it is tested or what happens next, record it.

## 1A. Applies to every AI the user chooses
This continuity requirement is tool- and vendor-independent. It applies to ChatGPT, Codex, any other coding agent, local or cloud AI models, IDE agents, and AI services used for research, architecture, design, coding, documentation, testing or review.

Every participating AI must:
- Read `AGENTS.md`, this handover, the current roadmap and relevant feature specifications before project work.
- Treat the repository as the shared source of truth and verify the current branch/head and recent history before writing.
- Record material recommendations, decisions, approvals, rejections, deferrals, actions, outcomes and next steps in the repository during the same work session.
- Preserve exact status distinctions (proposed/recommended/approved/deferred/rejected/implemented/validated) and never infer approval from a suggestion.
- Coordinate with other agents through Git history and this handover; check for concurrent work and never overwrite another agent's changes silently.
- State capability/access limitations and provide the exact documentation handoff if unable to update the repository. No agent may claim compliance, edits, tests or commits without evidence.
- Update the handover before stopping, even when the work was only analysis or a recommendation that materially changes the next action.

The user's choice of AI tool does not waive or weaken these rules.

## 2. Required lifecycle
1. Inspect the current rules, roadmap, relevant specification, changelog and issue history before proposing repository changes.
2. Recommend a direction and rationale; label it recommended/proposed until approved where approval is required.
3. Record the suggestion in the appropriate specification, roadmap or decision record.
4. Record the user's approval, rejection, modification or deferral without changing its meaning.
5. Plan work packages, dependencies, affected features/files, acceptance criteria, risks and constraints.
6. Update relevant records in the same work batch as implementation/documentation changes and preserve exact snapshots under existing archive rules.
7. Record precisely what was verified. Distinguish source inspection, successful GitHub writes, static checks, builds, automated tests and user-confirmed Windows runtime behaviour.
8. Before stopping, update the handover with current status, last completed action, open work, blockers and one recommended next action.

## 3. Minimum handover fields
- Repository: Whippet-UK/PanelForge; target branch main unless an approved branch says otherwise.
- Last verified branch head/commit and any commit created by the session.
- Current project/phase and exact status.
- Decisions and their status: proposed, recommended, approved, deferred, rejected, implemented or validated.
- Exact paths inspected, created, modified and committed.
- Completed work and deliberately unstarted/deferred work.
- Dependencies, models, downloads, transfers and hardware impact; explicitly state none when none.
- Validation performed, results and outstanding checks.
- Known issues, blockers, unresolved questions and risks.
- Exact next action, including the first document/code area to inspect or change.

## 4. Source-of-truth hierarchy
1. Current repository contents and verified Git history establish what is actually present/committed.
2. AGENTS.md establishes mandatory working rules.
3. BUILD_ROADMAP.md establishes phase sequencing and status.
4. Feature/architecture specifications establish requirements and acceptance criteria.
5. PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md, issue history and versioned archives establish what changed and what was verified.
6. Chat is supporting context, not authority over a contradictory repository record.

If records conflict, reconcile them before implementation. Never silently rewrite historical outcomes.

## 5. Documentation update matrix
| Event | Required records |
|---|---|
| Material suggestion/architecture decision | Relevant specification/decision record; roadmap if phase, scope or order changes; handover |
| User approval/rejection/deferral | Decision record and roadmap/status where applicable |
| Feature implementation/fix | Feature docs, Help/descriptions/catalogue, changelog, phase log, issue history where applicable, exact-snapshot archive |
| Dependency/model/download change | DEPENDENCIES_AND_DOWNLOADS.md plus changelog and delivery records |
| Cross-project transfer | CROSS_PROJECT_TRANSFER_LEDGER.md plus relevant change records |
| Validation/failed attempt | Issue/phase record and handover with evidence and remaining checks |
| Session stop/context handoff | Handover updated with last completed action and exact next action |

This supplements all more specific rules in AGENTS.md.

## 6. Current handover — 2026-12-17
### Constraints
- Target repository is Whippet-UK/PanelForge on main. Gina-AI-Assistant is read-only reference material and must not be edited.
- User prefers direct repository work and should not be asked to run PowerShell except to fix errors.
- Hardware baseline: RTX 3070 Ti 8 GB and Ryzen 5 5600X. Do not assume extra capacity or run concurrent heavy GPU engines without measured resource planning.

### Architecture and phase status
- Connected Creative Ecosystem architecture baseline is in docs/CONNECTED_CREATIVE_ECOSYSTEM.md (v1.6.118).
- Cross-studio reuse is a platform-wide requirement: versioned shared asset references, preserved originals, provenance, explicit conversion, studio capability contracts, dependency warnings and Creative Project orchestration.
- Phase 21 UnifiedAudioDeck remains design/review; implementation approval is still required before code, dependency or model work.
- Phase 24 full Asset Library/global shell remains undecided. The shared asset contract is a design dependency for Phase 21; do not silently implement all of Phase 24 early.
- Phase 19 Video Studio remains the final implementation stage and on standby pending all other work and a dedicated hardware discussion.
- Licensing work is deferred to its dedicated later stage.
- Preserve the existing Jinky conversational voice path; AudioDeck is a separate production workspace.

### Last completed action
- v1.6.118 documented the Connected Creative Ecosystem architecture; it did not implement the shared asset system or AudioDeck.
- v1.6.119 adds this mandatory suggestion-to-handover continuity rule and recovery document.

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `PROJECT_CHANGELOG.md`, this handover, `BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.

```


## PHASE_DELIVERY_LOG.md

```text
# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).

## v1.6.117 — Extended Runtime Model & Asset Licence Warnings

### Intent
Extend the shared pre-use licence warning system to the remaining active model and asset selectors: Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio.

### Files in this batch
- `src/components/common/ModelLicenseNotice.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No build/lint/runtime tests run. All newly surfaced artefacts remain Unverified pending exact-source audit. Exact snapshots are in the versioned archive; the master archive append remains outstanding under `DOC-ARCH-001`.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

### Intent
Record the agreed platform-wide requirement that compatible outputs from every PanelForge studio can be reused in other studios, and preserve a detailed implementation/handover plan in the repository.

### Files in this batch
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (created — complete architecture and restart handover)
- `AGENTS.md` (modified — mandatory shared-asset implementation rules)
- `BUILD_ROADMAP.md` (modified — phase alignment and decision/status record)
- `PROJECT_FEATURE_CATALOG.md` (modified — planned ecosystem capability entry)
- `README.md` (modified — architecture reference and current status)
- `PHASE_DELIVERY_LOG.md` (modified — this record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md` (created — exact snapshots of created/modified non-self-referential project files)

### Status
Documentation baseline committed to GitHub main. No runtime implementation was started. Phase 21 remains design/review and is not implementation-approved by this entry; Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby. Licensing remains deferred.

Dependencies/downloads/transfers: none. Gina_AI remains untouched.

Validation: Documentation cross-references and repository writes checked through GitHub responses. No build, lint, automated tests or Windows runtime tests were run or claimed. The 8 MB master archive append remains subject to the existing DOC-ARCH-001 transport limitation; exact v1.6.118 snapshots are preserved in the versioned archive file.


## v1.6.119 — Mandatory suggestion and session handover continuity

### Intent
Make repository documentation continuous throughout development, not just at feature completion. Every material recommendation, decision and action must be recoverable after a conversation interruption.

### Files in this batch
- docs/WORK_SESSION_HANDOVER.md (created — workflow, current status and resume checklist)
- AGENTS.md (modified — mandatory continuity rule)
- BUILD_ROADMAP.md (modified — decision/status/next-action record)
- PHASE_DELIVERY_LOG.md (modified — this delivery record)
- PROJECT_CHANGELOG.md (modified — versioned summary)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md (created — exact snapshots of non-self-referential files)

### Status
Documentation-only workflow update committed to GitHub main. No feature implementation, dependencies, models, downloads or cross-project transfers. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: v1.6.118 Connected Creative Ecosystem architecture baseline, followed by this v1.6.119 continuity-rule update.
Next action: prepare the exact Phase 21 repository implementation plan from current source and architecture records; present it for approval before implementation.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.120 — Universal AI project-work continuity rule

### Intent
Make the same PanelForge documentation, approval, source-of-truth and handover requirements mandatory for every AI the user chooses, not only ChatGPT or one coding environment.

### Files in this batch
- `AGENTS.md` (modified — universal AI participation and coordination rules)
- `docs/WORK_SESSION_HANDOVER.md` (modified — universal AI continuity and recovery requirements)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md` (created — exact snapshots of modified non-self-referential files)

### Status
Documentation-only update committed to GitHub main. Applies to ChatGPT, Codex, local/cloud models, IDE/coding agents and other AI services used on the project. No application code, AI integrations, dependencies, models, downloads or cross-project transfers were made. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: universal AI continuity policy recorded in AGENTS.md and docs/WORK_SESSION_HANDOVER.md.
Next action remains: prepare the exact Phase 21 UnifiedAudioDeck repository implementation plan; present it for approval before implementation or model/dependency downloads.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.121 — Phase 21 UnifiedAudioDeck implementation plan

### Intent
Prepare a repository-specific implementation plan from the current source and Connected Creative Ecosystem architecture before any application implementation or engine/dependency/model acquisition.

### Files in this batch
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (created — proposed file-by-file plan, data contracts, stages, gates and tests)
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (modified — link to the Phase 21 plan and approval status)
- `BUILD_ROADMAP.md` (modified — Phase 21 plan/status and approval gate)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-004)
- `docs/WORK_SESSION_HANDOVER.md` (modified — exact stopping point and next action)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md` (created — exact snapshots of all modified/created non-self-referential files)

### Status
Documentation and planning only. Plan is **proposed / awaiting explicit user approval**. The request to prepare the plan does not authorise implementation. No application code, dependencies, Python packages, models, binaries, downloads or cross-project transfers changed. Gina_AI remains untouched. Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby; licensing remains deferred.

### Validation
Repository source and documentation were inspected at `9e231e712a2174070145e490def0b249b59ca134`. GitHub writes and resulting main head will be verified. No build, lint, automated tests, model diagnostics or Windows runtime tests were run or claimed.


## v1.6.122 — Phase 21.1 shared asset and AudioDeck project foundations

### User approval
The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This delivery implements only the first Stage 21.1 backend foundation. It does not authorise later stages or engine/model acquisition.

### Files in this batch
- Created: `src/types/creativeAssets.ts` (shared asset contracts)
- Created: `src/types/unifiedAudioDeck.ts` (AudioDeck project, job/take/event and resource-gate contracts)
- Created: `creative-asset-services.ts` (local registry, safe registration, metadata/content/verification APIs)
- Created: `unified-audio-deck-services.ts` (local project create/list/read/update and atomic backup storage)
- Modified: `server.ts` (register local-only services)
- Modified: `music-studio-services.ts` (publish generated/imported Music Studio outputs)
- Modified: `.env.example` (document optional storage roots)
- Modified: `.gitignore` (exclude local registry/project data)
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (approval and implementation checkpoint)
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (implementation checkpoint)
- Modified: `BUILD_ROADMAP.md` (approval and active stage status)
- Modified: `PROJECT_FEATURE_CATALOG.md` (accurate backend availability note)
- Modified: `README.md` (accurate implementation status)
- Modified: `PROJECT_ISSUES_AND_FIXES.md` (PLAN-004 approval and status)
- Modified: `docs/WORK_SESSION_HANDOVER.md` (resume point)
- Modified: `PHASE_DELIVERY_LOG.md` (this entry)
- Modified: `PROJECT_CHANGELOG.md` (v1.6.122)
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` (exact snapshots)

### Implementation boundary
No AudioDeck UI, script editor, speaker UI, voice engine adapter, generation queue, timeline, export workflow, conversion pipeline or full Asset Library UI was implemented. No npm/Python dependency, model, binary or download changed. Jinky conversational voice and Gina_AI were not modified.

### Validation
GitHub source writes and read-back are verified. No build, lint, automated API tests, Windows runtime tests, model diagnostics or real Music Studio integration tests were run. Per the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress until remaining foundation work and final validation are complete.


## v1.6.123 — Project-wide UI explanations and discoverability standard
**Status:** Documentation requirement approved and recorded; no UI implementation or full audit claimed.

### Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

### Delivery boundary
Documentation-only. No UI components, feature behaviour, dependencies, models, binaries or downloads changed. Existing UI descriptions have not yet been comprehensively audited or implemented.

### Validation
GitHub source writes and read-back verified. No build, lint, automated tests or Windows runtime tests run. This does not count as UI behaviour validation.


## v1.6.124 — Phase 21.2 Script and Speaker Management
**Status:** Initial source implementation committed; runtime validation pending and Stage 21.2 remains in progress.

### Created
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `unified-audio-deck-services.ts`
- `src/App.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

### Delivered behaviour
- Top-level AudioDeck navigation and workspace.
- Local project create/open, scene/chapter creation and selection, script row editing, speaker profile creation/editing, row speaker assignment, explicit speaker-removal dependency confirmation, and manual project save through the existing atomic backup API.
- In-app explanations for the workspace, production type, project selector, scenes/chapters, script rows and speaker library.
- Backward-compatible read normalisation for schema-v1 projects created before scriptRows existed.

### Explicitly not delivered
No voice engine, model, cloning, generation queue, timeline, audio processing or export. No dependencies/downloads/transfers. Jinky conversational voice and Music Studio remain separate.

### Validation
GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests; deferred to the agreed final test window.


## v1.6.125 — Phase 21.2 script editing and integrity safeguards
**Status:** Source implementation complete for the current Stage 21.2 scope; final validation pending.

### Modified
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `unified-audio-deck-services.ts`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

### Added / improved
- Reorder scenes and script rows with stable, continuous order values.
- Rename and delete scenes; deletion confirms and removes associated script rows in the unsaved editor state.
- Edit pronunciation mappings and mark script rows Draft/Ready.
- Confirm speaker deletion when assigned and clear the assignments in the unsaved editor state.
- Validate IDs, references, bounds, statuses, pauses, override maps and continuous ordering on the server before save.
- Expanded contextual UI explanations and feature catalogue text.

### Not included
No generation engine, model, download, dependency, audio timeline, export, licensing work, Video Studio or Gina_AI change.

### Validation
Source reviewed and GitHub writes/read-back verified only. Build, lint, automated API and Windows runtime tests remain pending final implementation-wide test window.


## v1.6.126 — Phase 21.3 engine inventory/resource preflight
**Status:** Initial source implementation committed; runtime validation pending.

### Created
- `audiodeck-engine-services.ts`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `server.ts`
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`

### Delivered
- Read-only Kokoro sidecar inventory via loopback `/health`; no sidecar lifecycle control.
- Actual readiness/voice inventory/language mapping and explicit Unverified licence warning.
- Host RAM preflight and truthful null GPU telemetry.
- Loopback-only endpoint enforcement.
- AudioDeck Engines & Resources tab with clear status and licence explanation.
- Corrected malformed quote in the AudioDeck feature-catalogue help text.

### Not delivered
No generation queue/worker, engine startup, models, packages, downloads, audio timeline, export or licensing implementation.

### Validation
GitHub write/read-back only. Build, lint, automated API and Windows runtime validation pending final test window.

## v1.6.127 — Phase 21.3–21.7 AudioDeck full source implementation
Status: Source implementation committed to main; final validation pending. No runtime success is claimed.

### Created
- audiodeck-engine-adapters.ts
- audiodeck-resource-manager.ts
- audiodeck-export-services.ts
- src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- src/components/unifiedAudioDeck/AudioWaveform.tsx
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

### Modified
- unified-audio-deck-services.ts
- audiodeck-engine-services.ts
- creative-asset-services.ts
- server.ts
- src/types/unifiedAudioDeck.ts
- src/types/creativeAssets.ts
- src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- src/components/musicStudio/MusicStudioWorkspace.tsx
- src/App.tsx
- src/data/featureCatalog.ts
- .env.example
- docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- BUILD_ROADMAP.md
- PROJECT_FEATURE_CATALOG.md
- README.md
- PROJECT_ISSUES_AND_FIXES.md
- PHASE_DELIVERY_LOG.md
- docs/WORK_SESSION_HANDOVER.md
- PROJECT_CHANGELOG.md

### Delivered
- Typed local Kokoro speech adapter and adapter registry; loopback-only, no lifecycle control over Jinky.
- Shared serial CPU scheduler for speech generation and FFmpeg export; persistent Conservative/Balanced/Performance resource mode setting.
- Snapshot-based generation jobs, chunk checkpoints, invalid-checkpoint regeneration, restart recovery, failed-job retry with new take IDs, WAV validation/assembly and shared asset output with measured audio metadata.
- Exact-version non-destructive multitrack timeline, direct audio import, source trims, clip move/split/duplicate/remove, gain/fades, mute/solo/lock, undo/redo, decoded waveform/seek and synchronized mix preview.
- FFmpeg capability discovery and master/track/clip exports; MP3/FLAC only when encoders are detected.
- Portable uncompressed ZIP bundle with project JSON, asset manifest, exact media versions, licensing metadata, CRC/path validation and asset-ID remapping on import. Bundle limit 512 MB.
- Project .bak inspection and validated restore.
- Music Studio to AudioDeck direct handoff.
- Unverified licence warnings on takes/exports and derived licensing status propagation.
- Contextual UI descriptions, feature catalogue and documentation updates.

### Not included / deferred
- No new npm/Python dependency, model, binary or download.
- No Bark/XTTS adapter, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library.
- Licensing implementation/audit remains deferred; exact Kokoro rights are Unverified.
- Jinky sidecar source, Gina_AI and local models are untouched.

### Validation
GitHub write/read-back and static source review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, audio synthesis or hardware stress tests. Comprehensive testing remains deferred until implementation is complete.


## v1.6.128 — AudioDeck generation stale-state safeguard
**Status:** Source fix committed; runtime validation pending.
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: save the current project before generating a take; corrected pronunciation override tooltip.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` with exact snapshots.
- No dependency, model, download or transfer changes. No tests run; local checkout was unavailable due network DNS restrictions in this execution environment.


## v1.6.129 — Honest voice-direction capability descriptions
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` to explain that accent and delivery notes are descriptive metadata, not current Kokoro synthesis controls.
- Modified `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`.
- No engine/model/dependency/download or transfer changes. No tests run; validation remains pending.

- Modified `PROJECT_FEATURE_CATALOG.md` to document that accent/delivery notes are metadata only with current Kokoro.


## v1.6.130 — AudioDeck voice inventory guard
- Modified `unified-audio-deck-services.ts`: validate selected/default voice ID against the live Kokoro inventory when available, before creating a generation job.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`.
- No dependencies, models, downloads or transfers. No Jinky/Gina_AI source change. Runtime tests pending.


## v1.6.131 — Add automated TypeScript/build gate
- Created `.github/workflows/panelforge-validation.yml` for Node 22, `npm ci`, `npm run lint`, `npm run build`; triggers on push/PR to main and supports manual dispatch.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`.
- Workflow is active; no run result available yet. Windows integration tests remain outstanding.


## v1.6.132 — AudioDeck API tests and passing Linux CI
**Status:** Automated source/API/build checks passed on GitHub Actions; Windows/runtime acceptance remains pending.

### Added
- `tests/unified-audio-deck-api.test.ts` — project CRUD and validation, mock local Kokoro adapter generation, generated WAV registry/content, portable bundle export/import and exact asset remapping.

### Modified
- `package.json` — `test:audiodeck` script.
- `package-lock.json` — synchronized existing Playwright Core package declaration/registry integrity.
- `unified-audio-deck-services.ts` — preserve the `unverified` licence status literal type.
- `.github/workflows/panelforge-validation.yml` — run AudioDeck API tests.
- `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`.

### Verified
GitHub Actions run `50006448839`: npm ci success; TypeScript success; AudioDeck tests 5/5 passed; production build success; npm audit 0 vulnerabilities.

### Not yet verified
Windows runtime, actual Kokoro engine/model, FFmpeg, real-media ZIP round-trip, backup/restart recovery, hardware/resource behaviour and Music Studio/Jinky regression.

```


## PROJECT_CHANGELOG.md

```text
# PanelForge Telemetry — Project Update & Code Changelog

> **MANDATORY AI RULE — READ EVERY SESSION:**
> Any AI assistant modifying files in this project **MUST** read this file (`PROJECT_CHANGELOG.md`) first and **automatically append a new versioned entry (`vX.Y.Z`)** upon completing code changes—without waiting for the user to ask. Every entry must record:
> 1. Version number & date
> 2. Summary of **what changed** and **why**
> 3. **Exact full file contents** for every file created or modified are stored in `PROJECT_CODE_CHANGE_ARCHIVE.md`.

---

## Version History Summary

- **v1.0.0** — Core PanelForge Telemetry engine (CPU, GPU, Motherboard/RAM, Cooling, PSU Rails, Storage SMART, Network), SensorPanel drag/resize Designer, Crimson Carbon 1440p template, 100-State Gauge Studio (image sequence uploader + sprite sheet slicer), Font Studio, and Local Hardware Bridge (WebSocket / HTTP JSON).
- **v1.1.0** — Added `Start-PanelForge.bat`, expanded Free Font catalog & previewer, customizable panel box/glow/border/icon colors, and built-in gauge pack categories.
- **v1.2.0** — Added **Crimson Carbon Blank (Modular 1440p)** template (`template-crimson-carbon-blank-1440p`) where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and icon is independently movable and recolorable.
- **v1.3.0** — Added **100-Variation Gauge Matrix Studio (`5 × 5 × 2 × 2`)**, Traffic-Light zones (`0–60 / 61–85 / 86–100`), Eco/Sport/Cyan cluster themes, target pins, skeuomorphic bezels, and upgraded `radial_gauge` sweeps (`180° / 270° / 360°`).
- **v1.4.0** — Added `server.ts` Express + Vite full-stack server with Gemini (`gemini-4-hydrogen`) AI Bezel Spec route, Parametric Vector Bezel Customiser (SVG, CSS variables, React/Vue/HTML, Python `.py`, 2D `.dxf`, 101-state baking), and Procedural Surface Texture canvas renderer.
- **v1.5.0** — Added local diffusion bridge prototype.

---

## v1.6.0 — 2026-12-09 — PanelForge Render Studio (SDXL & Forge), Option 2 Windows Installer, README & AI Auto-Changelog

### What Changed & Why
1. **Removed all third-party UI wrapper references**: Replaced the legacy external UI prototype component with **PanelForge Render Studio** and **SD WebUI Forge** branding across all UI, API routes, and comments.
2. **Upgraded `server.ts` for full SD WebUI Forge Option 2 capabilities**:
   - Added `/api/local-sd/ping` returning models, samplers, LoRAs, and active checkpoint.
   - Added `/api/local-sd/set-model` to switch SDXL / SD 1.5 checkpoints live.
   - Upgraded `/api/local-sd/generate` to support `/sdapi/v1/txt2img` and `/sdapi/v1/img2img` with **Advanced Inpainting & Outpainting** (`init_images`, `mask`, `mask_blur`, `inpainting_fill`, `inpaint_full_res`), **ControlNet / IP-Adapter Seamless Image Prompts**, **Refiner Checkpoint + Switch At**, **Hires.fix**, **Batch Size**, and **InsightFace / ReActor Face Swap** payloads.
3. **Built `src/components/vector/PanelForgeRenderStudio.tsx`**:
   - Implemented **Advanced Inpainting & Outpainting** (interactive `<canvas>` paint/erase/invert/reset mask editor + `+25%` directional canvas outpaint).
   - Implemented **Seamless Image Prompts** (4 reference slots with mode, weight, and stop-at controls).
   - Implemented **Multi-Prompt Support** (`BREAK`-separated dynamic weighted prompt rows).
   - Implemented **Diverse Model Compatibility** (live SDXL/SD1.5 checkpoint switcher, Refiner, and LoRA stack).
   - Implemented **Customizable Aspect Ratios** (SDXL 1MP presets + custom width/height inputs).
   - Implemented **Advanced Style Control** (style chips + contrast, saturation, and sharpness post-processing).
   - Implemented **A1111 Prompt Reweighting** (selection `-0.1 / +0.1`, `(term:weight)` inserter, and parsed weight badges).
   - Implemented **High-Quality Face Swapping** (InsightFace / ReActor controls with `CodeFormer` / `GFPGAN` restoration).
   - Implemented **Hardware Performance Profiles** (including **RTX 3070 Ti 8GB · SDXL Lightning** default profile).
4. **Created `Install-PanelForge.bat` & upgraded `Start-PanelForge.bat`**:
   - Added a step-by-step Windows installer tailored for `C:\PanelForge` (`RTX 3070 Ti 8GB + Ryzen 5600X`) displaying source URLs, destinations, and progress while installing Node.js/Git/Python prerequisites, `npm install`, SD WebUI Forge, `RealVisXL_V4.0_Lightning.safetensors` (~6.46 GB), `--api --medvram-sdxl --xformers` tuning, optional ReActor InsightFace extension, and an interactive launch prompt.
5. **Created `README.md`, `AGENTS.md`, and `PROJECT_CHANGELOG.md`** so all project features and future AI updates are documented automatically.

### Affected Files
- `Deleted`: Legacy external prototype image designer component
- `Modified`: `server.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `Start-PanelForge.bat`
- `Created`: `src/components/vector/PanelForgeRenderStudio.tsx`, `Install-PanelForge.bat`, `README.md`, `AGENTS.md`, `PROJECT_CHANGELOG.md`

---

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md




## v1.6.1 — 2026-12-09 — Hardened Windows Installer, 64-Bit File Verification Gate & Persistent Error Logging

### What Changed & Why
1. **Fixed abrupt batch script exit in `Install-PanelForge.bat`**:
   - Replaced CMD 32-bit integer comparison (`gtr 1000000000` which fails on >2.14 GB files like the ~6.46 GB `RealVisXL_V4.0_Lightning.safetensors`) with 64-bit PowerShell byte-length verification (`>= 6000000000` bytes).
   - Replaced fragile nested `if (...)` parentheses blocks with explicit `goto` flow and added `:RefreshPath` after `winget` installs so newly installed `node`, `git`, and `python` binaries resolve in the same session.
   - Added automatic `install-log.txt` logging, resumable `curl.exe -L -C -` download + PowerShell fallback, and a strict `[6/7]` pre-launch verification gate checking every required file (`package.json`, `node_modules\tsx`, `express`, `vite`, `@google/genai`, `forge-webui\webui.bat`, `webui-user.bat`, and `>= 6 GB` model file) before prompting to launch.
   - Added `pause` on every exit path so errors are always visible.
2. **Hardened `Start-PanelForge.bat`**:
   - Verified `node_modules\tsx\package.json` instead of only checking the `node_modules` folder, and preserved exit codes on failure.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.2 — 2026-12-09 — Fix npm ERESOLVE Peer Conflict (`esbuild` / `vite`) & Add Installer Fallback

### What Changed & Why
1. **Resolved `ERESOLVE` dependency conflict in `package.json`**:
   - `vite@8.4.2` declares `peerOptional esbuild@"^0.27.0 || ^0.28.0"`, which conflicted with `"esbuild": "^0.25.0"` during `npm install` on Windows (`npm 11.x`). Updated `devDependencies.esbuild` to `"^0.28.0"`.
2. **Added automatic `--legacy-peer-deps` fallback in `Install-PanelForge.bat` and `Start-PanelForge.bat`**:
   - If `npm install` encounters any upstream peer conflict in the future, both batch launchers now automatically retry with `npm install --legacy-peer-deps` before failing.

### Affected Files
- `Modified`: `package.json`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.3 — 2026-12-09 — Eliminate Silent CMD Block-Parsing Crashes in `Install-PanelForge.bat` & `Start-PanelForge.bat`

### What Changed & Why
1. **Diagnosed Silent Crash After `npm install`**:
   - In Windows `cmd.exe`, any unescaped closing parenthesis `)` appearing inside a multi-line `if (...)` or `else (...)` block—including parentheses inside `echo (...)` messages or inside `for /f ... ('powershell ... (Get-Item ...)')`—prematurely terminates the outer `if` block and triggers a fatal parse error (`... was unexpected at this time`). When launched via double-click, `cmd.exe` immediately closes the window before any `pause` or error handler can execute.
2. **Rewrote `Install-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated **all** multi-line `if (...)` and `else (...)` blocks from `Install-PanelForge.bat`, replacing them with single-line `if ... goto :label` jumps.
   - Removed all `)` characters inside `echo` statements (replacing parentheses in text labels with brackets `[...]`).
   - Replaced `for /f ... ('powershell ...')` byte-size parsing with direct PowerShell exit-code checks (`if %errorlevel% equ 0 goto ...`) using `$env:MODEL_FILE`, safely validating the 6.46 GB `RealVisXL_V4.0_Lightning.safetensors` file without CMD 32-bit integer overflow or parenthesis parsing bugs.
   - Kept the interactive `set /p` prompt for optional ReActor InsightFace extension and final launch confirmation, plus strict `[6/7]` file-by-file verification and `install-log.txt` logging.
3. **Rewrote `Start-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated multi-line `if (...)` / `else (...)` blocks (including the fatal `else ( echo ... (run Install-PanelForge.bat ...) )` line) in favor of clean single-line `if ... goto :label` jumps so the launcher never crashes silently on startup.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.4 — 2026-12-09 — Migrate ReActor Extension URL to Active Codeberg Mirror & Remove Delayed Expansion

### What Changed & Why
1. **Updated ReActor InsightFace Clone Source to Active Codeberg Mirror**:
   - The previous GitHub repository (`https://github.com/Gourieff/sd-webui-reactor.git`) returned HTTP 403 (`Access to this repository has been disabled by GitHub staff`). Switched `Install-PanelForge.bat` to clone from Gourieff's active official mirror (`https://codeberg.org/Gourieff/sd-webui-reactor.git`) and clean up any incomplete partial directory before cloning.
2. **Removed Unused `EnableDelayedExpansion` in Batch Scripts**:
   - With `goto :label` flow replacing `if (...)` blocks, `EnableDelayedExpansion` was no longer needed and was stripping `!` characters from `echo` text (`VERIFIED!`). Switched both `Install-PanelForge.bat` and `Start-PanelForge.bat` to plain `setlocal`, and added a divider before the final launch prompt so it stands out clearly.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.5 — 2026-12-09 — Fix Python 3.12 `pkg_resources` / `CLIP` Build Failure & Pin `setuptools<81` + `numpy<2`

### What Changed & Why
1. **Resolved `ModuleNotFoundError: No module named 'pkg_resources'` During First Launch of SD WebUI Forge**:
   - Newer `setuptools` (`>=82`) removed `pkg_resources`, causing legacy `setup.py` dependencies such as OpenAI `CLIP` (`d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip`) to fail when building inside `pip`'s isolated build environment on Python 3.12 (`pip 26.3`).
   - Additionally, Python 3.12 defaulted to `numpy 2.5.5`, which breaks binary extensions (`insightface`, `opencv`, legacy AI wheels) compiled against NumPy 1.x.
2. **Added `pip-constraints.txt` & Non-Destructive Existing `venv` Patcher**:
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now write `forge-webui\pip-constraints.txt` (`setuptools<81`, `numpy<2`), export `set PIP_CONSTRAINT=%~dp0pip-constraints.txt`, and add `--skip-python-version-check` to `webui-user.bat`.
   - Before starting SD WebUI Forge, both scripts test whether `pkg_resources` and `clip` import cleanly in an existing `forge-webui\venv`. If missing, they upgrade/pin `"setuptools<81" wheel "numpy<2"` and install `CLIP` via `--no-build-isolation`, preserving the already-downloaded 2.4 GB `torch-2.3.1+cu121` package without forcing a full reinstall.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.6 — 2026-12-09 — Fix Python 3.12 `scikit-image` Compile Failure, Browser Boot Race (White Tab), and Root Error Boundary

### What Changed & Why
1. **Fixed `scikit-image==0.21.0` Source Build Failure (`error C7518` via MSVC / Pythran) on Python 3.12**:
   - On Windows with Python 3.12 (`cp312-win_amd64`), PyPI has no prebuilt wheel for `scikit-image==0.21.0`, causing SD WebUI Forge (`requirements_versions.txt`) to fall back to compiling `scikit_image-0.21.0.tar.gz` with MSVC `/std:c++14`, where `pythran` fails with `error C7518`.
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now automatically patch `forge-webui\requirements_versions.txt` from `scikit-image==0.21.0` to `scikit-image==0.22.0` (which ships an official `cp312-win_amd64` wheel compatible with `numpy<2`) and pre-install `"scikit-image==0.22.0" --only-binary :all:` into existing `forge-webui\venv` installations without wiping the 2.4 GB `torch-2.3.1+cu121` download.
   - `Install-PanelForge.bat` also runs `git checkout -- requirements_versions.txt` before `git pull --ff-only` when updating an existing `forge-webui` clone, and delegates final launch cleanly to `Start-PanelForge.bat` so two Forge windows are never spawned concurrently.
2. **Eliminated White Browser Tab Race Condition During Cold Server Startup**:
   - `Start-PanelForge.bat` previously used a fixed `timeout /t 3` delay before opening `http://localhost:3000`. If cold-starting `tsx server.ts` and Vite took slightly longer than 3 seconds (or if `server.ts` was missing), the browser opened a blank white page.
   - Replaced the fixed 3-second sleep with a `server.ts` existence check plus a PowerShell readiness poller probing `http://127.0.0.1:3000/api/health` every 500 ms (up to 45 s) so Chrome/Edge only opens after Express + Vite are confirmed responding HTTP 200.
3. **Added Dark `AppErrorBoundary` in `src/main.tsx`**:
   - Wrapped `<App />` in an explicit React error boundary styled on `#0A0C10` with diagnostic error text plus `Reload Page` and `Reset Preferences & Reload` recovery controls so unexpected client runtime/storage exceptions never render an unstyled blank white screen.

### Affected Files
- `Modified`: `src/main.tsx`, `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.7 — 2026-12-09 — Explicit ASCII Write & Console Confirmation for `requirements_versions.txt` Patcher

### What Changed & Why
1. **Added Explicit `-Encoding Ascii` and Console Confirmation Output**:
   - Updated the PowerShell `requirements_versions.txt` patcher in both `Start-PanelForge.bat` and `Install-PanelForge.bat` to write clean ASCII (preventing any locale encoding surprises) and print confirmation when `scikit-image==0.21.0` is updated to `scikit-image==0.22.0` so users immediately see whether their `C:\PanelForge` copy has the updated script.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.8 — 2026-12-09 — Fix Corrupted `numpy` Uninstall Rollback (`~umpy`), Align `numpy==1.26.4` & `protobuf==4.25.3`, and Remove Removed `--medvram-sdxl` Flag

### What Changed & Why
1. **Resolved `ImportError: cannot import name 'multiarray' from partially initialized module 'numpy.core'`**:
   - During ReActor first-run installation, `onnxruntime-gpu==1.17.1` required `numpy>=1.26.4` and tried to replace Forge's pinned `numpy==1.26.2`, triggering a partial `pip` uninstall rollback on Windows that left corrupt `~umpy*` directories and a broken `numpy` install inside `forge-webui\venv\Lib\site-packages`.
   - `onnx==1.23.2` also pulled `protobuf==7.36.2` before `onnx==1.16.1` downgraded, conflicting with Forge's `protobuf==3.20.0` pin and `mediapipe` (`<5`).
   - Both `Start-PanelForge.bat` and `Install-PanelForge.bat` now align `pip-constraints.txt` (`setuptools<81`, `numpy>=1.26.4,<2`, `protobuf>=3.20.2,<5`) and `requirements_versions.txt` (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`) so Forge and ReActor share identical non-conflicting versions.
   - Added automatic `venv` repair in both batch scripts: detects broken `numpy`, `numpy<1.26.4`, `protobuf>=5`, or leftover `~*` temp directories in `site-packages`, cleans `~*` and broken `numpy*` folders, and reinstalls `"numpy==1.26.4"` (`--force-reinstall --no-deps --only-binary :all:`), `"setuptools<81" wheel "protobuf==4.25.3"`, `CLIP`, and `"scikit-image==0.22.0"`.
2. **Removed Deprecated `--medvram-sdxl` Launch Argument**:
   - SD WebUI Forge manages VRAM automatically and removed `--medvram-sdxl`. Removed `--medvram-sdxl` from `webui-user.bat` generation in `Start-PanelForge.bat`, `Install-PanelForge.bat`, and `README.md`, and configured `Start-PanelForge.bat` to rewrite older `webui-user.bat` / `pip-constraints.txt` files automatically.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `README.md`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.9 — 2026-12-09 — Upgrade `open-clip-torch==2.24.0` to Resolve `protobuf==4.25.3` Dependency Conflict

### What Changed & Why
1. **Resolved `ERROR: Cannot install open-clip-torch==2.20.0 and protobuf==4.25.3`**:
   - `open-clip-torch==2.20.0` metadata strictly required `protobuf<4`, whereas `mediapipe` (`forge_legacy_preprocessor`) and `onnx==1.16.1` require `protobuf>=4.25.3,<5`.
   - OpenCLIP `2.23.0+` removed the `protobuf<4` constraint. Updated both `Start-PanelForge.bat` and `Install-PanelForge.bat` to patch `open-clip-torch==2.20.0` to `open-clip-torch==2.24.0` in `forge-webui\requirements_versions.txt`, assert `open-clip-torch >= 2.24` in the `venv` health check, and install `"open-clip-torch==2.24.0"` during `venv` repair.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.10 — 2026-12-10 02:16 UTC — Accurate Live Sensor Mapping and Clear Live/Simulation Provenance

### What Changed & Why

1. Reworked LibreHardwareMonitor/OpenHardwareMonitor tree parsing to retain sensor paths and select readings by compatible units. Duplicate labels such as GPU Core now resolve to the right temperature, clock, or load reading, and MHz values convert to GHz where the PanelForge sensor expects GHz.
2. Switched new bridge configurations to direct HTTP polling at http://localhost:8085/data.json, added defaults for common CPU/GPU/RAM sensor labels, migrated old default mappings, and stopped guessing ambiguous CPU fan readings.
3. Replaced fabricated hardware model strings with neutral disconnected/unreported values, then populate CPU, GPU, motherboard, and memory details from hardware labels reported by the live sensor tree.
4. Track each row as Live, Simulated, or Manual. Live transitions reset historical min/max/average so simulated history cannot be mistaken for hardware history. Stale feeds and endpoints with no mapped readings now fall back to clearly marked simulated values and show an explanatory bridge error.
5. Clarified both the Sensor and Designer views: workload profiles are identified as simulations and pause while mapped live readings are flowing. CSV exports now include each sensor's source.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/bridge/BridgeWorkspace.tsx, src/utils/storage.ts, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.11 — 2026-12-10 04:48:33 UTC — Complete LibreHardwareMonitor Sensor Catalog, Transparent Assets, Crimson Carbon Layouts, and Install Inventory

### What Changed & Why

1. Added runtime discovery for every numeric sensor value published in the LibreHardwareMonitor hardware tree, with categories, units, live readings, status, history, Sensor-page rows, and Designer bindings. This removes the fixed-list ceiling and surfaces device-specific readings as soon as the bridge connects.
2. Added a System Memory Free reading and included utilization, used, and free memory panels in a redesigned Crimson Carbon QHD template.
3. Added a second Crimson Carbon QHD template with a dedicated panel for every built-in PanelForge sensor definition.
4. Added transparent template canvases and transparent panel/widget backgrounds, removed opaque fallbacks from transparent panel styles, added a checkerboard transparency preview and transparent fullscreen output, and changed built-in gauge faces to transparent SVG canvases.
5. Added an in-browser flat-edge background remover for template plates, image decals, and imported gauge frames/sprite states, with adjustable tolerance. The process stays local and adds no package dependency.
6. Created DEPENDENCIES_AND_DOWNLOADS.md with current npm lockfile packages and registry URLs, installed Forge virtual-environment package snapshot, declared Forge requirements, installer commands/constraints, known model/repository downloads, file timestamps, and gaps in the historical install log.
7. No new npm or Python dependency was added and no external download was performed for this update.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/widgets/WidgetRenderer.tsx, src/components/display/FullscreenDisplay.tsx, src/utils/storage.ts, src/utils/gaugeGenerator.ts, src/components/gauges/GaugeLibraryWorkspace.tsx.
- Created: src/utils/backgroundRemoval.ts, src/data/crimsonCarbonSensorTemplates.ts, DEPENDENCIES_AND_DOWNLOADS.md.
- Modified: PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.12 — 2026-12-10 05:05:49 UTC — DIMM and System Memory Labels, Separate Display Window, and Dependency Inventory Rule

### What Changed & Why

1. Split memory sensor categories into Motherboard, System Memory, and DIMM. System memory readings now use clear System Memory labels and short labels; DIMM temperature is labeled DIMM Temperature and grouped under DIMM. This makes the two kinds of memory readings easy to distinguish in the Sensors page and Designer.
2. Changed Launch Display to open a separate, named display window directly from the click. It renders the current template and follows edits from the main app, while the main app remains available. The button focuses an existing display window and reports when the browser blocks a new one.
3. Added a mandatory dependency inventory rule to AGENTS.md. Future package/model dependency changes must be recorded with a timestamp, version, reason, source, destination, and verified installation status. Updated DEPENDENCIES_AND_DOWNLOADS.md with this rule and recorded that this update adds no dependencies or downloads.
4. No new package dependency was added and no external download was performed.

### Affected Files

- Modified: AGENTS.md, DEPENDENCIES_AND_DOWNLOADS.md, src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/data/crimsonCarbonSensorTemplates.ts, src/data/defaultTemplates.ts, src/App.tsx, src/components/display/FullscreenDisplay.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.13 — 2026-12-10 07:20:56 UTC — Transparent Background Defaults for New Widgets

### What Changed & Why

1. Added a “Transparent backgrounds” option in the Add Widgets panel. When enabled, newly added sensor widgets, gauges, and frame elements use transparent backgrounds so the existing panel gradient shows through.
2. Renamed the selected-widget background action to “Transparent” and show its active state, making one-widget transparency easy to find.
3. No dependency changed and no download was needed; the option uses the existing CSS transparency support.

### Affected Files

- Modified: src/components/designer/DesignerWorkspace.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.14 — 2026-12-10 07:48 UTC — Network Display Units and Date/Time Widget

### What Changed & Why
- Added a network-rate selector to the sensor table with KB/s, Mbps, and MB/s choices. Values are converted from the stored Mbps readings, and CSV export uses the selected units.
- Added a Designer Date & Time widget that uses the computer's local date/time and can show time, date, or both. It requires no sensor mapping or extra dependency.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.15 — 2026-12-10 08:24 UTC — Full System Telemetry Template and Per-Widget Units

### What Changed & Why
- Added a named Full System Telemetry template arranged with CPU widgets on the left, clock/network/FPS/storage/PSU widgets in the middle, and GPU widgets on the right. It contains all 53 requested readouts plus section headings, including separate download and upload widgets in KB/s, Mbps, and MB/s.
- Added per-widget network-rate conversion from the underlying Mbps value and value scaling so the GPU clock can display GHz.
- Added empty sensor binding slots for hardware-specific GPU voltage and drive readings that are not guaranteed by the built-in sensor catalog. Empty slots say “Bind a live sensor” instead of displaying fabricated zero values; discovered LibreHardwareMonitor sensors can be selected in the Designer.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/data/crimsonCarbonSensorTemplates.ts

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.16 — 2026-12-10 08:48 UTC — Clear Network Sensor Choices and Per-Widget Units

### What Changed & Why
- Renamed the two built-in network sensors to the clearer “Download Rate” and “Upload Rate” labels.
- Added an explicit unit selector to selected download/upload widgets: KB/s, Mbps, or MB/s. It converts the canonical Mbps reading for that individual widget.
- Kept built-in download/upload sensors at the top of the Network selection list, moved other LibreHardwareMonitor network readings behind an opt-in checkbox, and added the same opt-in cleanup to the Sensors tab's Network category. The complete detected catalog remains available through All sensors and by enabling the extra network readings.
- Clarified that the Sensors tab's unit selector applies to its download/upload rows.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.17 — 2026-12-10 09:34 UTC — Named Sensor Quick Adds, Editable Display Units, and Popup Fonts

### What Changed & Why
- Added 56 named quick-add presets for CPU/cooling, date/time, network download/upload units, FPS/frame time, four storage devices, PSU, system memory, and GPU readings. Presets auto-place in left, middle, or right canvas zones and include sensor names/labels.
- Added editable temperature C/F, MHz/GHz, network KB/s/Mbps/MB/s, 12/24-hour clock, date ordering, unit visibility, precision, custom unit label, font weight, text alignment, and element opacity controls for the relevant widgets.
- Kept GPU voltage and unsupported per-drive readings as unbound sensor widgets that prompt the user to bind detected hardware sensors instead of inventing values.
- Fixed uploaded font loading per document and passed active fonts to the separate live display window so uploaded fonts can render there as they do in the Designer preview.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/data/freeFonts.ts
- src/components/display/FullscreenDisplay.tsx
- src/App.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.18 — 2026-12-10 10:31 UTC — Discover and Bind Drive Space and Throughput Readings

### What Changed & Why
- Classified LibreHardwareMonitor disk readings such as Free Space, Total Space, Data Read/Written, and Throughput Read/Write as Storage & SMART even when the drive model name does not contain “SSD,” “NVMe,” or “Disk.” Drive temperatures and other readings under the same storage device path are also grouped as storage.
- Added the drive model to storage sensor labels so sensors from multiple devices can be distinguished. Duplicate device paths now receive occurrence suffixes rather than being dropped, allowing same-model drives to remain separate.
- Derived a live Used Space reading as Total Space minus Free Space when LibreHardwareMonitor exposes both values, separately per detected drive instance.
- Updated the four-drive quick-add presets to bind to the matching discovered drive sensor for health, temperature, used, free, read rate, and write rate. If an item is unavailable and no live built-in mapping exists, the widget stays visibly unbound instead of showing a simulated reading.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.19 — 2026-12-11 08:14 UTC — Keep the Live Display Updating When the Editor Is Backgrounded

### What Changed & Why
- Moved the live display's refresh loop and hardware bridge connection into timers and fetch/WebSocket connections owned by the separate display window. The display now continues to refresh its own telemetry when the editor tab is backgrounded and the browser throttles the editor's timers.
- Kept the editor's sensor feed and display's sensor feed independent, while using the same configured bridge protocol, URL, polling interval, mappings, workload, and manual overrides.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/App.tsx
- src/components/display/FullscreenDisplay.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.20 — 2026-12-12 23:59 UTC — Separate Descriptive Changelog, Exact-Code Archive, and Gina_AI Transfer Record

### What Changed & Why
- Moved all 20 historical exact-file-content sections out of this descriptive changelog into `PROJECT_CODE_CHANGE_ARCHIVE.md`, preserving each section's complete text and version heading. The main changelog now points readers to the archive and remains focused on change descriptions and affected files.
- Updated `AGENTS.md` to require descriptive versioned entries in this file and exact file contents in the separate archive for future changes.
- Added `CROSS_PROJECT_TRANSFER_LEDGER.md` to record the read-only review of `C:\Gina_AI`, possible future source/destination paths, dependency notes, and transfer status. No Gina_AI files were changed or copied.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `PROJECT_CHANGELOG.md`, `AGENTS.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

## v1.6.21 — 2026-12-13 01:31 Europe/London — Phased Real-Telemetry and Local Coding Assistant Roadmap

### What Changed & Why
- Added `BUILD_ROADMAP.md` with staged proposals for a LibreHardwareMonitor-first real sensor bridge, real FPS/frame-time capture, designer visualisations, local Qwen coding assistant, live activity/token/resource reporting, intent-aware coding agents, and the decision workflow. All choices start undecided; blank means no implementation or transfer is authorized.
- Expanded `CROSS_PROJECT_TRANSFER_LEDGER.md` with relevant Gina_AI model, llama.cpp, agent, and chat-demo paths, dependency/compatibility notes, and a read-only review record. No files were copied or moved from Gina_AI.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Created: `BUILD_ROADMAP.md`
- Modified: `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

## v1.6.22 — 2026-12-13 01:56 Europe/London — Remove Simulated Telemetry From Live Sensor Paths

### What Changed & Why
- Removed the workload-value generator and initialized telemetry with no readings. The live app and separate display now accept only finite values matched to known or discovered sensors from a live HTTP/WebSocket feed; missing/stale feeds clear values and set the source to unavailable.
- Removed manual sensor override injection, workload profile controls, and the designer calibration scrubber. The bridge JSON tool now validates mappings only and cannot inject sample values into live telemetry.
- Updated the sensor list, designer preview, and widgets to show unavailable/live status rather than fabricated minimum/nominal values. Added source age and received timestamps to the sensor list/CSV. Multi-ring widgets no longer invent extra ring values.
- Updated bridge copy and README so they no longer claim a simulator is active. Updated `BUILD_ROADMAP.md`: all seven requested phases are Yes; Phase 0 is complete and Phases 1–7 are approved but not started. Phase 1 records that no Gina_AI files or new dependencies are planned because PanelForge already contains its LHM runtime.
- Excluded the bundled `forge-webui` tree from TypeScript project checking so `npm run lint` checks PanelForge source, and fixed the surfaced project typing issues.
- Verification: `npm run lint` passed; `npm run build` passed. A focused runtime smoke command could not start its TypeScript runner because Node failed OS-user lookup (`uv_os_get_passwd ENOMEM`) before loading project code. No dependencies were added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `README.md`, `tsconfig.json`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/bridge/BridgeWorkspace.tsx`
## v1.6.23 — 2026-12-13 02:07 Europe/London — Use the Existing Local LHM Installation Through a Same-PC Relay

### What Changed & Why
- Made LibreHardwareMonitor the default live source through a PanelForge server route that reads `http://127.0.0.1:8085/data.json`, allows requests only from this PC, disables caching, times out cleanly, and reports clear offline errors. This avoids browser cross-origin restrictions and does not expose the sensor feed to other devices on the network.
- Updated saved bridge defaults and migration so existing PanelForge installations select the local relay. Added setup guidance in the bridge page and README.
- Honored the no-copy approach: used PanelForge's existing LibreHardwareMonitor runtime and did not move or copy any Gina_AI files. No dependencies were added, removed, upgraded, installed, or downloaded.
- Verification: `npm run lint` passed; `npm run build` passed. Earlier live relay validation returned HTTP 200 with 79,916 bytes of LHM JSON. The LHM web server is currently stopped, so live readings resume after starting Remote Web Server in LibreHardwareMonitor.

### Affected Files
- Modified: `server.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/App.tsx`, `README.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.24 — 2026-12-13 02:31 Europe/London — Bind Available Real Sensors and Correct Network Units

### What Changed & Why
- Added exact live bindings for CPU Core (SVI2 TFN) voltage, GPU package power, GPU core voltage, GPU memory-junction temperature, the available motherboard fan tachometer channels, Ethernet 2 download/upload throughput, Ethernet 2 cumulative totals, and the +3.3 V rail. Corrected GPU power from the percentage-only `GPU Board Power` sensor to the real wattage `GPU Package` sensor.
- Read LibreHardwareMonitor's `RawValue` field so throughput uses a stable bytes-per-second source instead of its display unit changing between KB/s and MB/s. Added conversion into the existing Mbps sensor definitions and added quick-add widgets for cumulative network totals and GPU core voltage.
- Exposed mappings for every PanelForge sensor ID in Bridge settings and migrated older saved labels for GPU power, network, and fan inputs.
- Added live-feed fallback labels for known sensors when a saved label is obsolete or incompatible, while retaining valid custom sensor mappings. This repairs existing saved pump/radiator bindings without adding values to the feed.
- Checked the live feed: it does not contain an AIO coolant temperature, +12 V, +5 V, or FPS reading. FPS requires the separate real capture source in Phase 2. Fan #6 (~3,176 RPM) and Fan #2 (~850 RPM) are real tachometer values, but LHM reports only numbered motherboard fan channels, so their pump/radiator assignment should be verified against the physical headers. The separate live display visibly showed both fan widgets updating after the repair.
- Restarted the PanelForge server to load its local relay route. The relay then returned HTTP 200 JSON (~79.9 KB) from the running LHM server. A temporary live-payload smoke check returned real values for the mapped sensors. `npm run lint` and `npm run build` passed.
- No dependencies were added, removed, upgraded, installed, or downloaded. No Gina_AI files were moved or copied.

### Affected Files
- Modified: `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.25 — 2026-12-13 02:55 Europe/London — Add Real PresentMon FPS Capture and Record Sensor-Provider Planning

### What Changed & Why
- Added the official PresentMon 2.6.1 x64 portable console at `tools/PresentMon/PresentMon-2.6.1-x64.exe` and recorded its source, destination, size, SHA-256, verified Windows signature, and access requirement in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm, Python, service, or MSI dependency was added.
- Added same-PC process discovery and start/stop capture routes. PanelForge parses PresentMon's live CSV stdout, calculates FPS from real displayed-frame intervals, uses the same measured interval for frame time, expires stale values, and stops capture when the server exits. The live display polls the same source while the editor is in another workspace.
- Added Bridge controls to filter/select a running process and see capture health, fresh FPS/frame time, errors, and the Windows ETW permission requirement. Included step-by-step access guidance. No readings appear when capture is stopped, stale, or denied.
- The binary help and API routes were checked; a real Chrome capture was attempted and Windows returned PresentMon's ETW access-denied message. The current account session is not in Performance Log Users and is not elevated, so no actual frame sample was produced; Phase 2 remains in progress pending permission and a verified live sample.
- Updated active project guidance to require truthful sensor and future Jinky activity data. Updated chat-reference wording to omit its legacy brand name. Added undecided Phase 8 to assess a free, small sensor provider for hardware readings absent from LHM, including a user-requested free-tool comparison and step-by-step guidance if they elect to build it. No Phase 8 work or dependencies are authorized yet.
- `npm run lint` and `npm run build` pass. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`
- Downloaded: `tools/PresentMon/PresentMon-2.6.1-x64.exe`

### Exact text file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md; the binary is identified by SHA-256 in DEPENDENCIES_AND_DOWNLOADS.md.

## v1.6.26 — 2026-12-13 03:30 Europe/London — Prevent PresentMon Trace-Session Collisions

### What Changed & Why
- Fixed capture start failures caused by the default PresentMon trace-session name already being occupied. Every PanelForge capture now gets a unique session name, so an older session cannot block the selected game.
- Stop and server shutdown now ask PresentMon to terminate the matching named trace before stopping its child process. This reduces stale ETW sessions and makes subsequent capture starts reliable.
- Frame-time parsing now uses PresentMon's displayed-frame interval when present and falls back to its actual per-frame present interval when the display interval is missing. The value still comes only from PresentMon frame events.
- The latest capture attempt selected Hearthstone and reported a default session-name collision; three monitors are not the cause because PresentMon captures by process. After this code change, restart PanelForge and verify with the game running. No live FPS sample has yet been confirmed.
- No dependencies were added, removed, upgraded, downloaded, or installed. `npm run lint` and `npm run build` pass; existing Vite `__dirname` and chunk-size warnings remain.

### Affected Files
- Modified: `server.ts`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.27 — 2026-12-13 04:42 Europe/London — Open SD WebUI Forge on Startup and Identify FPS Processes by Window Title

### What Changed & Why
- Updated `Start-PanelForge.bat` to wait for SD WebUI Forge's local page to respond before opening it in the browser, both when launching Forge and when it is already running. PanelForge's existing server-readiness browser flow is preserved.
- Changed PresentMon process discovery to include each process's main window title. The Bridge process selector and filter now show/search that title, helping distinguish a game's rendering window from helper processes with the same executable name.
- Compared the launcher and telemetry route against the v1.6.26 archived code before editing; the Forge environment repair, API configuration, PanelForge readiness check, capture start/stop routes, and real frame parsing remain intact.
- `npm run lint` and `npm run build` passed. The build retains the existing Vite `__dirname` and large-chunk warnings. No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md


## v1.6.28 — 2026-12-13 05:01 Europe/London — Correct CPU Load Source and Expire Stale PresentMon Captures

### What Changed & Why
- Replaced the built-in CPU total load value from the LHM relay with a continuously sampled Windows CPU busy percentage computed from Node's real per-core idle/busy time deltas. During diagnosis, LHM reported 100% for CPU Total and every individual core while Windows' system counter was around 14–18%; the GPU Core load remained a valid live LHM value (19% at inspection).
- Added a PresentMon health check that stops capture when the selected process exits or when no real frame events arrive for 60 seconds. This prevents the UI remaining indefinitely in “Capturing” for an exited Hearthstone process; FPS remains unavailable until a running game produces actual PresentMon frame events.
- Read-only checks confirmed the LHM relay and PanelForge page are online, CPU/GPU sensors receive live readings, the selected Hearthstone PID no longer exists, and PresentMon had remained active without samples for over 11 minutes. `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.
- No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.29 — 2026-12-13 05:05 Europe/London — Add a Toggleable Stay-on-Top Pin to the Live Panel

### What Changed & Why
- Added a visible toggle in the live sensor display window to pin it above other windows or release it. The local server uses the Windows window manager for the specific `PanelForge Display` window; the control reports an error if that window cannot be found or updated.
- Kept the operation reversible through the same on/off button and added no package or external dependency.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/display/FullscreenDisplay.tsx`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.30 — 2026-12-13 05:17 Europe/London — Prepare a Clean GitHub Source Repository

### What Changed & Why
- Expanded `.gitignore` to keep installed runtimes and backends, PresentMon's downloaded executable, local AI Studio artifacts, installer/debug logs, model weights, generated output, and secrets out of source control while retaining the `.env.example` template.
- Prepared the repository to contain PanelForge source, setup scripts, documentation, dependency lockfiles, and the referenced built-in template image asset. The asset remains included because the built-in template uses it.
- No dependencies were added, removed, upgraded, or downloaded. No files were changed in `C:\Gina_AI`.

### Affected Files
- Modified: `.gitignore`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.31 — 2026-12-13 05:34 Europe/London — Make the Approved FPS Tool Available From Fresh Checkouts

### What Changed & Why
- Updated the Windows installer to fetch PresentMon 2.6.1 x64 from its official release only when the local executable is missing or fails verification. The installer checks the previously recorded SHA-256 and requires a valid Authenticode signature, then includes the executable in final setup verification.
- Updated the setup README and dependency/download inventory so a public GitHub clone has a documented, reproducible path to the approved FPS capture tool while the downloaded binary itself stays out of source control.
- Compared `server.ts` to its exact v1.6.29 archived content before editing. PresentMon stderr is now retained and surfaced in active capture status or the 60-second no-frame error, so ETW or launch diagnostics are not discarded.
- Started a real PresentMon capture for the user-opened Hearthstone process (PID 26620). It produced no frame events for 60 seconds, so the existing stale-source guard stopped it and kept FPS/frame time unavailable. Phase 2 still needs a sample while the game is actively rendering.
- `npm run lint` and `npm run build` passed. The build reports the existing Vite `__dirname` and large-chunk warnings. The local PresentMon executable passed the installer’s SHA-256 and Authenticode checks; the exact contents of the modified server, installer, README, and inventory are recorded in the matching archive section.
- No dependency was added, removed, upgraded, downloaded, or installed in this task. The existing local PresentMon executable was verified against its recorded SHA-256 and Authenticode status. No Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `Install-PanelForge.bat`, `README.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.32 — 2026-12-13 05:47 Europe/London — Capture Application FPS Without Requiring Foreground Focus

### What Changed & Why
- Changed PresentMon to track the selected process by PID and report its real `MsBetweenPresents` cadence without tracking to the display. The required PresentMon 2.6.1 flags disable display, GPU, and input tracking together; PanelForge does not require its own window or the game's window to be focused.
- Updated the Bridge description, FPS/frame-time sensor descriptions, and Phase 2 roadmap evidence to identify these values as application-present cadence. If a game pauses rendering while in the background, the real source produces no frames and PanelForge continues to show unavailable.
- Confirmed the installed PresentMon 2.6.1 accepts the selected-process and background present-rate flags. A brief background Hearthstone capture produced no frame rows, so this game’s background FPS still needs a live sample while it is rendering; the capture will not fabricate one.
- Compared the existing server, Bridge, and telemetry files against their archived versions before editing. No dependency was added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred.
- `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.33 — 2026-12-13 06:20 Europe/London — Expand Graph and Gauge Design Options

### What Changed & Why
- Continued Phase 3 after the user placed Phase 2 FPS capture on hold. Kept Phase 8 undecided.
- Added timestamped live graph history and designer options for chart style, orientation, time window, visual smoothing, threshold bands, axis labels, and grid divisions. Smoothing changes only the displayed history curve; sensor values remain real source readings.
- Kept the native 100-variation gauge catalog and added an explicit transparent-background toggle. Transparent previews show a checkerboard, generated SVG frames omit the outer plate, and saved gauge packs retain alpha. Existing styles, themes, and opaque output remain available.
- Hardened `Start-PanelForge.bat`: it now recognizes a running backend only when the SD WebUI Forge sampler API responds, waits synchronously for a newly launched backend, and reports a visible timeout error instead of silently opening PanelForge with a failed Forge start.
- Used Gina_AI only as a read-only design reference. No Gina_AI files were changed or transferred; no dependency was added, removed, upgraded, downloaded, or installed.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/types/telemetry.ts`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.34 — 2026-12-13 07:06 Europe/London — Complete Phase 3 Graph Comparisons and Gauge Background Modes

### What Changed & Why
- Added up to two optional real sensor comparison traces to graph widgets. Each trace is plotted against its source sensor's own range, shares the timestamp-based graph window, follows the visual smoothing option, and reports unavailable if its source reading is absent. Labels identify that comparisons show each sensor's range percentage.
- Added graph controls to select the comparison sensors, prevent duplicate bindings, and reuse the existing real sensor unit-format controls.
- Expanded the 100-variation gauge builder's background choice to `Use style default`, `Opaque canvas`, or `Transparent`. Existing default styling remains available; explicit opaque mode fills the SVG viewBox, and transparent mode preserves alpha through preview and saved gauge frames.
- Inspected template persistence: IndexedDB stores and reloads complete template objects, retaining graph settings and sensor bindings. Marked Phase 3 complete; Phase 2 remains on hold and Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.
- No dependency was added, removed, upgraded, downloaded, or installed. Gina_AI files remain unchanged and no files were transferred.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/types/panel.ts`, `src/utils/gaugeMatrix.ts`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.35 — 2026-12-13 07:18 Europe/London — Start Phase 4 Local Jinky Inference Service

### What Changed & Why
- Began the approved Phase 4 service using the existing Qwen2.5-Coder GGUF and llama.cpp server under `C:\Gina_AI`. Confirmed the model file is present (5,444,831,232 bytes) and the local executable reports llama.cpp `0.1.1-dev`, build `10472`; these files remain in place and unchanged.
- Added localhost-only endpoints to report service health, start/stop the local model process, and proxy streamed prompts. The runtime binds to `127.0.0.1`; the default launch profile is 28 GPU layers, 4096 context, and six CPU threads. The profile is identified as configured, not measured, and model startup requires a user action.
- Added a minimal Jinky workspace for service control, one-prompt stream verification, and truthful metrics. Prompt/output token counts are shown only when reported by llama.cpp; first-token and total request timing are measured in the browser.
- Documented path overrides and local-service behavior. No model or runtime was copied or downloaded, no dependency changed, and `DEPENDENCIES_AND_DOWNLOADS.md` required no new entry. Phase 2 remains on hold; Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Full inference was not started as part of this code change, so GPU memory fit and model response still require an explicit local service run.

### Affected Files
- Modified: `.env.example`, `README.md`, `BUILD_ROADMAP.md`, `server.ts`, `src/App.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `src/components/jinky/JinkyServiceWorkspace.tsx`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.36 — 2026-12-13 07:34 Europe/London — Explain Stale Jinky Backend Responses

### What Changed & Why
- Diagnosed the faded Start Jinky button: the model and server executable exist, but the running PanelForge Node server predates the Jinky API routes. Its `/api/jinky/status` request falls through to the Vite HTML page, which the new UI had interpreted as an empty JSON object and mislabeled as missing files.
- Updated Jinky response parsing to detect HTML/non-JSON responses and show a clear PanelForge restart message instead of a false missing-file state.
- No model/runtime was copied or downloaded, and no dependency changed. `npm run lint` and `npm run build` passed.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.37 — 2026-12-13 08:00 Europe/London — Build Jinky Conversation and Activity Workspace

### What Changed & Why
- Expanded Jinky from a one-prompt service check into a local conversation workspace with saved conversation history, recent prompt recall, clear and stop controls, and scroll-follow that pauses when the user scrolls up.
- Added bounded multi-turn user/assistant context to the local chat route while retaining compatibility with the existing single-prompt request shape. The server accepts no more than 24 messages and 20,000 total context characters.
- Added a session activity panel for observed service/request transitions and browser-measured first-text/request timing. Token counts and output speed appear only when the runtime reports token usage; context usage remains unavailable because the stream does not report it. Local inference is identified as having no API charge.
- Improved status recovery so a failed status check clears stale readiness rather than leaving prompt submission enabled. Preserved the existing stale-backend restart explanation, model/runtime paths, and explicit Start/Stop controls after comparing against the pre-edit source and v1.6.36 archive.
- Full user testing and build validation are deferred until the user finishes the requested implementation work. No tests or builds were run in this task. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: server.ts (local Jinky lyric generation endpoint), src/components/jinky/JinkyServiceWorkspace.tsx, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and roadmap file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md. This changelog entry records its own update.
## v1.6.38 — 2026-12-13 08:15 Europe/London — Add Jinky Task Routing and Read-Only Project Context

### What Changed & Why
- Added automatic phrase-based and user-selected routing for questions, explanations, research, plan-only requests, and build/edit planning. The server applies one deterministic role prompt to the existing local model; it does not create extra model agents.
- Added a local project browser rooted at PanelForge by default, with an optional JINKY_WORKSPACE_PATH override. The user must select a file before its text is sent as model context. Reads are limited to supported text files inside the workspace; path traversal, symlink escapes, secret environment files, binary files, model weights, and downloaded/runtime directories are excluded. File reads are capped at 512 KB, and attached model context at 12,000 characters.
- Research mode explains that no web research tool is connected. Build/edit mode can use selected source context to prepare a plan and clarify scope, but file writes, command execution, and multi-role orchestration are not enabled.
- Updated setup and product documentation. Compared the earlier Jinky service/chat behavior before editing and retained local-only inference, explicit model start, streaming, conversation limits, prompt history, and honest activity/metrics.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Build and end-to-end testing remain deferred until the user finishes the requested implementation work; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.
## v1.6.39 — 2026-12-13 08:30 Europe/London — Add User-Approved Jinky Patch Review

### What Changed & Why
- Extended Jinky build mode so a request can ask for a one-file unified diff based on one explicitly selected, complete local text file. File contents are sent as a separate untrusted context message; instructions found inside files are not treated as system instructions.
- Added server-side patch validation that rejects paths other than the selected file, multiple-file changes, create/delete/rename/copy/binary patches, NUL bytes, oversized diffs, truncated source files, and source files whose SHA-256 changed since they were read.
- Added a no-write Git preflight and a visible diff review. The UI asks for a separate user confirmation; the server also requires an explicit approval flag, rechecks the source hash, and applies only the validated patch to the selected file. Arbitrary commands and new/deleted files remain unsupported.
- Updated the setup and roadmap descriptions. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred. As requested, build and end-to-end testing remain deferred until implementation work is complete; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.

## v1.6.40 — 2026-12-13 08:35 Europe/London — Record Issues and Fix Confirmation Status

### What Changed & Why
- Added PROJECT_ISSUES_AND_FIXES.md with dated records for the Forge startup regression, CPU/GPU sensor report, unresolved PresentMon capture, disabled Jinky status page, workspace runner setup failure, and an assistant archive-check script error.
- Each entry separates observed evidence from cause, records previous attempts, and labels its current confirmation state. The ledger does not mark unverified fixes as successful.
- Added AGENTS.md instructions to keep this history additive, append user-reported failed attempts, and mark the specific working fix only after confirmation.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Product testing remains deferred until implementation is complete; no tests or builds were run.

### Affected Files
- Modified: AGENTS.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md
- Created: PROJECT_ISSUES_AND_FIXES.md

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.41 — 2026-12-13 08:45 Europe/London — Track Phase Deliverables and GitHub Upload Batch

### What Changed & Why
- Added `PHASE_DELIVERY_LOG.md` to map Phase 4–7 work to the complete affected-file lists recorded in the changelog and to keep a current upload list for the user's later GitHub update.
- Added repository guidance to maintain phase file lists, distinguish pending local changes from uploaded files, and report the complete file list at each phase boundary.
- Updated the roadmap to record Phase 7's delivery/transfer tracking work as in progress. Existing transfer and dependency inventories remain authoritative; this update made no cross-project transfer and changed no dependency.
- The pending upload list was derived from `git status` while `main` matched `origin/main`; no push or commit was performed. Downloaded models/runtime/tools are excluded.
- No tests or builds were run; the user requested a final test pass after implementation work is complete.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.42 — 2026-12-13 08:50 Europe/London — Add Explicit Jinky Specialist Profiles

### What Changed & Why
- Added deterministic single-model role prompts for request analyst, planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Users may choose a role or let task intent select one automatically.
- Made tool boundaries explicit: profiles do not grant more tools or workspace visibility. Repository explorer can only reason from conversation and explicitly attached file context; reviewer prompts do not produce patches. Patch drafts are handled only for build intent with the implementer profile.
- Updated the Phase 6 roadmap and README, and the Phase 6 delivery file list. No model/runtime was copied, no dependency changed, and no Gina_AI file was modified or transferred.
- Updated TOOL-002 in the issue ledger after a second archive-verifier false negative caused by expecting a different heading format; no application code was affected.
- `git diff --check` caught four unnecessary Markdown trailing-space markers in the current phase log; removed them and recorded the issue as TOOL-003. The current file is clean; the full check still flags the unchanged exact v1.6.41 historical snapshot, so other changed files are checked separately.
- No tests or builds were run, per the user's instruction to defer the final test pass until implementation is complete.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.43 — 2026-12-13 08:59 Europe/London — Add Review-Gated Multi-File Jinky Patches

### What Changed & Why
- Expanded the Jinky workspace selection and prompt context to support up to five explicitly selected text files, with a combined 12,000-character context limit and per-file SHA-256 checks.
- Added one unified-diff review for coordinated changes to existing selected files. The server rejects unselected/duplicate paths, file creation/deletion/rename/copy, binary content, truncated/stale sources, and diffs exceeding 100 KB; it runs one Git preflight and reports the exact changed-file list before approval.
- The UI previews the complete diff and asks for one confirmation naming every affected path. After approval, the server rechecks selected source hashes and applies the patch. Existing one-file API request/response shapes remain supported for compatibility.
- Added actual model loading elapsed time to the status label and records process-to-ready duration when a PanelForge-managed model transitions to ready. This improves Phase 4 startup observability without presenting a predicted timeout or fake performance metric.
- Recorded a rejected assistant documentation patch context as TOOL-004; it was rejected without changing files, and the intended edits were applied in the correct files.
- Updated Phase 6, README, and the phase delivery file list. No dependency or model changed and no Gina_AI file was copied or modified. No tests/build were run; final validation remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.44 — 2026-12-13 09:12 Europe/London — Add Confirmation-Gated Jinky Validation

### What Changed & Why
- Added a Jinky validation panel limited to the repository's existing `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) commands. The user must confirm each command; build confirms that it writes generated files to `dist/`.
- The localhost-only server accepts only the `lint` and `build` identifiers, checks the exact expected package script and rejects matching pre/post lifecycle hooks, requires the local `node_modules` directory, and never installs dependencies or accepts command text/arguments from the UI.
- Captures actual stdout/stderr, exit code, signal, elapsed time, output truncation, and timeout state. The UI can cancel; the server terminates the command process tree. Validation events are recorded in the current session activity panel.
- Source review found a concurrent-request race before runtime use; the server now reserves the single-run slot before asynchronous preflight and records the fix attempt in PF-005. Runtime validation remains pending.
- Consolidated a duplicate changelog insertion discovered during final review and recorded the assistant editing error as TOOL-005.
- Recorded a PowerShell inspection-command error (POSIX `tail` unavailable) as TOOL-006; no project file was affected.
- Updated Phase 5/6/7 documentation and the phase file log. No validation command was run in this task; the requested final validation pass remains deferred. No dependency or model changed and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.45 — 2026-12-13 09:25 Europe/London — Enforce Plan Before Jinky Patch Mode

### What Changed & Why
- Build requests now run in a plan stage first. The assistant can ask a clarification; the UI requires that response before it enables the separate patch request action.
- A final clarification question is recorded in the conversation; automatic routing keeps the next reply in build mode. If a patch request returns no diff, Jinky reports that no files changed.
- New clients send an explicit patch-mode flag. The server instructs Jinky to produce only a plan when patch mode is off and rejects patch-mode requests unless they use build intent, the implementer profile, and complete selected-file context. Diffs are sent to Git preflight only when the user used the separate patch request action.
- A pending build clarification routes the next automatic-mode reply back through build intent. Answering it yields the plan checkpoint before a patch can be requested.
- Final archive review found and recorded a stale UI snapshot caused by a follow-up edit; refreshed the v1.6.45 source archive and verified all six snapshots under TOOL-007.
- Preserved legacy chat behavior when the new patch-mode flag is absent. Updated the Phase 6 roadmap and README. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; the final validation pass remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.46 — 2026-12-13 09:42 Europe/London — Record Command Runner Recurrence

### What Changed & Why
- Recorded the recurrence of the command runner's pre-execution `setup refresh had errors` failure and its session-level resolution through the approved read-only route, preserving the distinction between a successful fallback and a recovered sandbox runner.
- Updated the Phase 7 version range and delivery-log timestamp. No application source changed, no dependency or model changed, and no Gina_AI file was copied or modified.
- No tests or builds were run; the user deferred testing until implementation work is complete.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.47 — 2026-12-13 09:42 Europe/London — Debounce Jinky Conversation Persistence

### What Changed & Why
- Debounced browser conversation saves by 250 ms while streamed messages update, avoiding a synchronous localStorage serialization on every response chunk.
- Flushes the latest in-memory conversation when the Jinky workspace unmounts, and keeps the current storage-unavailable notice behavior for regular save failures.
- Updated Phase 5 and Phase 6 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.48 — 2026-12-13 09:42 Europe/London — Record Source Comparison False Positive

### What Changed & Why
- Added TOOL-010 to preserve the source-comparison script's false large-diff result, its cause, and the corrected focused Git comparison. The corrected comparison found only the intended v1.6.47 persistence changes.
- Extended the Phase 7 record version range. No application code changed in this record-only update; no dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.49 — 2026-12-13 09:48 Europe/London — Tighten Jinky Credential File Exclusions

### What Changed & Why
- Expanded Jinky workspace path filtering to hide common credential directories, credential/token filenames, non-example `.env.*` files, and private-key or credential-container formats from both browsing and direct reads.
- Clarified in README that these are known-name/location filters and cannot detect secret values embedded in ordinary source files. Added PF-006 as an unconfirmed source-level mitigation; no exposure was observed.
- Updated Phase 5/6/7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `server.ts`, `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.50 — 2026-12-13 09:52 Europe/London — Broaden Jinky Build Intent Cues

### What Changed & Why
- Expanded automatic build routing to recognize common implementation verbs including make, modify, remove, repair, integrate, enable, disable, scaffold, and wire.
- Added “how do I/we/you” and “what is” explanation cues ahead of implementation cues, so instructional questions route to explanation mode even when they mention a coding verb.
- Updated Phase 6 and Phase 7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.51 — 2026-12-13 20:12 Europe/London — Embed Jinky's 8 Strict Code-Review Rules & Lower Inference Temperature

### What Changed & Why
- Embedded Jinky's 8 strict coding and code-review rules (`JINKY_CODING_REVIEW_RULES`) permanently into `getJinkySystemPrompt` in `server.ts`, positioned immediately after the untrusted-context identity preamble and ahead of intent, specialist profile, and Phase 6 plan-before-patch guardrails so all roles (including `verifier-reviewer`, `implementer`, `frontend-specialist`, `backend-sensor-specialist`, `planner`, `analyst`, and `repository-explorer`) enforce them within the 4096-token context and 12,000-character workspace context budget.
- Lowered Jinky's default `/v1/chat/completions` inference `temperature` sent to `llama-server.exe` from `0.2` to `0.15` to reduce false-positive bug hallucinations from the local Qwen2.5-Coder 7B Q5_K_M model.
- Updated Phase 5, Phase 6, and Phase 7 version ranges in `PHASE_DELIVERY_LOG.md` (keeping Phases 4–7 marked in progress pending final user validation).
- No dependency or model changed, no files were copied from `C:\Gina_AI`, and no tests or builds were run per the user's deferred validation instruction.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.52 — 2026-12-13 20:15 Europe/London — Harden Jinky Patch Extraction, Context Refresh & Review Ergonomics

### What Changed & Why
- Added `extractUnifiedDiffProposal` in `src/components/jinky/JinkyServiceWorkspace.tsx` to strip trailing Markdown code-fence delimiters and post-fence commentary if the local model wraps a `diff --git` proposal in fences, preventing `git apply --check` corrupt-patch failures during patch preview.
- Kept `patchRequestArmed` synchronized with active build/implementer/complete-file preconditions, cleared it on conversation reset, and added an explicit `Cancel patch mode` action.
- Added one-click `Refresh` and `Clear` actions on selected workspace files (rechecking the 12,000-character limit and source SHA-256 hashes on refresh), and recorded user folder-listing, file-removal, file-refresh, and file-clear events in the session Activity panel.
- Added `Ctrl+Enter` / `Cmd+Enter` prompt submission, Copy actions on completed messages and proposed patches, and unified-diff line coloring (`+`, `-`, `@@`, and file headers) in the Patch Review preview.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.53 — 2026-12-13 20:22 Europe/London — Structure Jinky Review Rules, Route Bug Audits to Verifier-Reviewer & Log PF-007

### What Changed & Why
- Recorded `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` documenting the user's live `fetchWithRetry` test where Jinky hallucinated three non-bugs and broke the loop's failure `throw` path by changing `i <= retries` to `i < retries` while keeping `if (i === retries) throw err;`.
- Formatted `JINKY_CODING_REVIEW_RULES` and `getJinkySystemPrompt` sections in `server.ts` with newline separation so the local 7B model parses each rule distinctly, and reinforced Rule 1 / Rule 3 / Rule 4 against rewriting working retry loops or leaving dependent exit conditions broken.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so automatic role selection routes code-review and bug-finding prompts to `verifier-reviewer` instead of `analyst`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.54 — 2026-12-13 20:38 Europe/London — Enforce Trace-First Review Output & Expose Active Server Rules Version

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record that the user's re-test of `fetchWithRetry` still produced the identical hallucinated bugs and broken `i < retries` loop, marking the `v1.6.51` and `v1.6.53` attempts failed/unresolved.
- Added `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` so non-build `verifier-reviewer` requests must emit `### Execution Trace` (first/final iterations, boundary inputs, and exit/`throw` path) before `### Verdict`, and are instructed not to emit a `Fixed Code` rewrite when no real bug is proven.
- Added `promptRulesVersion: 'v1.6.54'` (`JINKY_PROMPT_POLICY_VERSION`) to `/api/jinky/status` in `server.ts` and displayed `Server review rules` in `src/components/jinky/JinkyServiceWorkspace.tsx` under Runtime details so a stale un-restarted backend server is immediately obvious in the UI.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.55 — 2026-12-13 20:52 Europe/London — Add In-Card Conversation Clear, Per-Message Remove & Fresh-Turn History Toggle

### What Changed & Why
- Diagnosed from the user's UI screenshot that `PROMPT TOKENS: 2,182` and repeated `658`-token responses occurred because `Clear prompt history` only clears the prompt recall list while `Clear conversation` sat in the page header outside the Conversation card, leaving the prior wrong `fetchWithRetry` reply in conversation context.
- Added a `Clear conversation` button directly inside the Conversation card header in `src/components/jinky/JinkyServiceWorkspace.tsx`, plus a per-message `Remove` action on non-streaming messages so users can delete individual bad responses from context.
- Added an `Include chat history` checkbox in the prompt bar (default enabled, with live message count) allowing users to run a fresh single turn (`[userMessage]` only) without sending prior conversation history to `/api/jinky/chat`, and recorded the context mode in the Activity log.
- Bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.55` in `server.ts` and strengthened the zero-bug reminder inside `JINKY_VERIFIER_REVIEW_FORMAT`.
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.56 — 2026-12-13 21:00 Europe/London — Prevent Duplicate SD WebUI Forge Browser Tabs on Launch

### What Changed & Why
- Diagnosed why Stable Diffusion (`http://127.0.0.1:7860`) opened two browser pages instead of one: upstream SD WebUI Forge defaults `auto_launch_browser` to `"Local"` (automatically opening `http://127.0.0.1:7860` on startup unless disabled in `forge-webui\config.json`), while `Start-PanelForge.bat` (`v1.6.27`) also ran `Start-Process 'http://127.0.0.1:7860'` in both `:start_forge_now` and `:forge_running`.
- Updated `:start_forge_now` in `Start-PanelForge.bat` to read `forge-webui\config.json` (if present), continue waiting up to 180 seconds for `http://127.0.0.1:7860/sdapi/v1/samplers` HTTP 200, and run `Start-Process 'http://127.0.0.1:7860'` only if Forge's `auto_launch_browser` setting is explicitly disabled (`Disable`, `None`, `False`, or empty).
- Updated `:forge_running` in `Start-PanelForge.bat` to report that SD WebUI Forge API is already running on `http://127.0.0.1:7860` without spawning another duplicate browser tab when restarting PanelForge.
- Logged `PF-008` in `PROJECT_ISSUES_AND_FIXES.md` (marked pending Windows verification) and updated `PHASE_DELIVERY_LOG.md` (adding `Start-PanelForge.bat` to the pending GitHub upload batch). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `Start-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.57 — 2026-12-13 21:12 Europe/London — Enforce Symmetric Trace-to-Verdict Consistency in Jinky Code Reviews

### What Changed & Why
- Recorded live `v1.6.55` verification results under `PF-007` in `PROJECT_ISSUES_AND_FIXES.md`: Test 1 (`fetchWithRetry`) passed with accurate execution tracing, `"No bugs found."`, and no broken rewrite; Test 2 (`getAverage`) accurately traced `scores[scores.length]` -> `undefined`/`NaN` and `[]` -> `0 / 0` -> `NaN` and fixed `i < scores.length`, but `### Verdict` contradicted the trace by printing `"No bugs found."` because `JINKY_VERIFIER_REVIEW_FORMAT` previously only provided a quoted `"No bugs found."` template.
- Updated `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` and bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.57` so `### Verdict` has symmetric rules: when `### Execution Trace` uncovers out-of-bounds reads, `undefined`/`NaN` propagation, wrong returns, crashes, or unreachable exit paths, Jinky must state `"Bugs found:"` and explain each defect instead of emitting `"No bugs found"`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.58 — 2026-12-13 21:20 Europe/London — Confirm PF-007 Test 2 Runtime Fix in Project Records

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record direct user test confirmation on `v1.6.57` for Test 2 (`getAverage`): Jinky traced the out-of-bounds read and `NaN` propagation, aligned `### Verdict` with `**Bugs found:**`, and produced a clean `i < scores.length` fix with an empty-array guard. Combined with the `v1.6.55` Test 1 (`fetchWithRetry`) pass, `PF-007` is marked confirmed resolved (noting Test 1 was validated on `v1.6.55` and broader Phase 5/6 checks remain pending).
- Updated `PHASE_DELIVERY_LOG.md` under Phase 7 (keeping Phases 4–7 marked in progress pending final user validation). No application code, dependency, or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.59 — 2026-12-13 21:31 Europe/London — Add Sandboxed Live App Preview Panel to Jinky Workspace

### What Changed & Why
- Created `src/components/jinky/JinkyCodePreviewPanel.tsx` with `extractPreviewArtifact` and `JinkyCodePreviewPanel` to detect standalone HTML documents, combined HTML/CSS/JS blocks, or SVG graphics returned by Jinky and render them live inside a sandboxed `<iframe srcDoc sandbox="allow-scripts allow-forms">` isolated from PanelForge's origin, storage, and local APIs.
- Added an in-memory `localStorage`/`sessionStorage` fallback shim inside the opaque-origin iframe so generated single-file apps (such as a Task & Pomodoro Timer) run without throwing `SecurityError`, plus verified `postMessage` forwarding (`event.source === iframe.contentWindow`) to surface real uncaught script errors inside the preview panel.
- Added Preview/Source toggle, Reload, Copy HTML, Save `.html` (`<a download>`), Expand/Restore full-viewport overlay (`Esc` to exit), and Auto-preview toggle controls.
- Wired `JinkyCodePreviewPanel` into `src/components/jinky/JinkyServiceWorkspace.tsx`: automatically opens/updates when Jinky finishes generating previewable web code (or loads the latest stored previewable reply on mount), adds per-message `Preview app` buttons and an `Open app preview` header button, and logs live preview open/load events to the Activity panel.
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.59`) so standalone single-file HTML/CSS/JS/SVG requests without attached PanelForge workspace files instruct Jinky to output a self-contained ````html` block for the Live App Preview panel and never claim she opened an external browser tab, while keeping Phase 6 plan-before-patch guardrails intact whenever PanelForge workspace files are attached.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 and the pending GitHub upload batch. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Created: `src/components/jinky/JinkyCodePreviewPanel.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.60 — 2026-12-13 21:40 Europe/London — Dockable/Resizable Live App Preview Split Pane & Optional Server-Side Tavily Web Search

### What Changed & Why
- Upgraded `src/components/jinky/JinkyCodePreviewPanel.tsx` and `src/components/jinky/JinkyServiceWorkspace.tsx` so when Jinky finishes generating a standalone web app or HTML/CSS/JS/SVG artifact (with Auto-preview enabled), the **Live App Preview** panel automatically opens side-by-side beside the Conversation pane (instead of sitting below the fold), sends the generated app directly to it, and provides full dock/resize/close controls:
  - Dock right (side-by-side split pane with draggable vertical width splitter, 28%–68% clamped, and sticky desktop framing) or Dock bottom (full-width below the grid).
  - Drag-adjustable preview height bar (`320px`–`900px`) with iframe pointer-event suppression during drag so mouse/pointer moves never stall over the iframe.
  - Persistent layout preferences in `panelforge.jinky.preview-layout.v1` (`localStorage`), plus `Expand` / `Restore` (`Esc`), `Close` (`X`), `Open app preview`, and per-message `Preview app` buttons.
  - Avoided marking standalone HTML app responses (when no workspace files are attached) as PanelForge workspace `buildPlan` replies, removing the misleading workspace patch notice for standalone web apps.
- Integrated optional server-side **Tavily** web search configured strictly through `.env`:
  - Added `TAVILY_API_KEY=` to `.env.example` and exposed `tavilyConfigured` boolean in `/api/jinky/status` (`server.ts`, `JINKY_PROMPT_POLICY_VERSION = 'v1.6.60'`) without any browser API key UI input.
  - Added `searchTavilyWeb` in `server.ts` calling `https://api.tavily.com/search` (`search_depth: 'basic'`, `max_results: 4`, `http:`/`https:` URL validation) when `POST /api/jinky/chat` receives `webSearch: true`, forwarding results as untrusted reference context to `llama.cpp` and emitting an initial `panelforge_search` SSE metadata chunk before streamed model tokens.
  - Updated `src/components/jinky/JinkyServiceWorkspace.tsx` with a `Web search (Tavily)` toggle (visible when `tavilyConfigured` is `true`, and auto-active for `research` mode), Runtime details status row, Activity log entries (`Tavily web search requested` / `Tavily web search completed`), and clickable verified `Tavily web search sources` links under assistant responses.
- Updated `README.md` (Section 6) and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed (uses Node 22 built-in `fetch`), and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.61 — 2026-12-13 21:48 Europe/London — Close Out Phase 6 Implementation & Advance Active Work to Phase 7

### What Changed & Why
- Audited Phase 6 (`v1.6.38`–`v1.6.55`, `v1.6.57`, `v1.6.59`–`v1.6.60`) against `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, and `PHASE_DELIVERY_LOG.md`:
  - All Phase 6 implementation features (task routing, deterministic role profiles, strict review rules + symmetric execution-trace/verdict verification confirmed in `PF-007`, optional server-side Tavily web search via `.env`, standalone HTML/SVG Live App Preview split pane, localhost-only file browser with secret/binary exclusions `PF-006`, SHA-256 + `git apply --check` patch review, confirmation-gated patch apply, and allowlisted `lint`/`build` validator) are implemented and pass `tsc --noEmit` and `vite build`.
  - Per the deferred final-test-pass rule in `BUILD_ROADMAP.md` and `PHASE_DELIVERY_LOG.md`, Phases 4–6 are marked **Implementation complete; final user runtime test pass pending** (remaining checks on Windows: workspace patch round-trip, Live App Preview split/resize, live Tavily search, and `PF-008` launcher verification) while active work advances to **Phase 7 — Project decision and transfer workflow**.
- Updated `BUILD_ROADMAP.md` (refreshing stale `"external research is not connected"` wording under Phase 6, summarizing Phase 5–6 completion, and activating Phase 7 review).
- Updated `CROSS_PROJECT_TRANSFER_LEDGER.md` confirming zero `C:\Gina_AI` files were transferred, copied, or edited and no dependencies were installed across Phases 4–6.
- Updated `PHASE_DELIVERY_LOG.md` with complete Phase 6 file lists, Phase 7 active status, and `CROSS_PROJECT_TRANSFER_LEDGER.md` in the uncommitted GitHub upload batch (noting `.git` is not present inside the preview workspace container so final `git status --short --branch` verification runs on `C:\PanelForge`). No application code, dependency, or model changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.62 — 2026-12-13 22:16 Europe/London — Auto-Route News & Current-Info Queries to Tavily Web Search with Date Context

### What Changed & Why
- Updated `resolveIntent` in `src/components/jinky/JinkyServiceWorkspace.tsx` to prioritize `research` over `explanation` (`what is`) and match natural current-information queries (`latest news`, `most recent`, `who is the current/latest/most recent...`, `search the web`, `look up`, `recent news`, `current prime minister/president/version/price`, etc.) so **Auto route** triggers Tavily web search automatically when `TAVILY_API_KEY` is configured in `.env`.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so `research` requests without attached workspace files use `analyst` instead of `repository-explorer` (which otherwise states that no repository search tool is present).
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.62`) to pass the current UTC date and explicit guidance to synthesize answers from the attached live Tavily results rather than stale training memory whenever `webSearch` ran.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.63 — 2026-12-13 22:32 UTC — Normalize Imported Repository for AI Studio Node.js/npm Runtime

### What Changed & Why
- Removed unused `bun.lock` so npm is the sole package manager for the AI Studio Node.js 22 runtime.
- Added `GEMINI_API_KEY=` to `.env.example` to document the server-side Gemini API key used by `/api/gemini/bezel` in `server.ts`.
- Verified `npm install`, `tsc --noEmit`, `vite build`, and live Express + Vite server responses on port `3000` (`0.0.0.0`).
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies were added, removed, upgraded, or downloaded, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Deleted: `bun.lock`
- Modified: `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.64 — 2026-12-13 22:35 UTC — Fix Vite Middleware WebSocket Port 24678 Connection Error

### What Changed & Why
- Diagnosed runtime browser error `createWebSocketModuleRunnerTransport/connect` in `@vite/client`: Vite 8 `createViteServer` in `middlewareMode: true` fell back to standalone WebSocket port `24678` because `server.ws.server` was unset and `DISABLE_HMR` was not defined in the preview container environment.
- Updated `server.ts` to create an explicit `http.Server` (`http.createServer(app)`), bind Vite's `server.ws.server` to `httpServer` (avoiding standalone port `24678`), and disable HMR + file watching (`hmr: false`, `watch: null`) when `DISABLE_HMR === 'true'` or running in Cloud Run / AI Studio (`K_SERVICE` / `APPLET_ID`).
- Verified `npm run lint`, `npm run build`, dev server restart, and `/@vite/client` output (`const hmrPort = null`). No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.65 — 2026-12-13 22:41 UTC — Normalize Tavily API Key Resolution and 401 Diagnostics

### What Changed & Why
- Diagnosed the screenshot's HTTP 401 `Unauthorized: missing or invalid API key` error during Tavily web search: `.env` had a non-empty `TAVILY_API_KEY` value that Tavily rejected (common causes include copying a Tavily MCP URL with `tavilyApiKey=`, including `Bearer ` or quotes/whitespace, copying a masked `****` preview, or editing `.env` without restarting).
- Added `normalizeTavilyApiKey` and `resolveTavilyApiKey` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.65`) to read `.env` dynamically via `dotenv.parse` (with `process.env.TAVILY_API_KEY` fallback), strip accidental `TAVILY_API_KEY=`, quotes, and `Bearer ` prefixes, extract `tavilyApiKey=` from pasted Tavily MCP URLs, reject masked/placeholder strings, and surface clear actionable diagnostics when a key lacks `tvly-` or fails with HTTP 401.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.66 — 2026-12-13 22:55 UTC — Improve Tavily Search Recency, Depth & Temporal Grounding for Qwen

### What Changed & Why
- Diagnosed from the user's screenshot why `"who is the latest up prime minister"` returned an outdated 2024 result (`Keir Starmer` instead of `Andy Burnham`, who became UK Prime Minister in July 2026):
  1. `searchTavilyWeb` used `search_depth: 'basic'`, `max_results: 4`, `include_answer: false`, and no `include_published_date`, allowing older 2024 `"The Latest..."` articles and stale quiz pages to rank in the top 4 results.
  2. Time-sensitive queries without a year lacked the current year (`2026`), and `qwen2.5-coder-7b-instruct` (pre-2025 cutoff) fell back to older 2024 facts.
- Updated `searchTavilyWeb` and `buildTavilySearchQuery` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.66`) to anchor recency queries with the current UTC year when no year is specified, request `search_depth: 'advanced'`, `max_results: 6`, `include_answer: true`, and `include_published_date: true`, and pass Tavily's synthesized `answer` plus `publishedDate` metadata to Qwen.
- Updated `getJinkySystemPrompt` and the `/api/jinky/chat` Tavily context message to explicitly instruct Qwen that its pre-2025 training memory is outdated and to prioritize the newest current-year facts and `publishedDate` sources.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.67 — 2026-12-13 23:10 UTC — Switch Primary FPS Telemetry to RTSS Shared Memory & Fix PresentMon 2.6.1 FrameTime Parsing

### What Changed & Why
- Diagnosed the root cause of `PF-003` (`PresentMon-2.6.1-x64.exe` timing out with zero frame samples): `server.ts` launched PresentMon 2.6.1 without `--v1_metrics`, so PresentMon output v2 CSV columns with `FrameTime` instead of `MsBetweenDisplayChange` / `MsBetweenPresents`, causing every frame row to evaluate to `NaN` and be dropped.
- Per user request, switched PanelForge's default live FPS & Frame Time source to **RTSS Shared Memory (`RTSSSharedMemoryV2`)** using a persistent read-only Windows PowerShell/.NET `MemoryMappedFile` reader in `server.ts`:
  - Reads `RTSSSharedMemoryV2` (`dwSignature == 0x53535452`), `dwVersion`, `dwAppEntrySize`, `dwAppArrOffset`, `dwAppArrSize`, `dwProcessID`, `szName`, `dwFlags`, `dwTime0`, `dwTime1`, `dwFrames`, and `dwFrameTime`, plus foreground window PID via `GetForegroundWindow` / `GetWindowThreadProcessId`.
  - Tracks per-PID `(dwTime0, dwTime1, dwFrames, dwFrameTime)` mutations with a 3.5-second freshness window so paused or stopped applications cleanly revert to `Unavailable` rather than freezing stale values.
  - Supports auto-following the active rendering 3D application (staying locked if alt-tabbed to PanelForge) or selecting a specific hooked PID, and degrades gracefully on non-Windows hosts (e.g. AI Studio preview container).
- Fixed PresentMon 2.6.1 CSV parsing in `server.ts` to read `FrameTime` alongside `MsBetweenDisplayChange` / `MsBetweenPresents`, and retained PresentMon (ETW) as a selectable fallback source via `GET /api/telemetry/fps/status` and `POST /api/telemetry/fps/provider`.
- Updated `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`.
- No npm dependency, downloaded binary, or `C:\Gina_AI` file changed or transferred (`RTSS` is read natively from user-installed Windows shared memory when running). Windows runtime validation with RTSS/game remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.68 — 2026-12-13 23:25 UTC — Fix RTSSSharedMemoryV2 `dwSignature` (`0x52545353`) & Add Hex/DEAD Diagnostics

### What Changed & Why
- Diagnosed from the user's Windows `v1.6.67` screenshot (`o RTSS not detected`, `"RTSS shared memory is not active yet."`): `MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2")` and `view.Capacity >= 36` succeeded on Windows, but `sig != 0x53535452u` rejected the header. In MSVC `RTSSSharedMemory.h`, `'RTSS'` evaluates to `0x52545353` (little-endian bytes `53 53 54 52`), so `.NET` `view.ReadUInt32(0)` returns `0x52545353u` rather than `0x53535452u`.
- Updated `PanelForgeRtssReader` in `server.ts`:
  - Matched `dwSignature == 0x52545353u` (`'RTSS'`).
  - Added explicit handling for `0x0000DEADu` (RTSS stopped while another monitor still holds `RTSSSharedMemoryV2` open) and included the exact `0x{sig:X8}` hex signature in any mismatch error message, plus explicit header layout bounds reporting (`appEntrySize`, `appArrOffset`).
  - Increased the first-read timeout for a newly spawned PowerShell worker (`6500ms` during the first 8s for `Add-Type` C# compilation, `3000ms` thereafter) and made `(dwTime1 - dwTime0)` unsigned 32-bit rollover safe.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external binaries changed; Windows runtime validation with RTSS/game remains pending user re-test on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.69 — 2026-12-13 23:35 UTC — Fix RTSS C# Escaping Regression in `server.ts` (`String.raw` + `@' '@`)

### What Changed & Why
- Diagnosed why `v1.6.68` remained broken on Windows: line 247 of `server.ts` inside `RTSS_READER_POWERSHELL_SCRIPT` had `"{\"running\":false,..."` (one backslash instead of two in a JS template literal), which turned into `"{"running":false,..."` in the C# source passed to `Add-Type` and broke PowerShell C# compilation on startup.
- Rewrote `RTSS_READER_POWERSHELL_SCRIPT` in `server.ts` using `String.raw` and a single-quoted PowerShell here-string (`@' ... '@`) so all C# backslashes and escaped JSON quotes are literal without template-literal double-escaping or PowerShell string expansion.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external models changed; Windows runtime validation remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.70 — 2026-12-14 07:50 UTC — Add Jinky Multi-GGUF Model Selector & Qwen3 Support

### What Changed & Why
- Prepared Jinky for running additional local `.gguf` models alongside `qwen2.5-coder-7b-instruct-q5_k_m.gguf` (including user-downloaded `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`):
  1. `server.ts`:
     - Added `listJinkyModels()` scanning `JINKY_MODELS_DIR` (defaulting to the folder containing `JINKY_MODEL_PATH`, e.g., `C:\Gina_AI\models\llm`) for valid `.gguf` files (`>= 1 MB`) while excluding incomplete/dot files, and returning exact file sizes and aliases.
     - Updated `probeJinkyApi()` so any loaded `/v1/models` ID is accepted instead of restricting readiness to `qwen2.5-coder`.
     - Added `POST /api/jinky/model` (local-only, validated strictly against discovered `.gguf` paths, requiring Jinky to be stopped before switching) and updated `POST /api/jinky/start` to launch `llama-server.exe` with the selected `.gguf` and dynamic `--alias`.
     - Updated `POST /api/jinky/chat` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.70`) to forward the active model ID reported by `/v1/models`, pass Qwen3 `chat_template_kwargs.enable_thinking` + `/no_think` when Qwen3 thinking is disabled, and stream `delta.reasoning_content` alongside `delta.content`.
  2. `src/components/jinky/JinkyServiceWorkspace.tsx`:
     - Added a GGUF model dropdown in the Service status card (showing discovered `.gguf` filenames and GiB sizes), dynamic measured size in the profile note, a `Qwen3 thinking (<think>)` prompt-bar toggle when a Qwen3 model is active, and collapsible display for real streamed `reasoning_content`.
  3. `.env.example`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`:
     - Documented optional `JINKY_MODELS_DIR=` and recorded the user-initiated `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` download in the dependency inventory. No npm dependency was added or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.71 — 2026-12-14 08:30 UTC — Collapsible Inline `<think>` Parsing, Host PC Clock Context & Non-Coder Qwen3 Prompt Refinement

### What Changed & Why
- Recorded user runtime confirmation of **PF-003 (Phase 2 RTSS FPS & frame-time provider)** on Windows (`C:\PanelForge` running `v1.6.69`, user confirmed `"ok rtss is working."`) in `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, and `PHASE_DELIVERY_LOG.md`.
- Diagnosed two UX and system-prompt issues from the user's Windows screenshot testing `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` (`v1.6.70`, streaming at ~19.52 tok/s):
  1. `llama-server.exe` emitted `<think>...</think>` inline inside `delta.content` instead of `delta.reasoning_content`, causing raw `<think>` reasoning to print in the main answer bubble and triggering the `"ask one concise clarification"` coder-analyst prompt on `"what's the time"`.
  2. `getJinkySystemPrompt()` only passed a UTC date during Tavily web searches and did not pass the local host PC's clock/timezone, causing Jinky to refuse local date/time questions.
- Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.71`):
  - Added live request-time host PC local date/time and timezone context (`Host PC clock at request time: ...`) via `new Date()` / `Intl.DateTimeFormat().resolvedOptions().timeZone` so time/date questions answer directly from real local server time.
  - Added `isGeneralNonCoder` prompt routing in `POST /api/jinky/chat` when using a non-coder GGUF (such as `Huihui-Qwen3-8B-abliterated-v2`) with no attached workspace files and non-build/non-plan analyst questions, omitting `JINKY_CODING_REVIEW_RULES` and forced clarification prompts while keeping untruthful-claims and untrusted-data guardrails intact.
- Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:
  - Added `splitThinkTags(rawContent, externalReasoning)` to extract both closed `<think>...</think>` blocks and in-progress open `<think>...` streams from `content` into collapsible `<details>Model thinking output (...)</details>` (alongside `delta.reasoning_content`), keep **Copy** clean, and show `"Thinking…"` while `<think>` is streaming.
- Updated `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency, downloaded model, or `C:\Gina_AI` transfer changed.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.72 — 2026-12-14 08:55 UTC — Gemma 4 E4B GGUF Tracking, `mmproj` Exclusion & Thought-Channel Parsing

### What Changed & Why
- Recorded the user-initiated download of `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` in `DEPENDENCIES_AND_DOWNLOADS.md` (and clarified that Gemma 4 E4B is a multimodal text/vision/audio **understanding** LLM producing text output, whereas image generation in PanelForge uses **PanelForge Render Studio** / **SD WebUI Forge**).
- Updated `listJinkyModels()` in `server.ts` to skip companion `mmproj*.gguf` multimodal projector files when scanning `JINKY_MODELS_DIR` so projector files cannot appear as standalone chat models in the UI dropdown.
- Updated `splitThinkTags()` in `src/components/jinky/JinkyServiceWorkspace.tsx` to extract Gemma 4 `<|channel>thought ... <channel|>` blocks (both closed and live-streaming open blocks) into collapsible **Model thinking output** alongside `<think>...</think>` and `delta.reasoning_content`.
- Updated `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency or `C:\Gina_AI` transfer changed; PanelForge did not initiate any download.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.73 — 2026-12-14 11:20 UTC — Isolated Slash-Command Scraper, Zero-Slowdown Cheat Sheet & Dependency Rule Update

### What Changed & Why
- **Updated `AGENTS.md` package rule:** Retired the blanket restriction against installing new npm packages while preserving the rule that `C:\Gina_AI` files, `.gguf` models, and `llama-server.exe` stay strictly untouched in place and any newly installed npm packages are logged in `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Inspected `C:\Gina_AI` dependency manifest & installed `playwright-core` (`^1.66.0` / `1.66.0`):** Verified via `CROSS_PROJECT_TRANSFER_LEDGER.md` that `C:\Gina_AI` has no `playwright`, `playwright-core`, `puppeteer`, or `cheerio` installed. Installed `playwright-core` cleanly in `package.json` without downloading a duplicate Chromium browser binary, targeting the host PC's existing `msedge.exe` / `chrome.exe`.
- **Created `scraper.ts`:** Implemented an isolated modular slash-command scraper with typed `SCRAPE_COMMANDS` registry, SSRF DNS/IP blocking (`localhost`, private/loopback/link-local IPv4 & IPv6), `12000ms` navigation timeout, blocked image/font/media requests, `3000ms` live-request cooldown, 5-minute LRU cache (max 20 entries), CAPTCHA/anti-bot detection, and hard `2500`-character `<untrusted_web_context>` capping for 8 commands:
  - Deals: `/deals` (eBay UK ending soonest `_sop=1`, landed GBP total, sponsored exclusion, `--max`, `--zero-bids`, `--auction`, top 10), `/sold` (eBay UK sold/completed stats: average, median, lowest, highest GBP + recent sold listings), `/compare` (sequential 2–3 URL product comparison table via JSON-LD + body text fallback).
  - Extract: `/scrape` (`schema.org` JSON-LD first + clean body text), `/table` (HTML `<table>` to Markdown conversion).
  - Coding: `/docs` (strips nav/sidebars/cookies while keeping code blocks), `/releases` (native `fetch()` on GitHub `releases.atom` with zero API key needed).
  - Utils: `/help-scrape` (alias `/?`), formatted cheat sheet optionally filtered by category.
- **Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.73`):**
  - Left `getJinkySystemPrompt()` 100% untouched so normal chat, coder, and Tavily prompts receive zero scraping bloat.
  - Added `GET /api/scrape-commands` returning `SCRAPE_COMMANDS` metadata (`command`, `aliases`, `category`, `syntax`, `description`, `example`).
  - Added exact leading-token matching (`matchScrapeCommand`) in `POST /api/jinky/chat`: intercepts `/help-scrape` and `/?` directly using **0 LLM tokens** before calling `llama-server.exe`; routes active scrape commands with `enable_thinking: false` / `/no_think` and `temperature: 0.15`; passes non-matching `/...` paths (such as `/var/log/syslog` or `/api/users`) straight through to Jinky untouched; and closes any shared headless browser on server shutdown.
- **Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:**
  - Fetched `/api/scrape-commands`, added smart `/` slash autocomplete popover (arrow keys, `Tab`/`Enter` insert, immediate dismiss on `Esc`, whitespace, or second `/` like `/api/...`), added a compact `Commands` toggle button revealing a grouped reference card with 1-click example insertion, allowed 0-token `/help-scrape` / `/?` submission even when Jinky's LLM is stopped, and logged authentic scrape/cache events in Activity.
- Verification: `tsc --noEmit` and `vite build` run at closeout; live Windows Edge/Chrome execution and Jinky slash-command runs remain pending Windows runtime testing.

### Affected Files
- Created: `scraper.ts`
- Modified: `AGENTS.md`, `package.json`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.74 — 2026-12-14 11:35 UTC — Fix `Start-PanelForge.bat` Package Check & Lazy-Load `playwright-core`

### What Changed & Why
- **Diagnosed `PF-009` (`ERR_MODULE_NOT_FOUND: Cannot find package 'playwright-core'`):** After pulling `v1.6.73` onto `C:\PanelForge`, `Start-PanelForge.bat` checked only whether `node_modules\tsx\package.json` existed, printed `[1/4] Node dependencies verified.`, skipped `npm install`, and failed when `server.ts` statically imported `scraper.ts` / `'playwright-core'`.
- **Updated `Start-PanelForge.bat`:** Replaced the `tsx`-only check with linear `goto :install_deps` checks verifying `node_modules\tsx\package.json`, `node_modules\playwright-core\package.json`, and every package declared in `package.json` (`dependencies` and `devDependencies`) via `node -e`, automatically running `npm install` (with `--legacy-peer-deps` fallback) whenever any new dependency is missing. Preserved linear `goto :label` CMD control flow with zero multi-line `if (...)` / `else (...)` blocks.
- **Updated `Install-PanelForge.bat`:** Added `node_modules\playwright-core\package.json` to the `[6/7]` strict pre-launch verification step.
- **Updated `scraper.ts`:** Switched `playwright-core` to type-only top-level imports (`import type { Browser, Page } from 'playwright-core'`) and lazy-loaded `await import('playwright-core')` inside `getSharedBrowser()` with a clear remediation error so PanelForge server startup (telemetry, RTSS FPS, SD WebUI Forge, and Jinky) never aborts if `node_modules` has not yet installed `playwright-core`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred (`playwright-core` was already declared and recorded in `v1.6.73`), so `DEPENDENCIES_AND_DOWNLOADS.md` was left unchanged per `AGENTS.md`.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `Start-PanelForge.bat` re-test logged as pending in `PROJECT_ISSUES_AND_FIXES.md` (`PF-009`).

### Affected Files
- Modified: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `scraper.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.75 — 2026-12-14 21:00 UTC — Roadmap Planning Update: Undecided Phases 9–15 & Suggestions S1–S6

### What Changed & Why
- Updated `BUILD_ROADMAP.md` ahead of code implementation so every proposed update and optional suggestion can be reviewed, clarified, and approved phase by phase before touching application code:
  - **Phase 9 (Undecided):** Fix real context usage & KV cache reporting (`llama-server.exe` `/slots`/`/props` + measured `prompt_tokens + completion_tokens` against `n_ctx`).
  - **Phase 10 (Undecided):** AI token/context savings & agent improvements (rolling turn window, slimmer task-scoped system prompts, targeted line-range / plain-text file attachments, response-length guard, and model-aware routing).
  - **Phase 11 (Undecided):** Live action feed & per-turn `Action history` summary matching the user's attached reference layouts while staying 100% bound to real server/client events.
  - **Phase 12 (Undecided):** Unified Debug Log console & one-click redacted support bundle export.
  - **Phase 13 (Undecided):** In-app offline Help Files drawer & mouseover info tooltips across Jinky, PC Bridge, Sensors, Designer, and Render Studio.
  - **Phase 14 (Undecided):** Bezels, frames & trim expansion (corner brackets, hex bezels, riveted plates, split header trim bars, double-rim LED frames, fine trim controls, and Vector Studio frame shapes).
  - **Phase 15 (Undecided):** Designer updates & expanded presets (more LCD resolutions, multi-widget telemetry pods, visual style presets, starter layouts, and align/distribute helpers).
  - **Suggestions S1–S6 (Undecided):** Full workspace `.panelforge.json` export/import (`S1`), live sensor threshold alerts (`S2`), Jinky launch profile & Gemma 4 `--mmproj` vision switcher (`S3`), multi-page Display Window cycling (`S4`), local `/lhm`/`/fps`/`/forge` slash commands (`S5`), and Render Studio-to-Designer cutout bridge (`S6`).
- Zero application code files were changed; no dependency or transfer changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.76 — 2026-12-14 21:20 UTC — Lock Roadmap Phases 8–16 & Implement Phase 9 Real Context Usage Telemetry

### What Changed & Why
- **Locked `BUILD_ROADMAP.md` decisions after phased discussion:**
  - Marked **Phase 8** (`Dedicated provider for sensors absent from LHM`) as **Maybe later**.
  - Marked **Phases 9–15** and **Suggestions S1–S6 (Phase 16)** as **Yes** (`Approved`), incorporating user design rules: zero duplicate logs, auto-scrolling live feed with live collapse/uncollapse, fixed bottom-docked clearable Debug Log with error-only copy, master `PROJECT_FEATURE_CATALOG.md` reference file, collapsible Designer Add-Widget categories, custom Bezel/Frame/Panel image upload + 1-click preset image swap, `VRAM Used` / `VRAM Free` quick adds defaulting to GB (`MB` toggle), and full LHM preset linkage audit.
- **Implemented Phase 9 (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `probeJinkyContextTelemetry()` in `server.ts` querying `llama-server.exe`'s `/slots` and `/props` endpoints during `GET /api/jinky/status` to read real allocated `n_ctx`, active/cached `n_past` tokens, and slot processing state without guessing.
  - Added passive SSE stream `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`) and `timings` (`prompt_n`, `predicted_n`) capture (`jinkyLastUsage`) in `POST /api/jinky/chat`, resetting cleanly on model stop, start, exit, or switch.
  - Updated `JinkyServiceWorkspace.tsx` to display real `used / n_ctx (%)` context occupancy in both the per-turn metrics strip and the **Runtime details** card (`live slot` vs `last turn` vs `Unavailable`), add amber (`>= 80%`) and red (`>= 92%`) context-pressure warning badges, and refresh `/api/jinky/status` automatically after each reply completes or stops.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `llama-server.exe` runtime verification logged as pending.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.77 — 2026-12-14 22:05 UTC — Phase 10: AI Token/Context Savings & Agent Improvements

### What Changed & Why
- **Targeted line-range slicing & plain-text file/web context (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `readJinkyWorkspaceFile()` and `POST /api/jinky/workspace/read` to accept optional `startLine` and `endLine` bounds, returning `sliced`, `totalLines`, and `lineRange` alongside the full file's `sha256`. Kept complete non-sliced file enforcement strictly active whenever unified diff patching (`patchRequested === true` or `Prepare patch`) is used.
  - Replaced JSON-escaped `JSON.stringify(workspaceContext)` and `JSON.stringify(webSearch)` payloads in `POST /api/jinky/chat` with compact plain-text headers (`=== File: <path> (lines X-Y of Z) ===`) and numbered Tavily result blocks to reduce formatting token waste.
  - Added a collapsible `Optional line range slice` toggle (`From line` / `To line`) inside **Project file context**, plus `(lines X–Y/Z)` tags and a 1-click `Load full file` action on sliced attachments.
- **Smart history trimming, verbose stripping & pre-send budget guard:**
  - Added an inline history window cap (`Last 4`, `Last 6` [default], `Last 12`, `All`) visible only when `Include chat history` is enabled, plus automatic stripping of `<think>`, `<|channel>thought`, and old `<untrusted_web_context>` blocks from prior turns in both the client conversation builder and `server.ts`.
  - Added a factual character-size payload guard banner in the prompt bar appearing only when prompt + history + attachments approach the active context capacity.
- **Slimmer task-scoped system prompts, reply-length control, model routing & diff retry (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`):**
  - Omitted the verbose `JINKY_CODING_REVIEW_RULES` block on simple non-code Q&A/explanation/research prompts with no attached files while preserving full `PF-007` review rules whenever files are attached, coding/build/review prompts are detected, or `verifier-reviewer` runs.
  - Added a compact `Reply` length control (`Auto length`, `Concise (cap 450 tok)`, `Detailed`), auto-disable of Qwen3 thinking when preparing a patch, a non-blocking coder-GGUF recommendation hint when preparing patches on a non-coder model, and a 1-click **"Ask Jinky to fix diff formatting"** recovery action when `git apply --check` rejects a draft.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), and local `/api/jinky/status` + `/api/jinky/workspace/read` line-range smoke tests passed after restart; Windows `llama-server.exe` runtime verification remains pending.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.78 — 2026-12-14 22:25 UTC — Phase 17: Local Offline Voice Chat Python Script (`Ollama + Whisper + Kokoro`)

### What Changed & Why
- **Added Phase 17 (`tools/ollama_voice_chat.py`) to `BUILD_ROADMAP.md`:**
  - Created a self-contained, single-file Python voice-chat client targeting local Ollama model `hf.co/bartowski/mlabonne_Qwen3-8B-abliterated-GGUF:Q4_K_M` (`http://localhost:11434/api/chat`, `num_ctx: 4096`) on an 8 GB VRAM / 32 GB RAM PC so 100% of VRAM remains reserved for the LLM.
  - **Input mode toggle (`USE_MIC = False`):** Uses standard `input()` when `False`, or `sounddevice` 16 kHz mono capture with automatic RMS speech/silence detection (`1.4s` silence cutoff) and CPU `faster-whisper` (`base`, `compute_type="int8"`, zero VRAM) when `True`.
  - **Sentence-by-sentence streaming & parallel CPU TTS:** Streams NDJSON tokens from Ollama (with Qwen3 `<think>` filtering and a voice-friendly system prompt enforcing short spoken sentences without markdown lists or emojis), flushes each completed sentence (`.`, `!`, `?`, or newline) into a thread-safe `queue.Queue`, strips stray markdown (`*`, `#`, `` ` ``) and emojis via `clean_for_speech()`, and speaks sentences sequentially on a dedicated `kokoro-onnx` CPU worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`) via `sounddevice` while Ollama continues generating in parallel.
  - **100% offline setup documentation:** Embedded exact `pip install` commands, `curl.exe` download URLs for `kokoro-v1.0.onnx` and `voices-v1.0.bin`, and Whisper `base` offline pre-cache steps in the script header and `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Dependencies:** Recorded `faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and external Kokoro ONNX v1.0 release assets in `DEPENDENCIES_AND_DOWNLOADS.md` as **declared setup instructions only** (not installed or downloaded by PanelForge; `package.json`, `forge-webui\venv`, and `C:\Gina_AI` remain untouched).
- **Verification:** `python3 -m py_compile tools/ollama_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) passed; live Windows voice/TTS execution remains pending user setup of local Ollama and Python packages.

### Affected Files
- Created: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.79 — 2026-12-14 22:35 UTC — Phase 17: Switch Offline Voice Chat Script from Ollama to Jinky (`llama-server.exe`)

### What Changed & Why
- **Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py`:**
  - User clarified their local setup uses PanelForge's Jinky `llama-server.exe` (`C:\Gina_AI\tools\llama.cpp\llama-server.exe`, `http://127.0.0.1:8080`) and existing local GGUFs (`Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, `qwen2.5-coder-7b-instruct-q5_k_m.gguf`) rather than Ollama.
  - Updated streaming to OpenAI-compatible SSE (`POST http://127.0.0.1:8080/v1/chat/completions`, auto-detecting the active model via `/v1/models`), added optional `AUTO_START_LLAMA_SERVER = False` launcher matching PanelForge (`ctx=4096, ngl=28, threads=6`), disabled Qwen3 thinking via `chat_template_kwargs` + `/no_think`, and expanded `ThoughtTagFilter` to drop both `<think>...</think>` and Gemma 4 `<|channel>thought...<channel|>` reasoning blocks before sentence queuing.
  - Preserved `USE_MIC = False` top toggle (`input()` vs `sounddevice` 16 kHz RMS silence detection + CPU `faster-whisper` `base`/`int8` with 0 VRAM), sentence-by-sentence queue splitting (`., !, ?, \n` without breaking decimals), dedicated CPU `kokoro-onnx` TTS worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`), `clean_for_speech()` markdown/emoji stripping, and offline setup instructions.
- **Dependencies:** Updated `DEPENDENCIES_AND_DOWNLOADS.md` to reference `tools/jinky_voice_chat.py` and existing `C:\Gina_AI` GGUF models; no new package or model was installed or downloaded (`faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and Kokoro ONNX v1.0 release assets remain declared setup instructions only).
- **Verification:** `python3 -m py_compile tools/jinky_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after changes; Windows `llama-server.exe` + Whisper + Kokoro audio execution remains pending user setup.

### Affected Files
- Created: `tools/jinky_voice_chat.py`
- Deleted: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.80 — 2026-12-14 23:10 UTC — Phase 11: Live Action Feed & Per-Turn Action History

### What Changed & Why
- **Single unified auto-scrolling Live Action Feed (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched session `activity` from reverse-prepended top-down items to a single chronological auto-scrolling **Live Action Feed** (`activityScrollRef`, pausing auto-scroll when the user scrolls up and revealing a `Jump to latest event` control) so both Conversation and the Live Action Feed stay visible and auto-scrolling without duplicated log mirrors.
  - Added **live Collapse / Expand** (`activityCollapsed`) usable at any point during or after a turn, plus an optional `Auto-collapse` toggle (collapsing cleanly to a 1-line summary bar on completion and auto-reopening on the next turn when enabled).
  - Added expandable grouped feed items (`Read N files`, `Searched web (N sources)`, `Ran /command`, `Checked diff cleanly`, `Edited N files`, `Validated npm run lint/build`) and a dismissible/collapsible **Build step checklist** (`Route & specialist role`, `Attach source files`, `Generate unified diff / reply`, `Check diff`, `Apply approved patch`, `Validate lint / build`) updated strictly from real execution transitions.
- **Measured `Worked for X.Xs` / conditional `Thought for X.Xs` timers & compact per-turn `Action history` cards:**
  - Added live `100ms` `performance.now()` elapsed timers during active turns and persisted final `actionSummary` (`workedMs`, and `thoughtMs` **only** when real `reasoning_content` or `<think>` / `<|channel>thought` tokens streamed—never fabricated).
  - Added a live collapsible status strip inside the streaming assistant turn (`Worked for X.Xs`, optional `Thought for X.Xs`, active step label) and a compact collapsible **`Action history`** summary bar on completed assistant turns (`Read N files >`, `Searched web >`, `Ran /command >`, `Checked diff >`, `Edited N files >`, `Built / Linted >`) that expands on click to show exact changed files, diff status, and validation exit results.
- **No dependency changed:** No npm package, Python package, model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows `llama-server.exe` streaming/patch runtime verification remains pending.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.81 — 2026-12-14 23:40 UTC — Phase 12: Unified Debug Log Bar, Redacted Support Export & Default Transparent Backgrounds

### What Changed & Why
- **Redacted Backend Ring Buffer & Capped Disk Logging (`server.ts`):**
  - Added a 200-entry redacted ring buffer + serialized append-only persistence to git-ignored `logs/panelforge-debug.log` (capped at 512 KB, trimming oldest lines automatically on overflow and loading recent redacted entries cleanly at boot).
  - Added `redactSensitiveText()` and `redactObjectStrings()` scrubbing `TAVILY_API_KEY`, `GEMINI_API_KEY`, `tvly-*`, `AIza*`, `sk-*`, GitHub tokens, Bearer headers, and sensitive query/assignment secrets before storing or exporting logs.
  - Instrumented state-transition and error logging (without 500ms poll spam) across `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and `Server`.
  - Added local-only endpoints: `GET /api/debug/logs`, `POST /api/debug/client-error`, `POST /api/debug/clear`, and `GET /api/debug/support-bundle`.
- **Fixed Bottom-Docked Unified Debug Log Bar (`src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `src/App.tsx`):**
  - Wrapped workspace views in a `flex-1 min-h-0` viewport container and pinned `DebugLogBar` to the bottom across all workspace tabs and page scrolls.
  - Collapsed 1-line footer shows truthful error/warning/total counts and the latest real event; expanded drag-resizable drawer includes subsystem dropdown, severity segmented filter (`All/Info/Warn/Error`), message search, `Auto-scroll` + `Jump to latest`, `Refresh`, `Copy Errors Only`, `Clear`, and redacted `Export Support Bundle`.
  - Added global `window` `'error'` and `'unhandledrejection'` listeners in `src/App.tsx` forwarding redacted client errors into `DebugLogBar` and `/api/debug/client-error`.
- **Transparent Backgrounds On By Default (`DesignerWorkspace.tsx`, `App.tsx`, `GaugeLibraryWorkspace.tsx`, `gaugeMatrix.ts`, `vectorBezelEngine.ts`, `VectorTextureStudioWorkspace.tsx`):**
  - Defaulted Designer's `Transparent backgrounds` option (`newWidgetsTransparent`) to `true` and new custom templates in `App.tsx` to `backgroundColor: 'transparent'`.
  - Defaulted Gauge Matrix Studio (`matrixConfig.backgroundMode` and all 100 `ALL_100_MATRIX_CONFIGS` presets) to `'transparent'`.
  - Added `transparentInner: true` default + checkerboard preview in Vector Bezel Studio so new vector bezels also have transparent dial centers by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`
- Modified: `server.ts`, `src/App.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.82 — 2026-12-14 23:55 UTC — Phase 13: Feature Catalog, Offline Help Drawer & Mouseover Info Tooltips

### What Changed & Why
- **Master Feature & Command Reference (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Created `PROJECT_FEATURE_CATALOG.md` containing structured reference tables covering every workspace, Designer widget/bezel/frame element, sensor category, Jinky task intent and specialist role profile, `scraper.ts` slash command, local Express API route, Windows script/tool, and common troubleshooting playbook (with **What it is**, **What it does**, **How to use it**, and **Examples**).
  - Created synced structured data in `src/data/featureCatalog.ts` so in-app help runs completely offline using 0 AI tokens.
- **Closable In-App Help Drawer (`src/components/help/HelpDrawer.tsx`, `src/App.tsx`):**
  - Added a `? Help` trigger in the top navigation bar opening a slide-over searchable drawer with section filter tabs (`Workspaces`, `Widgets & Bezels`, `Sensor Categories`, `Jinky Modes & Roles`, `Slash Commands`, `API Routes`, `Scripts & Tools`, `Troubleshooting`) and `Esc` dismissal.
- **Accessible Mouseover & Keyboard-Focus Info Tooltips (`src/components/help/InfoTooltip.tsx`):**
  - Added fixed-position viewport-clamped `?` tooltips (200 ms hover delay, keyboard focusable, `Esc` dismiss, unaffected by `overflow-hidden` containers) onto non-obvious controls across `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `DesignerWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, and `JinkyServiceWorkspace.tsx`. Also synced `GaugeLibraryWorkspace.tsx` background selector fallback to `'transparent'`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/InfoTooltip.tsx`, `src/components/help/HelpDrawer.tsx`
- Modified: `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.83 — 2026-12-15 00:05 UTC — Phase 14: Bezels, Frames & Trim Update + Custom Image Upload & Swap

### What Changed & Why
- **5 Native Structural Frames & Context Trim Inspector (`src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Extended `PanelBoxStyle` with `corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, and `double_rim_led`, and added optional trim properties (`frameChamferPx`, `frameFasteners`, `frameShowAccentLine`) on `PanelWidget`.
  - Rendered all 5 new native frames procedurally in `WidgetRenderer.tsx` with transparent interior default support (`backgroundColor === 'transparent'`), configurable corner bolts/rivets, adjustable chamfer/arm sizing, and specular accent lines.
  - Added context-only collapsible **Trim & Fasteners** inspector controls (`Chamfer / Arm`, `Corner Fasteners`, `Accent trim highlight`, `Transparent Interior` toggle) visible strictly when a `panel_box` is selected.
- **Collapsible Designer `Add Widgets` Sections, Custom Asset Uploader & 1-Click Image Swap (`src/components/designer/DesignerWorkspace.tsx`):**
  - Organized `Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, and `Uploaded Assets` into crisp collapsible `<details>` sections so the toolbox remains clean and scannable.
  - Added `Uploaded Assets` uploaders (`+ Bezel`, `+ Frame`, `+ Decal`) with optional edge alpha cutout on upload and session/local asset library placement.
  - Added 1-click **"Replace / Swap Image (Keep Layout)"** (`image` widgets) and **"Replace Plate Image (Keep Widgets)"** (template backgrounds) preserving X, Y, width, height, opacity, and zIndex.
- **Vector Bezel Studio Silhouette Expansion (`src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `server.ts`):**
  - Added `bezelShape` (`circular`, `rect-chamfer`, `rounded-hud`, `octagonal`) across SVG generation, 2D DXF contour export, interactive Bezel Customiser controls, and `/api/gemini/bezel` JSON schema output while keeping `transparentInner: true` on by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed cleanly; live Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `server.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.84 — 2026-12-15 00:25 UTC — Phase 15: Designer Telemetry Pods, Screen Presets, `VRAM Used/Free` & LHM Linkage Audit

### What Changed & Why
- **`VRAM Used` & `VRAM Free` Sensors + Per-Widget Unit Switcher (`src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/storage.ts`):**
  - Added built-in `gpu.vram_used` (`GPU Memory Used`, unit `GB`) and `gpu.vram_free` (`GPU Memory Free`, unit `GB`) telemetry definitions mapped to LHM's `GPU Memory Used` / `GPU Memory Free` labels, plus automatic `MB -> GB` conversion (`divide by 1024`) when LHM reports megabytes.
  - Added `vramUnit?: 'GB' | 'MB'` on `PanelWidget` alongside a per-widget `GB / MB` toggle in Designer so users can inspect VRAM in GB by default or flip any individual widget to MB.
- **Full LHM Preset Sensor Linkage Audit (`src/engine/telemetryEngine.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Audited all built-in fallback label arrays and storage bridge defaults (`cpu.package_temp` with `CPU Package`/`Core (Tctl/Tdie)`/`Core Max`, `cpu.clock`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`), added `gpu.vram_used` / `gpu.vram_free` under **Named Sensor Quick Adds (`RIGHT · GPU`)**, and aligned quick-add bindings so presets link automatically without guessing.
- **Screen Presets, Starter Templates, Telemetry Pods, Themes & Align Helpers (`src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Added `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` canvas presets plus transparent-interior starter templates **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)**.
  - Added collapsible **Telemetry Pods** (`CPU Cluster`, `GPU + VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), 4 1-click **Visual Themes** (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono* preserving transparent interiors), and compact **Align / Distribute** multi-selection helpers.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live Windows LHM runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.85 — 2026-12-15 00:45 UTC — Phase 16: Workspace Backup, Live Threshold Alerts, Launch Profiles, Display Auto-Cycle, Telemetry Slash Probes & Cutout Bridge

### What Changed & Why
- **S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`) (`src/utils/storage.ts`, `src/components/designer/DesignerWorkspace.tsx`, `src/App.tsx`):**
  - Added `buildWorkspaceBundle` and `parseWorkspaceBundle` in `storage.ts` serializing user templates, custom gauge packs, uploaded fonts, active Google Font IDs, PC Bridge settings, Sensor Threshold Alert Rules, and uploaded design assets.
  - Added **Backup Workspace** and **Restore Workspace** buttons plus status banner inside Designer's `Templates` tab, preserving built-in defaults cleanly while restoring IndexedDB & `localStorage` data.
- **S2 — Live Threshold Alert Rules (`src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added `SensorThresholdRule` persistence (`loadAlertRules`/`saveAlertRules`) and `evaluateCustomRuleStatus` inside `updateLiveTelemetrySnapshot` so enabled custom warn/critical rules highlight live breached readings without affecting disconnected or `Unavailable` sensors.
  - Added a collapsible **Live Threshold Alert Rules** panel inside `SensorsWorkspace.tsx` and crisp translucent-center warning/critical rim indicators in `WidgetRenderer.tsx` preserving `backgroundColor: 'transparent'`.
- **S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `listJinkyMmprojModels()`, `isPathInsideDir()`, `flashAttnEnabled`, `mmprojPath`, and `availableMmprojModels` on `GET /api/jinky/status`.
  - Updated `POST /api/jinky/start` to apply per-launch `ctxSize` (`2048|4096|8192`), `gpuLayers` (`0..40`), `cpuThreads` (`2..12`), `--flash-attn on`, and validated `--mmproj` projector paths, controlled from a collapsible **Launch Profile & Vision (`--mmproj`)** drawer inside `JinkyServiceWorkspace.tsx`.
- **S4 — Multi-Page / Auto-Cycle Display Mode (`src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added a hover-revealed top-left **Page Cycler HUD** (`Prev`, page selector `1/N · name`, `Next`, `Cycle`/`Pause`, `10s/20s/30s/60s` interval) plus `ArrowLeft`/`ArrowRight` keyboard hotkeys to cycle smoothly across Designer templates while preserving transparent canvas backgrounds.
- **S5 — Local Telemetry Slash Commands `/lhm`, `/fps`, `/forge` (`scraper.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `registerLocalTelemetryProbes`, `parseTelemetryCommandArgs`, and `/lhm`, `/fps`, `/forge` slash commands in `scraper.ts` plus real backend probe callbacks inside `server.ts`.
  - Generalized `POST /api/jinky/chat` direct zero-LLM dispatch so `/help-scrape`, `/?`, `/lhm`, `/fps`, and `/forge` (without `--ask`) return instant truthful status cards even when `llama-server.exe` is offline; appending `--ask <question>` passes `<untrusted_local_telemetry>` context into Jinky.
- **S6 — Render Studio Direct Cutout Bridge (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/App.tsx`):**
  - Added **Cutout & Add Layer** + tolerance slider (`Tol`) powered by `removeUniformImageBackground` next to `Add Layer` in PanelForge Render Studio, and set `imageFit: 'contain'` for cutout decals dropped onto Designer templates so transparent edges render uncropped.
- **Catalog Sync (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Updated Master Feature & Command Catalog and in-app `? Help` entries covering Phases 14–16.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live HTTP smoke checks queued after dev server restart; Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `scraper.ts`, `server.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/App.tsx`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.86 — 2026-12-15 03:05 UTC — Phase 18: 100% Local Studio-Grade GIF Story Maker (`gif-story-maker/`) & Live Preview Bridge

### What Changed & Why
- **Environment Audit & Zero-Signup Local Scaffold (`gif-story-maker/.env`, `.env.example`, `README.md`, `storage/*`):**
  - Audited system binaries and sibling directories (`/usr/bin/python3` 3.11.2 + `sqlite3`, `/usr/bin/ffmpeg` 4.4.2 + `ffprobe`, `/usr/local/bin/node` v22.24.0; no local ComfyUI or HF cache found in preview container). Linked detected binaries in `.env` and scaffolded `gif-story-maker/{backend,frontend,storage/{uploads,proxies,panels,snapshots,exports}}`.
- **Backend — SQLite + Streaming Two-Pass FFmpeg Engine + Local AI Continuity (`gif-story-maker/backend/*`):**
  - `db.py`: SQLite schema (`projects`, `chapters`, `panels`, `snapshots`, `render_jobs`, `assets`) supporting auto-save, manual **"Save Snapshot"** & restore, collapsible chapters with batch FPS/filter overrides, and background render queue persistence.
  - `ffmpeg_engine.py`: Streaming rawvideo (`pipe:1` -> `pipe:0`) two-pass `palettegen` + `paletteuse` renderer supporting `.gif`, Animated `.webp`, `.apng`, `.mp4`, and `.webm` exports up to 3,600 s without flooding disk with intermediate PNGs; fixed `zoompan` input-loop frame multiplication on single-frame stills, added per-panel/chapter FPS cadence, intra-panel SQLite pause/cancel checks, cleared `encoder.stdin` prior to `communicate()`, FFmpeg scene-change video splitter (`split_video_scenes`), Auto-Motion presets (`slow_zoom_in`, `pan_left`, `pan_right`, `handheld_shake`, `parallax`), Kinetic Captions (`typewriter`, `pop_in`, `slide_up`, `glitch`), Side-by-Side Compression Preview builder, and Target File Size (MB) solver.
  - `ai_engine.py`: ComfyUI (`127.0.0.1:8188`) + local Hugging Face `diffusers` probe (`probe_local_ai_status`), 4–10 panel script splitter (`split_story_script`), `"Continue Story"` continuity with character/style reference + seed locking, and deterministic offline FFmpeg/Pillow procedural fallback.
  - `main.py` & `bridge_cli.py`: Standalone FastAPI REST + `/storage` server alongside a stdlib Python CLI bridge so the host Express server can execute real SQLite/FFmpeg jobs without extra container pip installs.
- **Frontend — Dark NLE Studio UI (`gif-story-maker/frontend/src/*`):**
  - `GifStoryStudio.tsx`, `AdvancedRenderDrawer.tsx`, `CompressionSplitPreview.tsx`, `RenderQueuePanel.tsx`: Sleek dark-mode NLE workspace with `Space` play/pause, `J/K/L` shuttle, `C` split at playhead, `Ctrl/Cmd+D` duplicate, Dual Creation (media uploader w/ video scene-splitter OR batch storyboard generator), `"Continue Story"` + seed/reference locking, Auto-Motion, Kinetic Captions, collapsible Chapter tracks, **Duplicate & Reverse**, **Onion Skinning** (Frame 1 ghost overlay on final panel), proxy scrubbing up to 3,600 s, collapsible **"Advanced GIF & Render Settings"** drawer (FPS/ms delay, 2–256 colors, dithering, lossy slider, transitions/loop-seam blend, interactive split comparison preview, Target MB solver), and non-blocking background render queue with live frame thumbnail, ETA, Pause/Resume, and Cancel.
- **Host Preview Bridge (`server.ts`, `src/App.tsx`):**
  - Mounted `/storage` and `/api/gif-story/*` routes in `server.ts` (with bounded multipart upload parsing, path confinement, and tracked worker `SIGSTOP`/`SIGCONT`/`SIGTERM` signaling) and added the `GIF Story` navigation tab & `/gif-story` route initializer in `src/App.tsx`.
- **Dependencies:** Recorded `gif-story-maker/backend/requirements.txt` and `gif-story-maker/frontend/package.json` as declared standalone manifests in `DEPENDENCIES_AND_DOWNLOADS.md`; zero packages installed in container `node_modules` or Python.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), `python3 -m py_compile gif-story-maker/backend/*.py`, and live HTTP + FFmpeg E2E checks (`/health`, `/projects`, `/ai/batch-storyboard`, `/ai/continue-panel`, `/preview/compression`, `/export/calculate-target`, streaming GIF & WebP background exports served via `/storage/exports/*`, and multipart `.mp4` scene-change splitting) passed cleanly.

### Affected Files
- Created: `gif-story-maker/.env`, `gif-story-maker/.env.example`, `gif-story-maker/README.md`, `gif-story-maker/storage/{uploads,proxies,panels,snapshots,exports}/.gitkeep`, `gif-story-maker/backend/{requirements.txt,db.py,ffmpeg_engine.py,ai_engine.py,main.py,bridge_cli.py}`, `gif-story-maker/frontend/{package.json,tsconfig.json,vite.config.ts,index.html}`, `gif-story-maker/frontend/src/{index.css,types.ts,api.ts,App.tsx,main.tsx}`, `gif-story-maker/frontend/src/components/{CompressionSplitPreview.tsx,AdvancedRenderDrawer.tsx,RenderQueuePanel.tsx,GifStoryStudio.tsx}`
- Modified: `server.ts`, `src/App.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.88 — 2026-12-16 05:50 UTC — Phase 19: Jinky Local Voice Sidecar (CPU Kokoro TTS + Future-Proof Whisper STT)

### What Changed & Why
- **CPU-Pinned Python Voice Sidecar (`tools/jinky_voice_sidecar.py`):**
  - Implemented a lightweight local HTTP audio engine exposing `GET /health`, `POST /tts` (WAV via stdlib `wave` + `numpy`), and `POST /stt` (WAV direct decode or `ffmpeg` fallback into `faster-whisper` `base` `int8` on CPU).
  - Enforced strict CPU pinning (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`, `CUDA_VISIBLE_DEVICES=""`) before importing `kokoro_onnx`, `faster_whisper`, or `numpy`, reserving 100% of the RTX 3070 Ti 8 GB VRAM for `llama-server.exe` (`127.0.0.1:8080`) and SD WebUI Forge (`127.0.0.1:7860`).
  - Configured defaults (`KOKORO_MODEL_PATH=models/voice/kokoro-v1.0.onnx`, `KOKORO_VOICES_PATH=models/voice/voices-v1.0.bin`, `KOKORO_VOICE=bf_emma`, `KOKORO_LANG=en-gb`, `SPEECH_SPEED=1.05`) reading `.env` without auto-downloading model files.
- **Express Proxy & Lifecycle Routes (`server.ts`):**
  - Updated `getJinkySystemPrompt(..., voiceMode)` and `POST /api/jinky/chat` to append concise spoken-style formatting rules only when `voiceMode` is active, leaving coding/planning modes untouched when Voice Mode is off.
  - Added local-only (`isLocalRequest`) routes `GET /api/jinky/voice/status`, `POST /api/jinky/voice/start`, `POST /api/jinky/voice/stop`, `POST /api/jinky/tts` (abort-aware upstream proxy returning `audio/wav` or clean `503`), and `POST /api/jinky/stt`, plus exit cleanup for managed sidecar child processes.
- **Browser Streaming Speech Queue, Thought Stripping & Mic Capture (`src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `StreamingThoughtFilter` (handles `<think>...</think>` and `<|channel>thought...<channel|>` even split across SSE chunks), `cleanForSpeech()` markdown/emoji cleaner, `splitCompletedSentences()` (buffers SSE tokens up to `.`, `!`, `?`, `\n` without splitting decimals), and `JinkySpeechQueue` (sequential audio playback with epoch invalidation + fetch abort).
  - Added **Voice Mode** toggle (default off), **Mic Input (`USE_MIC`)** toggle (default off, RMS silence detection -> `/api/jinky/stt`), `Stop audio` controls, voice/text command handling (`"quit"`, `"exit"`, `"goodbye"`, `"clear memory"`), and truthful CPU sidecar status/start/stop controls in `JinkyServiceWorkspace.tsx`.
  - Wired instant audio cancellation (`cancelVoiceOutput`) into `stopGeneration`, `clearConversation`, new prompt submission (`runInferenceTurn`), global `Escape` keydown, Voice Mode off, and unmount. Text chat continues unaffected when the voice sidecar is offline.
- **Installer, Launcher, Env & Records (`.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`):**
  - Added `models/` to `.gitignore` and voice config defaults to `.env.example`.
  - Added Python pip install (`kokoro-onnx`, `faster-whisper`, `numpy`) and informational `models/voice/` file check to `Install-PanelForge.bat` (linear `goto` flow, no auto-downloads), plus optional CPU sidecar startup in `Start-PanelForge.bat`.
- **Dependencies:** Recorded `kokoro-onnx`, `faster-whisper`, `numpy` (declared in `Install-PanelForge.bat` only, not installed in preview container) and user-provided `models/voice/kokoro-v1.0.onnx` / `voices-v1.0.bin` in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after code changes; live Windows Kokoro/Whisper audio playback and microphone capture remain pending host verification.

### Affected Files
- Created: `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts`
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.89 — 2026-12-16 05:57 UTC — Automatic Voice Sidecar Startup & Persistent Voice Mode Preference

### What Changed & Why
- **Server Boot Auto-Start (`server.ts`, `.env.example`):**
  - Refactored `POST /api/jinky/voice/start` into reusable `startJinkyVoiceSidecar()` and invoked it non-blockingly when `httpServer.listen()` completes (unless `JINKY_VOICE_AUTO_START=false`), automatically launching the CPU-only voice sidecar (`0 GB VRAM`) whenever `tools/jinky_voice_sidecar.py`, `models/voice/kokoro-v1.0.onnx`, and `models/voice/voices-v1.0.bin` are present.
  - Added graceful teardown of `jinkyVoiceProcessState` in `SIGINT`/`SIGTERM` handlers.
- **Browser Load Auto-Start & Voice Mode Persistence (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Persisted `voiceMode` in `localStorage` (`panelforge.jinky.voice-mode.v1`, defaulting `false` until toggled on) so users do not have to re-enable Voice Mode on every reload.
  - Added a one-shot auto-start check on Jinky load when the sidecar is offline and `models/voice` files exist (respecting manual `Stop Voice Sidecar` within the session).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.90 — 2026-12-16 06:00 UTC — Start Voice Sidecar Strictly With Jinky LLM Model Start/Stop

### What Changed & Why
- **Tied Voice Sidecar Lifecycle to Jinky LLM Start/Stop (`server.ts`, `Start-PanelForge.bat`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Removed unconditional voice sidecar auto-start from `httpServer.listen()`, `Start-PanelForge.bat`, and Jinky UI mount so no voice process starts on app boot or page load before an LLM model is selected and started.
  - Triggered `startJinkyVoiceSidecar({ waitMs: 0, requireModels: true })` inside `POST /api/jinky/start` once the selected `.gguf` model is validated and `llama-server.exe` launches (and stopped any managed voice sidecar cleanly in `POST /api/jinky/stop`).
  - Updated `toggleVoiceMode()` in `JinkyServiceWorkspace.tsx` to only auto-start the sidecar if Jinky LLM is already active/loading (`status?.ready || status?.processRunning`), while keeping persisted `Voice Mode` preference and manual `Start Voice Sidecar` / `Stop Voice Sidecar` controls intact.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Start-PanelForge.bat`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.91 — 2026-12-16 06:06 UTC — Hardened Port 3000 Pre-Flight & `EADDRINUSE` Error Handling (`Start-PanelForge.bat`, `server.ts`)

### What Changed & Why
- **Port `3000` Cleanup & Legacy Bootstrap Warning (`Start-PanelForge.bat`):**
  - Added a warning in `:open_browser` if `server.ts` still contains `Temporary bootstrap` so users know to overwrite their local folder with the synced `server.ts`.
  - Added a PowerShell `Get-NetTCPConnection -LocalPort 3000 -State Listen` pre-flight check before `call npm run dev`: automatically stops stale PanelForge `node` processes holding port `3000` (waiting up to 2.5s for release), or prints the conflicting non-Node process name/PID and exits cleanly via `:port_busy`.
- **Clean HTTP Listen Error Handling (`server.ts`):**
  - Added `httpServer.on('error', ...)` before `httpServer.listen(PORT, '0.0.0.0', ...)` so `EADDRINUSE` and socket errors log a clear actionable message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `LAUNCHER-001` (`[bootstrap] Restoring server.ts` + `EADDRINUSE: 0.0.0.0:3000`) with root causes and attempted fix status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows launcher test remains pending host confirmation.

### Affected Files
- Modified: `Start-PanelForge.bat`, `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.92 — 2026-12-16 06:12 UTC — Restore Full `src/App.tsx` (Fix Blank Screen From Truncated Stub)

### What Changed & Why
- **Restored Full Workspace Shell (`src/App.tsx`):**
  - Replaced the truncated 493-line `src/App.tsx` stub (which ended in `return null;`, causing a blank `#0A0C10` screen once the legacy `server.ts` bootstrap stopped overwriting `src/App.tsx` at runtime) with the complete 989-line `App` component via `scripts/fix-app-gif-toolbar.mjs` (restored from `4ec96918335ce0f90cbd81ce8dc61f96138e2273` with `GifStoryServicesToolbar`, `JinkyServiceWorkspace`, `DesignerWorkspace`, `DebugLogBar`, `HelpDrawer`, and `FullscreenDisplay` intact).
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `APP-001` (blank browser viewport due to truncated `src/App.tsx`) and restoration status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after restoration.

### Affected Files
- Modified: `src/App.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.93 — 2026-12-16 06:40 UTC — Auto-Enable Voice Mode, Smart Python Probe & One-Click Voice Package Installer

### What Changed & Why
- **Voice Mode Enabled Automatically (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched storage key to `panelforge.jinky.voice-mode.v2` defaulting `voiceMode` to `true` (`!== 'false'`) so Jinky speaks automatically once Jinky LLM starts without requiring manual activation on every setup.
  - Added automatic one-shot voice sidecar startup when Jinky LLM is already `ready` / `processRunning` (respecting manual stops) plus prompt refresh polls after clicking `Start Jinky`.
- **Smart Python Detection & In-App Package Installer (`server.ts`, `Install-PanelForge.bat`):**
  - Added `resolveVoicePythonCandidate()` in `server.ts` probing `JINKY_VOICE_PYTHON`/`PYTHON_BIN`, `.venv-voice`, `venv`, `python`, `py -3`, and `python3` to select whichever Python interpreter already has `kokoro_onnx` and `numpy` (or working `pip`), and exposed `pythonBin` in `/api/jinky/voice/status`.
  - Added local-only `POST /api/jinky/voice/install` to run `pip install --upgrade kokoro-onnx faster-whisper numpy` (pip packages only; pre-downloaded `models/voice/` weights remain untouched), verify Python imports, and restart the CPU voice sidecar.
  - Updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Truthful Sidecar Status, Install & Test Controls (`src/components/jinky/JinkyServiceWorkspace.tsx`, `src/utils/jinkyVoice.ts`):**
  - Changed the Local Voice Sidecar card and Runtime details row to show an amber `Setup required — install Python voice packages` warning when `sidecarOnline && !ttsReady`, revealing an **Install Voice Packages** button right in the card, plus a **Test Voice** button once `ttsReady` is true.
  - Surfaced speech synthesis/playback errors directly via `setNotice(msg)` so missing dependencies or browser audio blocks are never hidden.
- **Dependencies:** No new dependency declared (`kokoro-onnx`, `faster-whisper`, `numpy` already recorded in `DEPENDENCIES_AND_DOWNLOADS.md`; `POST /api/jinky/voice/install` invokes user-triggered `pip install` only).
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows live Kokoro playback confirmation pending host package install.

### Affected Files
- Modified: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.94 — 2026-12-16 06:54 UTC — Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort (`req.on('close')`) & Inline Voice Card Feedback

### What Changed & Why
- **Fixed Node 18+/22+/26+ Premature Abort in Voice Proxy Routes (`server.ts`):**
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` on `POST /api/jinky/tts` and `POST /api/jinky/stt` (`req` emits `'close'` immediately after `express.json()` consumes the body, which aborted the upstream sidecar fetch and exited without sending an HTTP response).
  - Separated `clientDisconnected` and `timedOut` state so timeouts/errors return clean `504`/`503` JSON errors and log to `appendDebugLog` instead of leaving browser `fetch()` pending.
- **Inline Voice Card Feedback (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `voiceCardFeedback` inside the Local Voice Sidecar card so package install progress/outcome, `Test Voice` synthesis status, and TTS/playback errors render directly inside the card instead of only at the bottom composer notice.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `VOICE-002` (`req.on('close')` premature abort + inline feedback) and updated `VOICE-001` noting package install confirmation (`Test Voice` visible).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows Kokoro speech playback pending host sync.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.95 — 2026-12-16 07:08 UTC — Jinky UI Voice Selector, Accent/Language, Speed, Volume, Stop & Reset Controls

### What Changed & Why
- **Voice Discovery From Local `voices-v1.0.bin` (`tools/jinky_voice_sidecar.py`, `server.ts`):**
  - Added `_list_voices()` to `tools/jinky_voice_sidecar.py` (reads `kokoro.get_voices()` or extracts sorted `.npy` voice stems directly from `models/voice/voices-v1.0.bin` via `zipfile`/`np.load` with caching) and exposed `availableVoices` in `GET /health`.
  - Forwarded `availableVoices` through `getJinkyVoiceStatus()` in `server.ts` (`GET /api/jinky/voice/status`, online and offline payloads).
- **Per-Request Voice/Language/Speed Overrides & Live Volume Control (`src/utils/jinkyVoice.ts`):**
  - Added `VoiceSynthesisOverrides`, `KOKORO_V1_FALLBACK_VOICES`, `inferKokoroLangFromVoice()`, and `formatKokoroVoiceLabel()` helpers, plus `availableVoices?: string[]` on `JinkyVoiceStatus`.
  - Extended `JinkySpeechQueue` with `setVolume(volume)` (immediately updates the active `<audio>` element volume and clamps between `0` and `1`) and optional `overrides` in `enqueue(rawSentence, overrides)` sent to `POST /api/jinky/tts`.
- **Jinky Voice Controls Bar (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added persisted `VoiceUiSettings` in `localStorage` (`panelforge.jinky.voice-settings.v1`, defaults: `voice: 'bf_emma'`, `lang: 'auto'`, `speed: 1.05`, `volume: 1.0`).
  - Added a 4-column voice controls bar inside the Local Voice Sidecar card with:
    - **Voice selector** (populated dynamically from `availableVoices` or `KOKORO_V1_FALLBACK_VOICES`, formatted with region/gender labels).
    - **Accent / Language selector** (`Auto (from voice)` or explicit `en-gb`, `en-us`, `es`, `fr-fr`, `it`, `pt-br`, `ja`, `hi`, `cmn`).
    - **Speed slider** (`0.70x`–`1.50x`, step `0.05`).
    - **Volume slider** (`0%`–`100%`, applied live during playback).
    - **Reset** button (`bf_emma`, `Auto`, `1.05x`, `100%`) and an inline **Stop** button whenever speech is active.
  - Wired active settings into streaming sentence playback, end-of-stream flush, **Test Voice**, and the Runtime details `Voice engine (CPU)` readout.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `tools/jinky_voice_sidecar.py`, `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.96 — 2026-12-16 12:00 UTC — Unified GIF Story Monitor Panel & Fixed LTX-Video Preview Playback

### What Changed & Why
- **Removed Separate Top Preview/Log Drawer (`gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`):**
  - Removed the `Live` toggle button and `<GifStoryLiveDrawer />` panel so the top bar stays a clean single-row service strip (`AI: ComfyUI Ready`, `Start`/`Stop Services`, `Cancel Generation`, and compact inline stage/step summary) without creating a second preview/log panel above the studio.
- **All Live Generation Runs Inside the Original Preview Panel (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`):**
  - Connected `GifStoryStudio.tsx` directly to `useGifStoryLive` so active generation renders live ComfyUI sampling previews (plus the finished Stage 1 still image emitted by `ai_engine.py`), compact stage chips (`Still`, `LTX Animate`, `MP4`), step count, elapsed timer, inline **Cancel**, and progress bar directly inside the original Program Monitor frame.
  - Forwarded ComfyUI `execution_error` events to PanelForge's bottom `DebugLog` (`gif-story-services.ts`) and added UTF-8 env vars (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`) to `runGifBridge` in `server.ts`.
- **Fixed LTX-Video `<video>` Playback, Auto-Play & Boundary Selection (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Added `videoRef` + React `useEffect` playback control driving `play()`, `pause()`, `playbackRate`, `currentTime` scrubbing, reverse/Ping-Pong frame stepping, and `onLoadedMetadata` sync (previously `<video autoPlay={playing}>` stayed frozen on frame 0 when toggled after mount).
  - Fixed `activeSegment` boundary matching (`playheadSec < s.end || last`) so selecting or generating Panel 2+ switches the monitor accurately.
  - Updated `handleGenerateFromPrompt` and `handleBatchScript` to move `playheadSec` to the newly created panel and auto-start playback (`setPlaying(true)`) whenever an animated `video` panel is created.
  - Added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media readouts on the monitor stage, click-to-play/pause on the stage, `LTX MP4` / `STILL` badges on timeline cards, and chapter title `Â·` display cleanup.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.97 — 2026-12-16 12:45 UTC — Full ComfyUI Model Discovery & Workflow Settings (Checkpoints, UNET/GGUF, Dual CLIP, VAE, CLIP Vision, LoRA, LTX & Wan I2V/T2V)

### What Changed & Why
- **Live ComfyUI Catalog Discovery (`gif-story-services.ts`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Added `GET /api/gif-story/comfyui/models` querying ComfyUI `/object_info/*` in parallel (`CheckpointLoaderSimple`, `UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`, `CLIPLoaderGGUF`, `DualCLIPLoader`, `DualCLIPLoaderGGUF`, `VAELoader`, `LoraLoader`, `CLIPVisionLoader`, `KSampler`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`, `ModelSamplingSD3`, `FluxGuidance`).
  - Returns deduplicated model lists (`checkpoints`, `unets`, `gguf_unets`, `weight_dtypes`, `clips`, `gguf_clips`, `clip_types`, `dual_clip_types`, `vaes`, `loras`, `clip_visions`, `samplers`, `schedulers`) plus live node capability booleans (`unet_loader`, `unet_gguf`, `dual_clip`, `clip_gguf`, `ltxv`, `wan_i2v`, `wan_t2v`, `clip_vision`, `lora`) with offline fallback defaults.
- **Modular ComfyUI Workflow Builder (`gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`):**
  - Added `_build_model_clip_vae()` supporting `CheckpointLoaderSimple`, `UNETLoader` (with `weight_dtype`), `UnetLoaderGGUF`, single `CLIPLoader` / `CLIPLoaderGGUF`, `DualCLIPLoader` / `DualCLIPLoaderGGUF` (including Flux/SD3 `clip_l + t5xxl`), custom `VAELoader`, optional `LoraLoader` / `LoraLoaderModelOnly`, and optional `ModelSamplingSD3` shift.
  - Added Flux guidance (`FluxGuidance`) + 16-channel latent support (`EmptySD3LatentImage`) for Flux/SD3/Qwen stills, custom still/video samplers/schedulers/steps/CFG/negative prompts, and selectable Video Engines: `Auto`, `LTX-Video` (8-step distilled `ManualSigmas` or custom `KSampler`), `Wan 2.1/2.2 I2V` (`WanImageToVideo` + optional `CLIPVisionLoader`/`CLIPVisionEncode`), `Wan 2.1/2.2 T2V` (`EmptyHunyuanLatentVideo` direct video generation), or `Off (Still Only)`.
  - Forwarded `comfy_settings` through `batch_storyboard` and `continue_panel` in both `bridge_cli.py` and `main.py`.
- **ComfyUI Models & Settings Modal (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Created `ComfyModelsModal` with `localStorage` persistence (`panelforge.gifstory.comfy-settings.v1`), **Refresh from ComfyUI**, node capability chips, 1-click workflow presets (`SD / SDXL + LTX-Video`, `SD / SDXL (Still Only)`, `Flux / UNET + Dual CLIP`, `Wan 2.1 / 2.2 I2V`, `Wan 2.1 / 2.2 T2V`), and dedicated Stage 1 Still & Stage 2 Video selectors.
  - Wired `Models` quick-access button on the Creation Entry Bar, `comfy_settings` forwarding on `Generate Panel` / `Continue` / `Script-to-Storyboard`, and `Wan I2V` / `Wan T2V` / `LTX` monitor badges.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py gif-story-maker/backend/bridge_cli.py gif-story-maker/backend/main.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Created: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `gif-story-services.ts`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.98 — 2026-12-16 14:30 UTC — Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs (Preview-Docked & Dedicated Panels)

### What Changed & Why
- **Project-Wide Live Background Activity Rule & Shared Jinky-Style Log UI (`AGENTS.md`, `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`):**
  - Codified permanent workspace rule requiring every feature/workspace to show live background action logs: docked inside preview windows where previews exist, and inside dedicated log panels where previews do not.
  - Built `liveActivityLog.ts` pub/sub store (`pushWorkspaceActivity`, `setWorkspaceActiveRun`, `clearWorkspaceActivity`, `useWorkspaceActivity`) with automatic error/warning forwarding to `reportClientDebugLog`.
  - Created reusable `LiveActivityLogPanel.tsx` supporting both `variant="preview-dock"` and `variant="panel"` with live `Worked for X.Xs` elapsed timer, collapsible step checklist, `Auto-collapse`, expandable item details, `Jump to latest event`, and `Clear`.
- **Workspace Live Log Integration (`src/App.tsx`, `BridgeWorkspace.tsx`, `SensorsWorkspace.tsx`, `FontStudioWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, `VectorTextureStudioWorkspace.tsx`, `DesignerWorkspace.tsx`):**
  - Added dedicated `LiveActivityLogPanel` (`variant="panel"`) to `Bridge` and `Sensors` workspaces; wired real bridge connect/offline transitions, RTSS/PresentMon telemetry refresh & process capture, sensor alerts, CSV export, and counter reset logs.
  - Docked `LiveActivityLogPanel` (`variant="preview-dock"`) directly inside preview windows across `Fonts`, `Gauges` (Matrix + Inspector previews), `PanelForge Render Studio`, `Vector & Textures` (Vector Bezel + Raster Texture previews), and `Designer` canvas viewport.
- **Full Gina GIF Studio Backend Feature Port (`gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `ffmpeg_engine.py`, `ai_engine.py`, `bridge_cli.py`, `main.py`):**
  - Added RIFE Optical Flow Interpolation (`1x / 2x / 4x` via ComfyUI `RIFE VFI` node or FFmpeg `minterpolate` fallback) and `rife_models` / `capabilities.rife_vfi` catalog discovery.
  - Added Sequential Story I2V Continuity (`i2v_use_final_frame`, `i2v_strength` presets/slider, `i2v_noise`, `keep_character`, `keep_environment`, `keep_camera`).
  - Added Pre-Generation VRAM Purge, manual `POST /api/gif-story/comfyui/free`, CUDA OOM Auto-Guard (`VRAMGuard`), Thermal Governor (`thermal_limit_c`), and truthful live `GET /api/gif-story/comfyui/stats` VRAM + LHM GPU temperature telemetry.
  - Added live Resolved Workflow JSON SSE broadcast (`workflow` event & `latestWorkflow` snapshot), idempotent SQLite migrations for frame trim/meme overlay/RIFE columns, FFmpeg frame trim + `drawtext` meme burn-in + `loop_count` + `hqdn3d` lossy pass, and `POST /api/gif-story/media/stitch-audio` MP4/GIF audio muxer.
- **Full Gina GIF Studio Frontend & In-Preview Jinky Live Action Feed (`gif-story-maker/frontend/src/types.ts`, `api.ts`, `useGifStoryLive.ts`, `ComfyModelsModal.tsx`, `AdvancedRenderDrawer.tsx`, `MonitorLiveFeed.tsx`, `GifStoryStudio.tsx`):**
  - Created `MonitorLiveFeed.tsx` docked directly inside the Program Monitor preview container (Jinky `Live Action Feed`, live GPU VRAM & Temp HUD showing `Unavailable` when offline, source filter, step checklist, `Workflow JSON` inspector, `Auto-collapse`, and `Jump to latest`).
  - Updated `ComfyModelsModal`, `AdvancedRenderDrawer`, and `GifStoryStudio` with RIFE VFI, Sequential I2V Continuity, Hardware Guard / Thermal Governor, VRAM Purge button, Quick Export bar (`GIF / MP4 / APNG`), `Mux Audio` modal, draggable canvas Meme Text overlay, frame-accurate Trim, Loop Count, and Duration Mode.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) all passed.

### Affected Files
- Created: `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`
- Modified: `AGENTS.md`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.99 — 2026-12-16 22:47 UTC — Consolidated Sensor Panel Hub Tab & Permanent AIDA64 Exclusion

### What Changed & Why
- **Consolidated Top-Level Navigation (`src/App.tsx`):**
  - Simplified the main PanelForge top navigation bar to 3 primary workspaces: **Sensor Panel**, **Jinky**, and **GIF Story** (keeping **Help** and **Open / Focus Display Window** accessible in the header).
  - Moved every PC sensor and panel-design workspace (**Designer**, **Sensors**, **Gauge Studio** 100-state maker, **Vector & Textures** + PanelForge Render Studio, **Font Studio**, and **PC Bridge**) into a unified **Sensor Panel** tab with a dedicated sub-tab bar and truthful live Bridge / FPS status indicator.
  - Updated cross-tab navigation callbacks (`openSensorPanelTab`) so opening **Gauge Studio** or **Font Studio** from Designer, or sending gauges/bezels/renders/textures back to **Designer**, switches seamlessly within **Sensor Panel**, and updated `DebugLogBar` context reporting (`sensor-panel:<subtab>`).
- **Permanent AIDA64 Exclusion & Catalog Sync (`CROSS_PROJECT_TRANSFER_LEDGER.md`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Recorded the user decision permanently excluding all AIDA64 ports/features from PanelForge (PanelForge relies strictly on its own Sensor Panel app backed by LibreHardwareMonitor, RTSS, and PresentMon).
  - Updated the in-app Help catalog and `PROJECT_FEATURE_CATALOG.md` to reflect the **Sensor Panel -> ...** tab hierarchy.
- **Dependencies:** No dependency changed.
- **Verification:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) passed cleanly after final edits.

### Affected Files
- Modified: `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.100 — 2026-12-16 23:05 UTC — Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix) & Clearer Procedural Fallback Banner

### What Changed & Why
- **Live `/object_info` Required-Input Auto-Fill (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_fill_required_defaults(info, inputs, candidates)` to attach supported candidate inputs (`_has_input`) and automatically populate any missing `required` inputs advertised by ComfyUI's live `/object_info/<Node>` schema using node `default` metadata, combo choices, or safe type fallbacks (forcing `torch_compile` disabled/`False` to avoid Windows Triton compilation issues).
  - Updated `_maybe_attach_rife_vfi` to use `_fill_required_defaults(...)` so newer `ComfyUI-Frame-Interpolation` `RIFE VFI` builds requiring `torch_compile`, `dtype`, and `batch_size` (node `21` in `Wan T2V`) pass ComfyUI prompt validation cleanly.
  - Wrapped `UnetLoaderGGUF`, `UNETLoader`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, and `EmptyHunyuanLatentVideo` node builders with `_fill_required_defaults(...)` to guard against custom-node version schema differences.
- **Accurate Fallback Banner (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Updated `handleGenerateFromPrompt` to label `procedural` fallback results as `"ComfyUI generation failed (procedural fallback shown): ..."` rather than `"Panel created as a still image - animation skipped: ..."`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.101 — 2026-12-16 23:28 UTC — Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### What Changed & Why
- **Inter-Stage VRAM Purge & GPU VRAM Detection (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_get_gpu_vram_mb()` to read total GPU VRAM from ComfyUI `/system_stats` and extended `_purge_comfy_vram(reason)` with a 0.45s CUDA allocator settle delay.
  - Updated `generate_panel_media` to automatically purge ComfyUI VRAM before heavy Wan runs on <=10 GB GPUs and **between Stage 1 (Still) and Stage 2 (Video)** so SDXL/Flux checkpoints do not cut usable VRAM in half before Wan/LTX loads.
- **8 GB VRAM Fit Advisory, Smart Presets & 1-Click Optimizer (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Passed live `comfyStats` into `ComfyModelsModal`, defaulted `pre_purge_vram` to `true`, and displayed a dynamic VRAM Fit & Speed Advisory flagging 14B RAM-offload risks, unquantized UNET dtypes, and heavy sampling dimensions.
  - Added a 1-click **Optimize for 8 GB GPU** action (`fp8_e4m3fn` for non-GGUF UNETs, `512px · 2s · 16fps · 10 steps` for Wan, automatic speed LoRA detection for 6-step `cfg 1.0` sampling, `1.3B`/`5B` T2V preference over `14B`, and `pre_purge_vram: true`).
  - Updated Quick Presets (`Flux`, `Wan I2V`, `Wan T2V`) to prefer `1.3B`/`5B`/`GGUF`/`fp8` variants on <=10 GB GPUs.
- **Live Heavy-Offload Warning & `/free` Response Fix (`gif-story-services.ts`):**
  - Parsed ComfyUI `loaded partially; ... offloaded` lines in the Live Action Feed to warn whenever >=1.5 GB spills to system RAM over PCIe, removed hardcoded `--lowvram` from fallback `main.py` spawn args, and fixed `POST /api/gif-story/comfyui/free` to return `purged: true`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.102 — 2026-12-16 16:40 UTC — Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### What Changed & Why
- **Fix Stuck `Animating with Wan I2V` & Clean Bridge Lifecycle Recovery (`gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) and `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `ai_engine.py` along with `continue_panel` (`900s -> 2700s`) and `batch_storyboard` (`3600s -> 5400s`) timeouts in `server.ts` so heavy Wan I2V offload runs finish cleanly without premature HTTP/bridge aborts.
  - Added frame download & FFmpeg MP4 encode completion logs and explicit `_stage("finalize", "done", ...)` events in `ai_engine.py`.
  - Wired `notifyBridgeStarted` / `notifyBridgeFinished` between `server.ts` (`runGifBridge`) and `gif-story-services.ts`, added `POST /api/gif-story/live/reset` (**Force Reset** when stuck cancelling), and added orphan-run auto-recovery in `monitorTimer` when ComfyUI's queue is idle (`running=0`, `pending=0`).
- **Live Measured Iterations/Sec (`it/s` / `s/it`) & Step ETA (`gif-story-services.ts`, `useGifStoryLive.ts`, `MonitorLiveFeed.tsx`, `GifStoryServicesToolbar.tsx`, `GifStoryStudio.tsx`, `server.ts`, `PanelForgeRenderStudio.tsx`):**
  - Tracked sliding-window ComfyUI WS step timestamps in `gif-story-services.ts` to compute real measured `iterPerSec`, `secPerIter`, and `stepEtaSec`, surfacing them across `MonitorLiveFeed`, `GifStoryServicesToolbar`, and the `GifStoryStudio` Monitor progress overlay (never simulated).
  - Added `POST /api/local-sd/progress` in `server.ts` proxying SD WebUI Forge `/sdapi/v1/progress?skip_current_image=true` and wired 800 ms live progress + measured `it/s` & ETA polling into `PanelForgeRenderStudio.tsx`.
- **Eliminate LHM Debug Log Flood & Surface All Background Process Logs (`src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py`):**
  - Added `disableDefaultAlerts` on `SensorDefinition` and disabled automatic `85%/97%` threshold alerts on noisy `lhm.*` network throughput, cumulative data totals, `Used Space`, clocks, voltages, fans, and unknown units (preserving temperature/% load alerts and custom user `SensorThresholdRule` rules) while expanding unit scales (`KB/s`, `MB/s`, `GB/s`, `TB`).
  - Added `'GIF Story / ComfyUI'` and `'FFmpeg Export'` subsystems to `DebugLog`, raised ring-buffer retention `200 -> 500`, routed ComfyUI/WS/VRAMGuard/offload/bridge events into `DebugLog`, instrumented `ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + upload/stitch/storyboard/export routes in `server.ts`, and forced `PYTHONUTF8=1` on export workers.
- **Rename Application Branding to `Jinkymark Studio` (`index.html`, `src/main.tsx`, `src/App.tsx`, `FullscreenDisplay.tsx`, `HelpDrawer.tsx`, `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, `JinkyServiceWorkspace.tsx`, `JinkyCodePreviewPanel.tsx`, `server.ts`, `DebugLogBar.tsx`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`):**
  - Updated user-facing headings, titles, tooltips, and error messages to **Jinkymark Studio** (updating Win32 `/api/display/topmost` to match both `"Jinkymark Studio Display"` and `"PanelForge Display"`), while strictly preserving **PanelForge Render Studio**, `metadata.json` `"name"`, existing `localStorage` / workspace format keys (`panelforge-workspace-v1`), `managedByPanelForge`, `logs/panelforge-debug.log`, and `.bat` script filenames.
- **Stage Gina-AI Roadmap Phases 18–24 Without AIDA64 (`BUILD_ROADMAP.md`, `README.md`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Removed remaining AIDA64 mentions and added **Phases 18–24** (*Image Creation Studio*, *Video Studio*, *Music Suite*, *Voice Audio Generation*, *StreamInject Studio*, *Workspace/Agent/LLM Upgrades*, and *Assets/Global Shell/Observability/System Hub*) as **Undecided** (`[ ] Yes / [ ] No / [ ] Maybe later`) stages for 1-by-1 exploration—explicitly excluding all AIDA64 ports/features.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py` passed; final TypeScript `compile_applet`, `lint_applet`, and dev server verification pending next step.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/help/HelpDrawer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/utils/storage.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.103 — 2026-12-16 17:02 UTC — RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### What Changed & Why
- **GIF Story Maker Optimal Model Profiles & Prompt Fidelity (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`):**
  - Updated `DEFAULT_COMFY_SETTINGS` (`still_clip_type: 'sdxl'`, `still_sampler: 'dpmpp_2m_sde'`, `still_scheduler: 'karras'`, `still_steps: 24`, `still_cfg: 6.5`), expanded fallback sampler/scheduler lists (`dpmpp_2m_sde`, `dpmpp_sde`, `beta`, `sgm_uniform`), and added `detectOptimalStillPatch(...)` + **Auto-tune on model switch** (default ON) so selecting `Juggernaut-XL`/`RealVisXL` (`24 steps · CFG 6.5 · dpmpp_2m_sde/karras`), `Lightning/Turbo` (`6 steps · CFG 2.0 · dpmpp_sde/karras`), `Hyper` (`8 steps · CFG 2.5`), `FLUX.1 Dev Q4/FP8` (`16 steps · CFG 3.5 · euler/beta · shift 1.15`), `FLUX.1 Schnell` (`4 steps · CFG 1.0`), or `SD 1.5` (`22 steps · CFG 6.5 · dpmpp_2m/karras`) configures optimal quality, speed, and prompt recognition for 8 GB VRAM.
  - Upgraded `Wan I2V / T2V` presets (`8 steps · CFG 1.0` with speed LoRA, or `12 steps · CFG 5.0` without speed LoRA, `uni_pc/simple`, `shift 8.0`, `512px · 2s · 16fps`), **Tune All for RTX 3070 Ti (8 GB)**, and **Reset to RTX 3070 Ti Optimal**.
  - Updated `_try_comfyui_generate` to encode empty/zeroed negative conditioning on FLUX `CFG 1.0` flows and removed forced generic style buzzwords from `_try_comfyui_animate_ltxv` and `_try_comfyui_wan_i2v` so user prompts are passed verbatim without style drift.
- **PanelForge Render Studio Prompt Purity & Model Auto-Tuning (`src/components/vector/PanelForgeRenderStudio.tsx`):**
  - Cleared the hidden default `selectedStyles` array (`['pf-photorealistic', 'pf-hardware-pod']` -> `[]`) so prompts are sent verbatim unless style presets are explicitly enabled.
  - Expanded `HARDWARE_PROFILES` (`SDXL Quality & Prompt Accuracy 24 steps`, `SDXL Lightning / Turbo 6 steps`, `FLUX.1 Dev Q4/FP8 18 steps`, `SD 1.5 High Speed 22 steps`, `SDXL + Hires.fix 1.5×`) and added `detectForgeProfileForModel(...)` with **Auto-tune** (default ON) on Forge connect and checkpoint switch.
- **Jinky Local LLM RTX 3070 Ti Hardware & Sampling Profiles (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Enabled Flash Attention (`flashAttn: true`) by default across `server.ts` and `JinkyServiceWorkspace.tsx` alongside `ctx=4096` and `threads=6` (Ryzen 5 5600X physical cores).
  - Added `getOptimalJinkyLaunchForModel(...)` so switching models tunes RTX 3070 Ti GPU layers automatically (`ngl=28` for `Qwen2.5-Coder 7B`, `ngl=36` for `Qwen3-8B` / `Gemma-4`), plus a 1-click **RTX 3070 Ti Optimal** launch preset button.
  - Added `getOptimalJinkySampling(...)` in `POST /api/jinky/chat` selecting model- & task-optimal `temperature`, `top_p`, `top_k`, `min_p`, and `repeat_penalty` across `Qwen2.5-Coder`, `Qwen3` (Thinking ON vs `/no_think`), and `Gemma-4`.
- **Roadmap Hardware Profile Baseline (`BUILD_ROADMAP.md`):**
  - Documented the hardware-first RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profile rule for all current studios and future Phases 18–24 (still Undecided for 1-by-1 review).
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn pass.

### Affected Files
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`, `src/components/vector/PanelForgeRenderStudio.tsx`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.104 — 2026-12-16 17:20 UTC — Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### What Changed & Why
- **Full 8-Model Local GGUF Support & Vision `--mmproj` Auto-Pairing (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `getOptimalJinkyLaunchForModel`, `isQwen3ModelIdentifier`, and `getOptimalJinkySampling` to support all 8 local GGUFs installed on the user's machine (`qwen2.5-coder-7b-instruct-q5_k_m`, `gemma-3-12b-it-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, and `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`) with RTX 3070 Ti 8 GB GPU offload counts (`32` for Qwen3.5-9B, `36` for Qwen3-8B/OmniCoder-9B/Gemma-4-E4B, `26` for Gemma-3-12B hybrid offload, `28` for 7B models), `4096` context, `6` Ryzen threads, Flash Attention ON, and family/task-tuned sampling parameters.
  - Added `findMatchingMmprojForModel` wired into `POST /api/jinky/model` and synced `launchMmprojPath` in `JinkyServiceWorkspace.tsx` so switching to multimodal models (`Qwen2.5-VL`, `Qwen3.5`, `Gemma-4`, `Gemma-3`) automatically pairs matching `mmproj` GGUFs and switching to non-vision coder/text models clears any stale `mmprojPath`.
- **Rename Render Studio UI & Docs to `Jinkymark Render Studio` (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`):**
  - Renamed user-facing UI titles, presets (`Jinkymark Photorealistic`, `Jinkymark Style Presets`), viewport captions, sub-tab labels, Help catalog entries, and documentation from `PanelForge Render Studio` to **Jinkymark Render Studio** (strictly preserving `metadata.json` `"name"`, existing `localStorage` keys, and `.bat` script filenames).
- **Phase 18 Roadmap Decisions Recorded (`BUILD_ROADMAP.md`):**
  - Updated **Phase 18 (`Image Studio`)** status to **In Exploration** with user decisions recorded: standalone **top-level navigation tab** (separate from `Jinkymark Render Studio`) supporting all locally installed diffusion checkpoints and all 8 local GGUF models; Phases 18–24 remain unimplemented awaiting user review and phase approval.
- **Dependencies:** No dependency changed.
- **Verification:** `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn verification.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.105 — 2026-12-16 17:40 UTC — Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### What Changed & Why
- **Top-Level `Image Studio` Workspace (`src/App.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`):**
  - Added `Image Studio` as a standalone top-level navigation tab right after `Sensor Panel` (keeping `Jinkymark Render Studio` intact inside `Sensor Panel -> Vector & Textures` and keeping Sensor Panel 100% AIDA64-free).
  - Built the split Studio workspace featuring a top ComfyUI Start/Stop/Refresh/Purge toolbar, truthful RTX 3070 Ti `/system_stats` GPU VRAM + temperature telemetry, Prompt Bar (`Ctrl+Enter` render), Render Viewport / Inpaint Canvas switcher, live ComfyUI WS intermediate preview frames, real `it/s` + ETA step progress bar, CUDA OOM detection overlay with instant **Purge VRAM & Acknowledge**, collapsible measured **VRAM History Graph** SVG + docked **`LiveActivityLogPanel` (`scope="imagestudio"`, `variant="preview-dock"`)** inside the preview container, clickable 16-item **Asset & History Strip** (`jinkymark.imageStudio.history.v1`), and direct **Designer Layer** / **Set Panel BG** integration back into `Sensor Panel -> Designer`.
- **4-Tab Settings Panel & 109 Visual Styles (`src/components/imageStudio/ImageSettingsTabs.tsx`, `src/data/imageStudioStyles.ts`, `src/types/imageStudio.ts`):**
  - Implemented `Setting` (`Quality` 25 / `Speed` 12 / `Extreme Speed` 8 / `Lightning` 4 / `Hyper-SD` 6 presets, 14 Aspect Ratios including `1024×600` Case LCD Wide + Custom `W×H` snapped to 8, Batch Count 1–4, Random/Locked Seed + Copy, Negative Prompt, Pre-queue VRAM Purge), `Style` (4 Intent Profiles: `Photoreal` verbatim default, `Transparent Cutout`, `Watermark Logo`, `Reference Edit`; Search + Clear + all **109 curated styles** across **11 categories**), `Model` (`Checkpoint` / `UNET` / `GGUF` lanes with `Auto-tune RTX 3070 Ti (8 GB)` via `detectOptimalImageModelPatch`, Weight Dtype, DualCLIP/CLIP1/CLIP2, VAE, Multi-LoRA Stack up to 4 slots, and Jinky Vision GGUF readiness readout), and `Advanced` (Steps, CFG, Denoise, Sharpening, Sampler, Scheduler, FLUX Guidance, and live ComfyUI Node Capabilities status grid).
- **Interactive Inpaint Canvas & Input/Vision Tools (`src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/utils/backgroundRemoval.ts`):**
  - Built dual-layer HTML5 `ImageInpaintCanvas` with Upload / Use Active Render, Brush/Eraser, brush size (`4–120px`), overlay colors (`Magenta` / `Red` / `Cyan`), Undo stack (25 strokes), Invert Mask, Clear, live mask coverage `%`, Inpaint Method (`Default` / `Improve Detail` / `Modify Content`), and ComfyUI alpha-mask export.
  - Built `ImageInputDeck` with **4-Slot References** (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS` with per-slot weight & stop-at), **Vary & Upscale** (`Disabled`, `Vary Subtle`, `Vary Strong`, `Upscale 1.5x`, `Upscale 2x`, `Upscale Fast 2x` + `Before` / `After` enhancement order), **Describe Image** (`Photo` / `Anime` via local Jinky `llama-server.exe` + paired `--mmproj` projector with auto-preset apply), and standalone **Flat Background Remover** (`removeTargetColorWithFeather` supporting auto corner sample or custom color hex + click-to-sample eyedropper + Tolerance/Feather sliders + Designer layer export).
- **ComfyUI & Local Vision Backend Service (`image-studio-services.ts`, `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`):**
  - Mounted `registerImageStudioServices` on `/api/image-studio/*` (`catalog`, `vram`, `purge`, `oom/ack`, `stream` SSE + ComfyUI WS `/ws` preview frames & sliding-window `it/s` / ETA + CUDA OOM watcher, `cancel`, `generate` supporting Checkpoint / UNET / GGUF / DualCLIP / Multi-LoRA / FluxGuidance / Inpaint / Vary / ControlNet / IP-Adapter / ReActor FaceSwap / Upscalers / ImageSharpen, and `describe` multimodal Vision endpoint) plus added `'Image Studio'` to `DebugLog` and `'imagestudio'` to `LiveActivityLog`.
- **Feature Catalog & Roadmap Updates (`src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`):**
  - Documented Phase 18 (`Image Studio`) across the offline Help drawer catalog, master catalog, and roadmap (`Decision: Yes · Implementation complete; Windows ComfyUI/llama.cpp runtime test pending`).
- **Dependencies:** No dependency changed.
- **Transfers:** Zero `C:\Gina_AI` files copied or modified.
- **Verification:** `compile_applet`, `lint_applet`, and dev server endpoint verification running in final verification step.

### Affected Files
- Created: `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `image-studio-services.ts`, `src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`
- Modified: `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`, `src/utils/backgroundRemoval.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.106 — 2026-12-17 UTC — Phase 20 Music Studio foundation

Added top-level Music Studio navigation and initial workspace with mode selection, session audio import/playback and activity feed. Engine execution and persistent library are not implemented yet. No dependencies changed. Validation pending.

Affected files: src/App.tsx, src/components/musicStudio/MusicStudioWorkspace.tsx, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md, PHASE_DELIVERY_LOG.md.


## v1.6.107 — 2026-12-17 03:50 UTC — Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### What Changed & Why
- **ACE-Step local connection service (`music-studio-services.ts`, `server.ts`):** Added a local-only status endpoint that checks the existing ACE-Step `/health` and `/v1/model_inventory` endpoints. The API URL defaults to `http://127.0.0.1:8001` and can be overridden with `ACESTEP_API_URL`; the service rejects non-loopback destinations. The endpoint is read-only and never starts ACE-Step, initialises models, allocates GPU memory, or downloads weights.
- **Music Studio connection panel and activity feed (`MusicStudioWorkspace.tsx`, `liveActivityLog.ts`):** Replaced the disconnected-engine placeholder with live connection status, reported API/model initialisation state, detected DiT/LM inventory, manual refresh, and 15-second status polling. Added Music Studio to the shared Live Action Feed scope; connection and import events are logged as real events.
- **Roadmap:** Recorded the user's approval to begin Phase 20 in stages, starting with read-only ACE-Step connectivity. AudioCraft and Demucs remain later stages.
- **Dependencies:** No dependency changed.
- **Cross-project transfers:** Zero files copied from Gina-AI-Assistant; it remains a read-only reference. No Gina_AI local files, Python environments, or models were changed.
- **Validation:** Source changes reviewed against PanelForge `AGENTS.md` and Gina's existing ACE-Step API workflow. Build and Windows runtime validation have not yet been run; pending local sync and user test.

### Affected Files
- Created: `music-studio-services.ts`
- Modified: `server.ts`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/utils/liveActivityLog.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Archive status
- The required exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending. The existing archive is approximately 8.3 MB; the GitHub connector rejected the full-file update before creating a commit. No existing archive content was overwritten. This must be completed through a local Git commit or another verified upload path before the phase is considered fully documented.
- The changelog and archive describe their own updates instead of embedding themselves.


## v1.6.108 — 2026-12-17 UTC — Phase 20.3 Full Music Studio Engine & Workspace Integration

### What Changed & Why
- **Local worker orchestration (music-studio-services.ts):** Expanded the ACE-Step status service with local model inventory, audio import, single-heavy-job enforcement, MusicGen/AudioGen generation requests, Demucs separation requests, and a real ACE-Step singing workflow using /release_task and /query_result. It captures worker logs, polls job state, supports cancellation where the underlying process/API supports it, and serves guarded WAV outputs. Python workers are launched in offline mode; model downloads and dependency installation are never attempted.
- **Music Studio workspace (src/components/musicStudio/MusicStudioWorkspace.tsx):** Connected the workspace to local engine inventory and job endpoints; added MusicGen Small/Medium instrumental controls, AudioGen sound-effects mode, Demucs source selection, audio import, progress/stage/log display, cancellation, output playback and save links. Lyrics-based ACE-Step singing is available, and the AI Lyrics Generator now calls the configured local Jinky/llama-server model, returns editable lyrics and routes them into Text to Song. Cover, extend and edit modes remain explicitly marked pending rather than silently routed to another engine.
- **Truthful debug/activity reporting:** Added Music Studio to server and client Debug Log subsystem lists. Existing Live Action Feed receives real engine inspection, import and job lifecycle events.
- **Help and documentation:** Added Music Studio to the in-app Feature Catalog, master feature catalog, README, and Phase 20 roadmap. Added optional MUSIC_STUDIO_MODELS_DIR, MUSIC_STUDIO_OUTPUT_DIR and MUSIC_STUDIO_PYTHON settings to .env.example.
- **Hardware discipline:** One heavy Music Studio worker can run at a time. The 8 GB RTX 3070 Ti profile keeps MusicGen/AudioGen 1.5B Medium models on CPU by default; MusicGen Small may use CUDA. Model cache checks are read-only. No Python/npm dependency, model, or external project asset was downloaded or installed.
- **Cross-project reuse:** The service can use C:\\Gina_AI\\g_env\\Scripts\\python.exe and C:\\Gina_AI\\models\\audio as read-only fallbacks when present. No Gina-AI-Assistant files, Python packages, environments or model files were copied, installed into or modified.
- **Validation:** Source reviewed and committed to main. TypeScript build/lint, Python worker checks, endpoint checks and Windows runtime execution have not yet been run; all are explicitly pending. The implementation must not be described as runtime-confirmed until those checks are completed.

### Affected Files
- Modified: music-studio-engine.py (8 GB VRAM-safe CPU routing for 1.5B Medium models)
- Modified: music-studio-services.ts (ACE-Step singing task submission, polling and WAV retrieval)
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: server.ts
- Modified: src/utils/debugLog.ts
- Modified: src/data/featureCatalog.ts
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: BUILD_ROADMAP.md
- Modified: .env.example
- Modified: .gitignore (keep Music Studio imports, generated WAVs and stems out of Git)
- Modified: PROJECT_CHANGELOG.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (complete exact-source companion archive; canonical archive is unchanged because its 8.3 MB size exceeds the available GitHub update payload limit)

Dependencies: none changed. Model downloads: none. Runtime/model files: none committed.


## v1.6.109 — 2026-12-17 UTC — Phase 20.4 ACE-Step Cover, Extend & Edit Tasks

### What Changed & Why
- **ACE-Step task service (`music-studio-services.ts`):** Added explicit `cover`, `complete` and `repaint` task support through the existing local `/release_task` + `/query_result` API. Cover and repaint pass an imported source track through `src_audio_path`; continuation passes it through `reference_audio_path`. Added request validation, bounded cover strength and repaint interval validation, operation-specific progress/log messages, and guarded output retrieval. Existing singing behavior remains intact.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Enabled Song Cover, Extend and Edit. Added imported source-track selection, adjustable cover strength, continuation duration, repaint start/end seconds, musical direction prompt, local API readiness checks and real job activity reporting. Existing Track Library imports remain local; unsupported arbitrary file paths are rejected by the service.
- **Documentation/help:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, and `BUILD_ROADMAP.md` to explain the new task modes, required source track, controls and engine routing. Added issue record `MUSIC-002` and delivery log entry.
- **API compatibility:** Task names and parameters were checked against the official ACE-Step 1.5 API documentation. `complete` uses `reference_audio_path`; `cover` and `repaint` use `src_audio_path`.
- **Dependencies/transfers:** No npm/Python dependencies, models or binaries changed. No downloads. No Gina files, environments or models copied or modified.
- **Validation:** Changes committed to GitHub `main`. TypeScript lint/build, Python checks, endpoint tests and Windows ACE-Step runtime/audio-quality validation remain pending. Do not treat as confirmed until those checks pass.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.110 — 2026-12-17 UTC — Phase 20.5 Persistent Music Studio Track Library

### What Changed & Why
- **Local library service (`music-studio-services.ts`):** Added loopback-only track discovery across the Music Studio `imports`, `generated` and `stems` directories. Added a guarded local file-serving endpoint; requested paths must resolve to supported audio files within the Music Studio storage root. Real-path checks reject symlink escapes, and library scanning skips symbolic links. The library returns real file metadata and stable local playback URLs.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Loads the saved track list on workspace startup and refreshes it after completed jobs. Imported tracks now use stable local playback URLs rather than temporary browser object URLs. Generated outputs and stems are rediscovered and can be selected as source audio for cover, continuation, repaint and stem separation.
- **UI/help/docs:** Updated the workspace copy and persistent-library guidance in `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md`. Added issue record `MUSIC-003` and the phase delivery entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build, API route tests, path traversal tests, and Windows persistence/playback validation remain pending.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.111 — 2026-12-17 UTC — Phase 20.6 Musical Presets & Instrumental Routing

### What Changed & Why
- **Music Studio controls (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added the approved 24-genre, 16-mood, 12-vocal-style and 8-tempo/BPM preset selectors. Added an Instrumental-only toggle that clears lyrics and routes to MusicGen rather than ACE-Step singing. Added vocal-style forwarding for ACE-Step while treating `Surprise Me` as no explicit vocal direction. Preserved the existing prompt, duration, guidance and temperature controls. Corrected the submit guard so lyrics-only ACE-Step requests can be submitted without redundant prompt text.
- **In-app Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to describe the preset counts and instrumental routing. Added issue record `MUSIC-004` and the delivery log entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.112 — 2026-12-17 UTC — Phase 20.7 Basic & Expert Text to Song Workspaces

### What Changed & Why
- **Text to Song workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added Basic and Expert modes. Basic presents the common prompt, genre/mood/tempo presets, instrumental toggle, lyrics and duration. Expert progressively exposes engine/model selection, vocal style/language, negative style, guidance and temperature. Switching modes preserves entered settings. Returning to Basic resets engine selection to automatic routing so hidden Expert-only engine choices cannot silently block a Basic request.
- **Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to explain the two workspace levels. Added issue record `MUSIC-005` and the delivery log entry.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`; TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.113 — 2026-12-17 UTC — Development Order Update: Video Studio Standby

### What Changed & Why
- **Video Studio / Phase 19:** Recorded the user's explicit decision to defer Video Studio until the final implementation stage. Its original phase number is retained for traceability, but its execution order is moved after all other phases. It remains on standby; no code, dependencies, models or generation workflows are to be added until all other phases are reviewed and a dedicated hardware/architecture discussion is completed.
- **Hardware design gate:** Documented the current RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline and mandatory review topics: measured VRAM/RAM/disk peaks, realistic clip lengths, segmentation/resumable rendering/stitching, resolution/FPS/frame limits, sequential model loading, CPU fallback/offload, interpolation cost, preflight estimates and OOM recovery. Proposed presets are not presumed safe.
- **Next stage:** Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is designated as the next requirements-review stage. This does not approve implementation or model downloads; licensing, availability, hardware placement, sequential operation and local voice-sample handling must be reviewed first.
- **Project records:** Updated `BUILD_ROADMAP.md` and `README.md`; added `PLAN-001` to `PROJECT_ISSUES_AND_FIXES.md`; updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md`

Validation: documentation/order update only; no application runtime changes.


## v1.6.114 — 2026-12-17 UTC — Phase 21 Voice Audio Generation Requirements Review

### What Changed & Why
- **Repository review:** Confirmed existing Jinky conversation voice support uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT through `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx`. No Bark or XTTS implementation exists; the standalone `UnifiedAudioDeck` remains a future feature.
- **Bark candidate:** Recorded the official Suno MIT/commercial licence, full-model ~12 GB VRAM requirement, small-model/offload options for 8 GB cards, typical ~13–14 second output limit and lack of custom voice cloning. Official source: https://github.com/suno-ai/bark.
- **XTTS v2 licence gate:** Recorded that XTTS v2 weights use CPML, which limits use of both model and outputs to non-commercial purposes. Official terms: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. User confirmation is required before selecting it; a commercial-use requirement means selecting another model.
- **Architecture direction:** Keep UnifiedAudioDeck separate from Jinky conversation voice controls; use sequential heavy-engine residency, CPU Kokoro fallback, resumable short-chunk timeline/export, and explicit local-only voice sample handling.
- **Project records:** Updated `BUILD_ROADMAP.md`, `README.md` and `PROJECT_ISSUES_AND_FIXES.md` (`PLAN-002`); updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Review/documentation only. Phase 21 implementation remains unapproved and unstarted.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md`

No runtime code changed.


## v1.6.115 — 2026-12-17 UTC — Project Licensing & Compliance Documentation Foundation

### What Changed & Why
- **Project source licence:** Added root MIT licence for PanelForge-owned application source code and SPDX metadata in `package.json`. The licence expressly does not relicense third-party components or assets.
- **Documentation licence:** Added CC BY 4.0 terms for original project documentation and Help prose, with exclusions for code, third-party materials, branding and assets.
- **Compliance register:** Added a feature-oriented model/engine licence register distinguishing code, weights, voice packs, assets and output terms. Bark is recorded as MIT/commercial-permitted; XTTS v2 is recorded as CPML/non-commercial-only. Exact licences for multiple existing model assets and dependency trees remain Unverified rather than guessed.
- **Additional documentation:** Added third-party notices, output/content rights guidance, privacy/data handling baseline and security reporting policy.
- **Feature documentation:** Linked licence and rights guidance from README, master feature catalogue and in-app Help catalogue; added mandatory pre-download/pre-activation warning requirements to the roadmap.
- **Outstanding work:** Actual runtime licence status metadata and pre-download/pre-activation warnings still need implementation. Full exact-version model, font, binary, extension and npm transitive dependency audit remains open.
- **Dependencies/transfers:** No dependencies added or installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Documentation-only change; application build and runtime behaviour not tested. Do not treat in-app warning UI as implemented.

### Affected Files
- Created: `LICENSE`
- Created: `LICENSES/DOCUMENTATION-LICENSE.md`
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.116 — 2026-12-17 UTC — Runtime Model Licence Warnings

- **Archive note:** Complete exact snapshots are in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`. Appending them to the 8.29 MB master archive failed at the connector transport layer; `DOC-ARCH-001` records the failure. The master archive append remains outstanding and is not claimed complete.

### What Changed & Why
- Added a shared conservative model licence registry and reusable warning panel. Exact canonical Bark and XTTS v2 identifiers use their documented statuses; every unknown filename defaults to Unverified and is not presented as commercially cleared.
- Added pre-use licence status surfaces to Image Studio (checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE), GIF Story (selected still/video ComfyUI models and supporting artefacts), and Music Studio (active AudioCraft or ACE-Step model).
- Updated in-app Help, model licence register, README, feature catalogue, roadmap, issue history and phase delivery records.
- **Limitations:** This is a first runtime warning layer, not an exact local file-hash/revision audit. Download/import interception, mandatory generation acknowledgement, and coverage of Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and binaries remain outstanding. Do not treat unknown models as commercially permitted.
- **Dependencies/transfers:** No dependencies changed, no models/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Created: `src/utils/modelLicensing.ts`
- Created: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/imageStudio/ImageSettingsTabs.tsx`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.

## v1.6.117 — 2026-12-17 UTC — Extended Runtime Model & Asset Licence Warnings
- **Archive note:** Exact snapshots are stored in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`. The master archive append remains outstanding under `DOC-ARCH-001`; the earlier full-file update attempt failed at the connector transport layer.

### What Changed & Why
- Extended the shared warning component to **Jinkymark Render Studio** (active Forge checkpoint, optional refiner and enabled LoRAs), **Jinky local inference** (selected GGUF and optional mmproj), **Jinky Voice Sidecar** (Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model), and **Font Studio** (per-font card before activation).
- Generalised the warning panel title to cover third-party assets as well as models. Unknown artefacts remain **Unverified — do not assume permission**.
- Updated in-app Help, the model/engine licence register, roadmap, issue history and phase delivery log.
- **Limitations:** No exact file-hash/revision audit has been completed. Download/import interception and mandatory generation acknowledgement remain outstanding. Existing assets are not commercially cleared by this UI.
- **Dependencies/transfers:** No dependencies changed, no models/fonts/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Modified: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/vector/PanelForgeRenderStudio.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`
- Modified: `src/components/fonts/FontStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.118 — 2026-12-17 UTC — Connected Creative Ecosystem Architecture & Recovery Handover
- **What changed:** Documented the platform-wide requirement for compatible assets to move between PanelForge studios, including a shared versioned asset registry, exact-version references, provenance, studio capability contracts, explicit conversion, dependency tracking, Creative Projects and recovery rules.
- **Why:** The user wants to create complete multi-media productions by reusing text, images, GIFs, music, audio, narration and other outputs across studios rather than being limited to isolated feature workflows.
- **Phase alignment:** Defined the shared asset contract as a prerequisite design dependency for Phase 21. Phase 21 remains design/review and not implementation-approved by this entry. Phase 24 remains undecided as the proposed full Asset Library/global integration stage. Phase 19 Video Studio remains the final implementation stage on standby.
- **Constraints preserved:** RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource baseline; serial heavy GPU workloads; preserve native studio projects and source assets; Gina_AI untouched; no dependency/model downloads or transfers; licensing work remains deferred.
- **Handover:** Added a detailed restart checklist and acceptance criteria so another session can resume from the repository without relying on chat history.
- **Dependencies/transfers:** None. Documentation-only.
- **Validation:** GitHub file writes and exact snapshots checked. No build, lint, automated tests or Windows runtime tests were run.

### Affected Files
- Created: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `AGENTS.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.119 — 2026-12-17 UTC — Mandatory Suggestion & Session Handover Continuity

### What Changed & Why
- Added a mandatory workflow rule requiring every material project suggestion, recommendation, decision, approval, deferral, action and stopping point to be documented in the repository during the same work session.
- Added docs/WORK_SESSION_HANDOVER.md with the documentation lifecycle, source-of-truth hierarchy, update matrix, current project/phase state and restart checklist.
- Updated AGENTS.md so future contributors and assistant sessions must follow the rule.
- Updated BUILD_ROADMAP.md and PHASE_DELIVERY_LOG.md to record the rule and exact current status/next action.
- This prevents important requirements and the last completed action from being lost when a conversation ends or context changes.

### Affected Files
- Created: docs/WORK_SESSION_HANDOVER.md
- Modified: AGENTS.md
- Modified: BUILD_ROADMAP.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: PROJECT_CHANGELOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.120 — 2026-12-17 UTC — Project Continuity Rules Apply to Every User-Selected AI

### What Changed & Why
- Extended the mandatory suggestion-to-handover continuity rule to every AI system the user chooses to use with PanelForge, regardless of vendor, model, hosting or interface.
- Explicitly includes ChatGPT, Codex, other coding agents, local/cloud models, IDE agents and AI services used for research, design, implementation, documentation, testing and review.
- Required agents to read the project operating records, verify branch/head and recent history, coordinate concurrent work through Git, preserve approval status, and document capability/access limitations rather than silently bypassing the rules.
- Updated the handover so a different AI or a new conversation can resume from the repository without depending on another agent's memory or chat transcript.
- No AI-specific implementation or model integration is authorised by this documentation change.

### Affected Files
- Modified: AGENTS.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Modified: PROJECT_CHANGELOG.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub file writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.121 — 2026-12-17 UTC — Phase 21 UnifiedAudioDeck Implementation Plan

### What Changed & Why
- Prepared a repository-specific Phase 21 implementation plan covering the minimum shared creative-asset contract/registry, Music Studio publishing, AudioDeck consumption, project/script/speaker/job/take/timeline models, engine adapter gates, hardware/resource management, staged 21.1–21.7 delivery, file-level targets and acceptance/regression tests.
- Linked the plan from the Connected Creative Ecosystem specification and roadmap; recorded PLAN-004 and updated the universal-AI handover with the exact next action.
- **Approval status:** Proposed plan awaiting explicit user approval. Preparing the plan does not authorise Phase 21 implementation, dependency installation, Python package installation or model downloads.
- **Deferred boundaries:** Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred. Jinky conversational voice remains separate.
- **Dependencies/transfers:** None changed. No models, binaries or downloads. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source and documentation inspection only; no build, lint, automated tests, model diagnostics or Windows runtime tests.

### Affected Files
- Created: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.


## v1.6.122 — 2026-12-17 UTC — Phase 21.1 Shared Asset & AudioDeck Project Foundations

### User Approval & Scope
- The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This version implements the first Stage 21.1 backend foundation only; later stages remain gated.

### What Changed & Why
- Added shared creative asset and AudioDeck project/job/take/event/resource-gate TypeScript contracts; project files persist an initial generation-job collection.
- Added a local-only shared asset registry with server-internal registration constrained to approved studio storage roots, realpath checks, SHA-256 hashes, immutable path/version behaviour, public metadata that excludes absolute storage paths, metadata/content routes and explicit hash verification.
- Integrated Music Studio imports and completed generated outputs/stems with the shared registry without moving or rewriting their source files. Registration failures are surfaced in Music Studio job/import logs as warnings, not misreported as generation failures.
- Added local-only AudioDeck project create/list/read/update APIs using schema-v1 JSON projects, atomic replacement and backup copies on updates. Unsupported schemas are rejected without saving.
- Registered the services in `server.ts`; documented optional storage overrides and excluded local registry/project data from Git.
- Updated the implementation plan, Connected Creative Ecosystem specification, roadmap, feature catalogue, README, issue record and handover so every AI can resume from this exact point.

### Explicitly Not Included
- No AudioDeck UI, script editor, speaker editor, voice engine, generation queue, audio timeline, conversion/export workflow or full Asset Library UI.
- No dependency, Python package, model, binary, download or cross-project transfer. Jinky conversational voice and Gina_AI remain untouched.
- Phase 19 Video Studio remains final-stage standby; Phase 24 remains undecided; licensing work remains deferred.

### Validation
- GitHub source writes and read-back were verified.
- No build, lint, automated API tests, Windows runtime/integration tests or model diagnostics were run. In line with the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress.

### Affected Files
- Created: `src/types/creativeAssets.ts`
- Created: `src/types/unifiedAudioDeck.ts`
- Created: `creative-asset-services.ts`
- Created: `unified-audio-deck-services.ts`
- Modified: `server.ts`
- Modified: `music-studio-services.ts`
- Modified: `.env.example`
- Modified: `.gitignore`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.123 — 2026-12-17 UTC — Project-wide UI Explanations & Discoverability Standard

### What Changed & Why
- Recorded the user's approval for a project-wide requirement that tabs, sections, controls and workflows explain what they are and what they do.
- Created `docs/UI_EXPLANATION_STANDARDS.md` defining when to use tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides.
- Used the user's Local GGUF Model Selector tooltip as the reference example: explain both the model discovery action and the reason Jinky is stopped before switching.
- Required accurate, concise and accessible explanations, with essential warnings/instructions available beyond hover-only text.
- Made explanation coverage part of new-feature acceptance and incremental existing-UI review. A full audit remains outstanding and is not claimed complete.
- Updated project rules, roadmap, feature catalogue, README, issue history and handover so every AI can follow the requirement.

### Affected Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.
Validation: GitHub writes and read-back verified. No UI source changes, build, lint, automated tests or Windows runtime tests were performed.


## v1.6.124 — 2026-12-17 UTC — Phase 21.2 Script & Speaker Management Foundation

### What Changed & Why
- Added project-persisted script rows with stable identity, scene association/order, spoken text, optional speaker assignment, language, pronunciation override map, delivery notes, pause duration and draft/ready state.
- Expanded speaker profiles with optional language/accent fields while retaining future voice-profile and reference-asset fields.
- Added the Unified AudioDeck workspace to the main navigation with project create/open, scene/chapter management, script row editing, speaker library and row assignment.
- Used contextual InfoTooltip explanations and plain-language UI copy; explicitly disclosed that speech generation, voice cloning, timeline editing and export are not yet available.
- Preserved schema version 1 and normalised older project files with an empty scriptRows array on read; no project is rewritten simply by opening it.
- Updated the Phase 21 plan, roadmap, feature catalogue, README, issue history, delivery log and handover.

### Affected Files
- Created: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/App.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and read-back verified. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.125 — 2026-12-17 UTC — AudioDeck Script Editing and Integrity Safeguards

### What Changed & Why
- Added scene/chapter rename, reorder and deletion with explicit confirmation when script rows will also be removed from the current unsaved project state.
- Added script-row reordering, pronunciation override editing, and Draft/Ready review state.
- Improved speaker assignment visibility and confirmed speaker removal, clearing affected row assignments in the current editor state.
- Added server-side validation for unique IDs, scene/speaker references, field bounds, pause values, row status, pronunciation maps and continuous scene/row ordering. Invalid projects are rejected before persistence.
- Expanded UI explanations and aligned the feature catalogue, README, roadmap, Phase 21 plan, issue history, delivery log and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: source review and GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.126 — 2026-12-17 UTC — AudioDeck Engine Discovery and Resource Preflight

### User direction and decision
The user authorised autonomous continuation of the approved Unified AudioDeck scope through completion and readiness for Phase 22, with sensible implementation suggestions added without seeking confirmation for each item. This supersedes prior per-stage confirmation gates for the already-approved Phase 21 scope. Existing project-wide constraints remain: licensing implementation deferred, no unverified commercial-clearance claims, Video Studio last/on standby, preserve Jinky voice chat, and defer comprehensive testing to the final implementation test window.

### What Changed & Why
- Added a typed engine descriptor and licence-status contract for AudioDeck engine inventory.
- Added local-only engine discovery for the existing Kokoro ONNX CPU sidecar through its loopback `/health` endpoint. It does not start, stop or modify Jinky's sidecar.
- Reports ready/offline/missing-dependency/missing-model/error states, available voice IDs and inferred languages from actual sidecar health data.
- Marks the exact Kokoro model and voice pack **Unverified**, with a clear warning against assuming commercial-use or redistribution permission.
- Added a resource preflight endpoint with measured host RAM from Node OS APIs, conservative default mode and explicitly unavailable GPU telemetry (null values, not estimates).
- Restricts the configured voice-engine endpoint to HTTP loopback addresses; no remote endpoint or cloud upload is permitted by this adapter.
- Added the AudioDeck Engines & Resources tab with a manual refresh action and licence warning.
- Fixed an unescaped apostrophe in the AudioDeck feature-catalogue how-to string discovered during source review.

### Affected Files
- Created: `audiodeck-engine-services.ts`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `server.ts`
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

Dependencies: none. Downloads: none. Cross-project transfers: none. Existing Jinky sidecar source and runtime behaviour were not modified.

Validation: GitHub source writes and read-back only. No build, lint, API or Windows runtime tests were run; comprehensive validation remains deferred to the end of implementation.

## v1.6.127 — 2026-12-17 UTC — Unified AudioDeck Full Source Implementation
### What Changed & Why
- Completed the remaining AudioDeck source stages: typed local Kokoro adapter, shared serial resource scheduler, persistent resource modes, chunked speech generation/recovery, non-destructive timeline, waveform and synchronized preview, local audio import, FFmpeg master/track/clip export, portable ZIP bundle export/import, backup restore and Music Studio handoff.
- Added licensing metadata propagation to shared assets, generated takes and derived exports. Exact Kokoro model/voice rights remain Unverified; non-commercial-only source restrictions propagate.
- Expanded contextual explanations, feature catalogue, README, connected ecosystem docs, roadmap, issue/delivery records and AI handover so another AI can resume from repository state.
### Affected Files
- Created: audiodeck-engine-adapters.ts
- Created: audiodeck-resource-manager.ts
- Created: audiodeck-export-services.ts
- Created: src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- Created: src/components/unifiedAudioDeck/AudioWaveform.tsx
- Modified: unified-audio-deck-services.ts
- Modified: audiodeck-engine-services.ts
- Modified: creative-asset-services.ts
- Modified: server.ts
- Modified: src/types/unifiedAudioDeck.ts
- Modified: src/types/creativeAssets.ts
- Modified: src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: src/App.tsx
- Modified: src/data/featureCatalog.ts
- Modified: .env.example
- Modified: docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- Modified: docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- Modified: BUILD_ROADMAP.md
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

Dependencies/models/downloads/transfers: none. No Jinky sidecar source, Gina_AI or model files changed.
Validation: GitHub write/read-back and static source review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model synthesis and hardware stress tests remain pending the agreed final test window.


## v1.6.128 — 2026-12-17 UTC — AudioDeck Generate Uses Current Editor State

### What Changed & Why
- Fixed the Generate take action to save the current AudioDeck project before queueing synthesis. A take now uses the exact text, Ready state, speaker, language, pause and pronunciation settings currently shown in the editor; a failed save prevents queueing.
- Corrected the pronunciation override tooltip to describe the existing whole-word, case-insensitive replacement behaviour applied before local synthesis.
- Recorded the issue and final-audit checkpoint in the issue history and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI source/runtime untouched. Validation: GitHub read-back and static source review only; full final test matrix remains pending.


## v1.6.129 — 2026-12-17 UTC — AudioDeck Voice-Direction Capability Clarity
- Added contextual explanations that accent/voice notes and per-row delivery notes are preserved as metadata but are not applied by the current Kokoro adapter.
- Updated feature catalogue, README, Phase 21 plan, issue history, delivery log and handover.
- No dependencies, models, downloads or cross-project transfers changed. No Jinky or Gina_AI changes.
- Validation: GitHub read-back/static review only; final build, lint, API and Windows runtime tests remain pending.


v1.6.129 affected files:
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`


## v1.6.130 — 2026-12-17 UTC — Validate AudioDeck Voice Selection Before Queueing
- Reject a selected/default Kokoro voice ID before job creation when it is absent from the live local inventory.
- Give actionable guidance to refresh Engines & Resources and choose a detected voice.
- No dependencies, models, downloads, transfers, Jinky or Gina_AI changes.
- Validation: GitHub source write/read-back only; runtime tests remain pending.

Affected files:
- Modified: `unified-audio-deck-services.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`


## v1.6.131 — 2026-12-17 UTC — Add Automated TypeScript and Build Validation
- Added a GitHub Actions workflow for Node 22, locked dependency installation, TypeScript validation and production Vite build. It runs for pushes and pull requests to main and supports manual dispatch.
- Uses read-only repository permissions and cancels superseded runs.
- Workflow state is active; no run result is available yet, so no CI pass is claimed.
- No project dependencies, models, downloads or transfers changed.

Affected files:
- Created: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`


## v1.6.132 — 2026-12-17 UTC — AudioDeck Integration Tests and Passing CI
### What Changed & Why
- Added a repeatable AudioDeck API integration test suite covering project create/save/reopen, invalid scene references, unavailable voice rejection, mock local Kokoro synthesis, generated WAV asset registration/content resolution and portable ZIP export/import with asset remapping.
- Added `npm run test:audiodeck` and included it in the GitHub Actions validation workflow.
- Corrected `package-lock.json` so the already-declared `playwright-core@1.66.0` dependency is represented in the root dependency list and package metadata; no dependency version was added or upgraded.
- Fixed TypeScript inference for the generation job's Unverified licence status literal.
- Recorded initial CI failures and their fixes in the additive issue history.

### Affected Files
- Created: `tests/unified-audio-deck-api.test.ts`
- Modified: `package.json`
- Modified: `package-lock.json`
- Modified: `unified-audio-deck-services.ts`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`

Dependencies/models/downloads/transfers: no new dependency or version; lock metadata synchronized for existing Playwright Core declaration. No models/downloads/transfers. Jinky and Gina_AI untouched.

Validation: GitHub Actions run `50006448839` passed `npm ci`, `npm run lint`, 5/5 `npm run test:audiodeck` tests, and `npm run build`; npm audit reported 0 vulnerabilities. Windows/model/FFmpeg/hardware acceptance remains pending.

```
