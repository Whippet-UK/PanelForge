import path from 'path';

export interface StoredZipFileEntry {
  name: string;
  data: Buffer;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    }
    table[n] = value >>> 0;
  }
  return table;
})();

export function crc32Buffer(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function isSafeZipEntryPath(value: string): boolean {
  if (!value || value.length > 500 || value.startsWith('/') || value.includes('\\') || value.includes('\u0000') || /^[a-z]:/i.test(value)) {
    return false;
  }
  const parts = value.split('/');
  const reservedWindowsName = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
  if (parts.some(part => !part || part === '.' || part === '..' || part.length > 240 ||
      /[<>:"|?*]/.test(part) || /[. ]$/.test(part) || reservedWindowsName.test(part))) {
    return false;
  }
  return path.posix.normalize(value) === value;
}

/**
 * Pure-Node uncompressed (STORE) classic ZIP builder for bounded creative deliverables
 * (static website starters, offline HTML5 games). Never touches the filesystem.
 */
export function buildStoredZipBuffer(entries: readonly StoredZipFileEntry[]): Buffer {
  if (!entries.length || entries.length > 65535) {
    throw new Error('ZIP archive contains an unsupported number of entries.');
  }
  const seen = new Set<string>();
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    if (!isSafeZipEntryPath(entry.name)) {
      throw new Error(`Unsafe ZIP entry path rejected: ${entry.name.slice(0, 80)}`);
    }
    if (seen.has(entry.name)) {
      throw new Error(`Duplicate ZIP entry rejected: ${entry.name}`);
    }
    seen.add(entry.name);

    const name = Buffer.from(entry.name, 'utf8');
    const data = entry.data;
    if (data.length > 0xffffffff || offset > 0xffffffff) {
      throw new Error('ZIP archive exceeds classic 4 GiB limits.');
    }
    const crc = crc32Buffer(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  if (offset > 0xffffffff || centralSize > 0xffffffff) {
    throw new Error('ZIP archive exceeds classic 4 GiB limits.');
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, end]);
}
