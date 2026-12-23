import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const parts = [];
for (let i = 0; i < 20; i++) {
  const p = path.join(dir, `server.b64.${i}.txt`);
  if (!fs.existsSync(p)) break;
  parts.push(fs.readFileSync(p, 'utf8').trim());
}
const buf = Buffer.from(parts.join(''), 'base64');
fs.writeFileSync(path.join(root, 'server.ts'), buf);
console.log('Restored server.ts', buf.length, 'bytes from', parts.length, 'chunks');
