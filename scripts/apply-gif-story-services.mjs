import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { applyServerPatch, alreadyPatched, GOOD_SERVER_SHA } from './gif-story-patch-lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const serverPath = path.join(root, 'server.ts');

const base = fs.readFileSync(serverPath, 'utf8');
if (base.trim() === 'PLACEHOLDER' || base.length < 1000 || base.includes('Temporary bootstrap')) {
  console.error('server.ts is a placeholder/bootstrap. Download the good base first:');
  console.error('  curl -L -o server.ts https://raw.githubusercontent.com/Whippet-UK/PanelForge/' + GOOD_SERVER_SHA + '/server.ts');
  process.exit(1);
}
if (alreadyPatched(base)) {
  console.log('Already patched.');
  process.exit(0);
}
if (!fs.existsSync(path.join(root, 'gif-story-services.ts'))) {
  console.error('gif-story-services.ts is missing next to server.ts - copy it from the update first.');
  process.exit(1);
}
fs.writeFileSync(serverPath, applyServerPatch(base), 'utf8');
console.log('Patched server.ts successfully.');
