import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_UNREAL_DIR,
  DEFAULT_UNREAL_MCP_ENDPOINT,
  buildCouchToCartelUprojectJson,
  buildUnrealMcpStarterPrompts,
  probeUnrealMcpEndpoint,
  resolveUnrealEditorExeFromDir,
  scaffoldCouchToCartelUnrealProject,
  validateUnrealInstallDir,
  validateUnrealProjectPath,
} from '../server/services/jinky-unreal-mcp.ts';
import {
  isExternalToolId,
  matchExternalToolCommand,
  processNameMatchesTool,
} from '../server/services/jinky-external-tools.ts';

test('Unreal Engine 5.9 external tool aliases and process matching work', () => {
  assert.equal(isExternalToolId('unreal'), true);
  assert.equal(processNameMatchesTool('unreal', 'UnrealEditor.exe'), true);
  assert.equal(processNameMatchesTool('unreal', 'UnrealEditor-Win64-Debug.exe'), true);
  assert.equal(processNameMatchesTool('unreal', 'notepad.exe'), false);
  assert.deepEqual(matchExternalToolCommand('open unreal'), { action: 'open', toolId: 'unreal' });
  assert.deepEqual(matchExternalToolCommand('Jinky, launch UE 5.9!'), { action: 'open', toolId: 'unreal' });
  assert.deepEqual(matchExternalToolCommand('switch to Unreal Engine 5.9'), { action: 'switch', toolId: 'unreal' });
  assert.deepEqual(matchExternalToolCommand('close ue5'), { action: 'close', toolId: 'unreal', force: false });
  assert.deepEqual(matchExternalToolCommand('/tool open unreal'), { action: 'open', toolId: 'unreal' });
  assert.equal(matchExternalToolCommand('write a Blueprint for Unreal Engine 5.9 inventory'), null);
});

test('UE 5.9 install folder, exe resolution, and .uproject validation enforce safe paths', () => {
  assert.equal(DEFAULT_UNREAL_DIR, 'D:\\Epic Games\\UE_5.9');
  assert.equal(DEFAULT_UNREAL_MCP_ENDPOINT, 'http://127.0.0.1:8000/mcp');
  assert.equal(
    resolveUnrealEditorExeFromDir('D:\\Epic Games\\UE_5.9'),
    'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
  );
  assert.equal(
    resolveUnrealEditorExeFromDir('D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe'),
    'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
  );
  assert.equal(validateUnrealInstallDir('relative/path'), null);
  assert.equal(validateUnrealInstallDir('-flagInjection'), null);
  assert.equal(validateUnrealProjectPath(''), '');
  assert.equal(validateUnrealProjectPath('D:\\Projects\\C2C\\CouchToCartel.uproject'), 'D:\\Projects\\C2C\\CouchToCartel.uproject');
  assert.equal(validateUnrealProjectPath('D:\\Projects\\C2C\\not_a_project.exe'), null);
  assert.equal(validateUnrealProjectPath('-exec=evil.uproject'), null);
});

test('UE 5.9 MCP probe rejects non-loopback endpoints', async () => {
  const res = await probeUnrealMcpEndpoint('http://example.com:8000/mcp');
  assert.equal(res.reachable, false);
  assert.equal(res.health, 'error');
});

test('scaffoldCouchToCartelUnrealProject writes valid .uproject with ModelContextProtocol enabled and shared world_seed.json', async () => {
  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-ue59-test-'));
  try {
    const out = await scaffoldCouchToCartelUnrealProject(tempBase, 'couch-to-cartel-ue59');
    assert.ok(out.uprojectPath.startsWith(tempBase + path.sep));
    const uproject = JSON.parse(await fs.readFile(out.uprojectPath, 'utf8')) as {
      EngineAssociation: string;
      Plugins: Array<{ Name: string; Enabled: boolean }>;
    };
    assert.equal(uproject.EngineAssociation, '5.9');
    assert.ok(uproject.Plugins.some((p) => p.Name === 'ModelContextProtocol' && p.Enabled === true));

    const worldSeed = JSON.parse(
      await fs.readFile(path.join(out.projectDir, 'Content', 'Data', 'world_seed.json'), 'utf8'),
    ) as { properties: unknown[]; countries: unknown[]; rivals: unknown[] };
    assert.equal(worldSeed.properties.length, 5);
    assert.equal(worldSeed.countries.length, 3);
    assert.equal(worldSeed.rivals.length, 4);

    assert.ok(buildCouchToCartelUprojectJson().includes('ModelContextProtocol'));
    assert.ok(buildUnrealMcpStarterPrompts().length >= 5);
  } finally {
    await fs.rm(tempBase, { recursive: true, force: true });
  }
});
