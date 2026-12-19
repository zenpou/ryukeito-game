// Each terrain value occupies one playable cell. Feather its boundary against the
// surrounding cells while keeping the centre an exact match for the simulation.
const drawIslandGround = (() => {
  const textureNames = ['water', 'sand', 'grass', 'marsh', 'mountain_floor', 'stream', 'grass_winter'];
  const textures = textureNames.map(name => {
    const image = new Image();
    image.src = '../assets/img/tiles/' + name + '.png';
    return image;
  });
  const textureSize = 24;
  const maskSize = 8;
  const paintOrder = [2, 3, 4, 1, 0, 5];
  let map, cold, ground;

  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function makeMask(terrain, width, height, type, mask) {
    const context = mask.getContext('2d');
    const pixels = context.createImageData(mask.width, mask.height);
    const earlier = new Uint8Array(6);
    for (const id of paintOrder) {
      if (id === type) break;
      earlier[id] = 1;
    }
    // Keep coastlines and river banks inside their playable cells, with a
    // gently irregular contour between cell centres.
    const ripple = t => 0.16 * Math.sin(t * 0.63 + 0.9) + 0.09 * Math.sin(t * 1.36) + 0.045 * Math.cos(t * 2.8);
    const bank = Float32Array.from({length:mask.width}, (_, x) => ripple((x + 0.5) / maskSize));
    for (let y = 0; y < mask.height; y++) {
      const row = (y + 0.5) / maskSize - 0.5;
      const bend = ripple(row + 13.2);
      for (let x = 0; x < mask.width; x++) {
        const py = row + bank[x], px = (x + 0.5) / maskSize - 0.5 + bend;
        const top = Math.floor(py);
        const upper = Math.max(0, top) * width;
        const lower = Math.min(height - 1, top + 1) * width;
        const fy = py - top;
        const left = Math.floor(px);
        const a = Math.max(0, left), b = Math.min(width - 1, left + 1);
        const fx = px - left;
        const tl = terrain[upper + a], tr = terrain[upper + b];
        const bl = terrain[lower + a], br = terrain[lower + b];
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        const current = (tl === type) * wa + (tr === type) * wb + (bl === type) * wc + (br === type) * wd;
        if (!current) continue;
        // At the shore, sand must meet water directly without the base grass
        // showing through the two translucent edges.
        const previous = earlier[tl] * wa + earlier[tr] * wb + earlier[bl] * wc + earlier[br] * wd;
        const coverage = current / (current + previous);
        // A slightly wider stream keeps diagonally adjacent river cells connected.
        const start = type === 5 ? 0.27 : 0.36;
        pixels.data[(y * mask.width + x) * 4 + 3] = Math.max(0, Math.min(255, (coverage - start) * 920));
      }
    }
    context.putImageData(pixels, 0, 0);
  }

  function fillTexture(context, image, width, height) {
    // Repeat each pixel-art texture over three cells at the starting zoom.
    const tile = surface(textureSize * 3, textureSize * 3);
    const tileContext = tile.getContext('2d');
    tileContext.imageSmoothingEnabled = false;
    tileContext.drawImage(image, 0, 0, tile.width, tile.height);
    context.fillStyle = context.createPattern(tile, 'repeat');
    context.fillRect(0, 0, width, height);
  }

  function bake(terrain, width, height, winter) {
    const canvas = surface(width * textureSize, height * textureSize);
    const base = canvas.getContext('2d', {alpha:false});
    const layer = surface(canvas.width, canvas.height);
    const paint = layer.getContext('2d');
    const mask = surface(width * maskSize, height * maskSize);
    fillTexture(base, textures[winter ? 6 : 2], canvas.width, canvas.height);
    for (const type of paintOrder.slice(1)) {
      makeMask(terrain, width, height, type, mask);
      paint.globalCompositeOperation = 'source-over';
      fillTexture(paint, textures[type], canvas.width, canvas.height);
      paint.globalCompositeOperation = 'destination-in';
      paint.drawImage(mask, 0, 0, canvas.width, canvas.height);
      base.drawImage(layer, 0, 0);
    }
    // Release large scratch buffers on memory-constrained mobile browsers.
    layer.width = mask.width = 1;
    return canvas;
  }

  return function drawIslandGround(context, terrain, width, height, winter, x0, y0, x1, y1) {
    if (terrain !== map || winter !== cold) {
      if (!textures.every(image => image.complete && image.naturalWidth)) return false;
      if (ground) ground.width = 1;
      ground = bake(terrain, width, height, winter);
      map = terrain;
      cold = winter;
    }
    const columns = x1 - x0 + 1, rows = y1 - y0 + 1;
    if (columns > 0 && rows > 0) {
      context.drawImage(ground, x0 * textureSize, y0 * textureSize, columns * textureSize, rows * textureSize,
                        x0, y0, columns, rows);
    }
    return true;
  };
})();
