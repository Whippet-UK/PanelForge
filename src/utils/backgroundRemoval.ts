/** Removes a flat, edge-connected background from a local image without uploading it. */
export async function removeUniformImageBackground(source: Blob | string, tolerance = 42): Promise<string> {
  const blob = typeof source === 'string'
    ? await (await fetch(source)).blob()
    : source;
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height } = bitmap;
    if (width * height > 20_000_000) throw new Error('Image is too large to process in the browser (maximum 20 megapixels).');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not start the image editor.');
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, width, height);
    const { data } = image;
    const cornerPoints = [
      [0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1],
    ];
    const background = [0, 0, 0];
    let samples = 0;
    for (const [x, y] of cornerPoints) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      background[0] += data[i];
      background[1] += data[i + 1];
      background[2] += data[i + 2];
      samples++;
    }
    if (samples === 0) return canvas.toDataURL('image/png');
    background[0] /= samples;
    background[1] /= samples;
    background[2] /= samples;
    const threshold = Math.max(1, Math.min(180, tolerance)) * Math.sqrt(3);
    const count = width * height;
    const visited = new Uint8Array(count);
    const queue = new Uint32Array(count);
    let head = 0;
    let tail = 0;
    const add = (index: number) => {
      if (visited[index]) return;
      visited[index] = 1;
      queue[tail++] = index;
    };
    for (let x = 0; x < width; x++) { add(x); add((height - 1) * width + x); }
    for (let y = 1; y < height - 1; y++) { add(y * width); add(y * width + width - 1); }
    while (head < tail) {
      const pixel = queue[head++];
      const offset = pixel * 4;
      if (data[offset + 3] === 0) continue;
      const dr = data[offset] - background[0];
      const dg = data[offset + 1] - background[1];
      const db = data[offset + 2] - background[2];
      if (Math.sqrt(dr * dr + dg * dg + db * db) > threshold) continue;
      data[offset + 3] = 0;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      if (x > 0) add(pixel - 1);
      if (x + 1 < width) add(pixel + 1);
      if (y > 0) add(pixel - width);
      if (y + 1 < height) add(pixel + width);
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [255, 255, 255];
}

/** Removes a flat or user-picked target color background with smooth distance feathering. */
export async function removeTargetColorWithFeather(
  source: Blob | string,
  options: {
    targetHex?: string;
    autoCornerSample?: boolean;
    tolerance?: number;
    feather?: number;
  } = {},
): Promise<string> {
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height } = bitmap;
    if (width * height > 20_000_000) {
      throw new Error('Image exceeds 20 megapixels limit.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not initialize canvas 2D context.');
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, width, height);
    const { data } = image;

    let bg: [number, number, number] = hexToRgb(options.targetHex ?? '#ffffff');
    if (options.autoCornerSample) {
      const corners = [
        [0, 0],
        [width - 1, 0],
        [0, height - 1],
        [width - 1, height - 1],
      ];
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (const [cx, cy] of corners) {
        const idx = (cy * width + cx) * 4;
        if (data[idx + 3] === 0) continue;
        r += data[idx];
        g += data[idx + 1];
        b += data[idx + 2];
        count++;
      }
      if (count > 0) bg = [r / count, g / count, b / count];
    }

    const tol = Math.max(1, Math.min(180, options.tolerance ?? 36)) * Math.sqrt(3);
    const featherRange = Math.max(0, Math.min(40, (options.feather ?? 4) * 3)) * Math.sqrt(3);
    const maxDist = tol + featherRange;
    const count = width * height;
    const visited = new Uint8Array(count);
    const queue = new Uint32Array(count);
    let head = 0;
    let tail = 0;

    const add = (index: number) => {
      if (visited[index]) return;
      visited[index] = 1;
      queue[tail++] = index;
    };

    if (options.autoCornerSample) {
      for (let x = 0; x < width; x++) {
        add(x);
        add((height - 1) * width + x);
      }
      for (let y = 1; y < height - 1; y++) {
        add(y * width);
        add(y * width + width - 1);
      }
      while (head < tail) {
        const pixel = queue[head++];
        const offset = pixel * 4;
        if (data[offset + 3] === 0) continue;
        const dr = data[offset] - bg[0];
        const dg = data[offset + 1] - bg[1];
        const db = data[offset + 2] - bg[2];
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist > maxDist) continue;
        if (dist <= tol) {
          data[offset + 3] = 0;
        } else if (featherRange > 0) {
          const factor = (dist - tol) / featherRange;
          data[offset + 3] = Math.round(data[offset + 3] * Math.max(0, Math.min(1, factor)));
        }
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        if (x > 0) add(pixel - 1);
        if (x + 1 < width) add(pixel + 1);
        if (y > 0) add(pixel - width);
        if (y + 1 < height) add(pixel + width);
      }
    } else {
      for (let i = 0; i < count; i++) {
        const offset = i * 4;
        if (data[offset + 3] === 0) continue;
        const dr = data[offset] - bg[0];
        const dg = data[offset + 1] - bg[1];
        const db = data[offset + 2] - bg[2];
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= tol) {
          data[offset + 3] = 0;
        } else if (featherRange > 0 && dist <= maxDist) {
          const factor = (dist - tol) / featherRange;
          data[offset + 3] = Math.round(data[offset + 3] * Math.max(0, Math.min(1, factor)));
        }
      }
    }

    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

