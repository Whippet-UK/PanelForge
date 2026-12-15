import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const parts = [0,1,2].map(i => fs.readFileSync(path.join(dir, `server.part${i}.txt`), 'utf8'));
fs.writeFileSync(path.join(root, 'server.ts'), parts.join(''), 'utf8');
console.log('Rebuilt server.ts', parts.reduce((a,b)=>a+b.length,0), 'chars');
