// Each terrain value occupies one playable cell. Feather its boundary against the
// surrounding cells while keeping the centre an exact match for the simulation.
const drawIslandGround = (() => {
  const textureNames = ['water', 'sand', 'grass', 'marsh', 'mountain_floor', 'stream', 'grass_winter'];
  const textures = textureNames.map(name => {
    const image = new Image();
    image.src = 'assets/img/tiles/' + name + '.png';
    return image;
  });
  const textureSize = 24;
  const maskSize = 8;
  const paintOrder = [2, 3, 4, 1, 0, 5];
  let map, cold, cover, ground;

  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  // One pass over the map builds the masks of every painted type. Pixels whose
  // four surrounding cells agree (most of the map) need no blending at all.
  function makeMasks(terrain, width, height) {
    const w = width * maskSize, h = height * maskSize;
    const masks = paintOrder.slice(1).map(type => {
      const canvas = surface(w, h), context = canvas.getContext('2d');
      return {type, canvas, context, pixels: context.createImageData(w, h), x0: w, y0: h, x1: -1, y1: -1};
    });
    const alpha = [];
    for (const m of masks) alpha[m.type] = m.pixels.data;
    const rank = [];
    paintOrder.forEach((type, k) => { rank[type] = k; });
    // Keep coastlines and river banks inside their playable cells, with a
    // gently irregular contour between cell centres.
    const ripple = t => 0.16 * Math.sin(t * 0.63 + 0.9) + 0.09 * Math.sin(t * 1.36) + 0.045 * Math.cos(t * 2.8);
    const bank = Float32Array.from({length:w}, (_, x) => ripple((x + 0.5) / maskSize));
    for (let y = 0; y < h; y++) {
      const row = (y + 0.5) / maskSize - 0.5;
      const bend = ripple(row + 13.2);
      for (let x = 0; x < w; x++) {
        const py = row + bank[x], px = (x + 0.5) / maskSize - 0.5 + bend;
        const top = Math.floor(py), left = Math.floor(px);
        const upper = Math.max(0, top) * width;
        const lower = Math.min(height - 1, top + 1) * width;
        const a = Math.max(0, left), b = Math.min(width - 1, left + 1);
        const tl = terrain[upper + a], tr = terrain[upper + b];
        const bl = terrain[lower + a], br = terrain[lower + b];
        const at = (y * w + x) * 4 + 3;
        if (tl === tr && tl === bl && tl === br) {
          if (alpha[tl]) alpha[tl][at] = 255;
          continue;
        }
        const fy = py - top, fx = px - left;
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        for (const type of [tl, tr, bl, br]) {
          if (!alpha[type]) continue;
          const current = (tl === type) * wa + (tr === type) * wb + (bl === type) * wc + (br === type) * wd;
          if (!current) continue;
          // At the shore, sand must meet water directly without the base grass
          // showing through the two translucent edges.
          const own = rank[type];
          const previous = (rank[tl] < own) * wa + (rank[tr] < own) * wb + (rank[bl] < own) * wc + (rank[br] < own) * wd;
          const coverage = current / (current + previous);
          // A slightly wider stream keeps diagonally adjacent river cells connected.
          const start = type === 5 ? 0.27 : 0.36;
          alpha[type][at] = Math.max(0, Math.min(255, (coverage - start) * 920));
        }
      }
    }
    // Note where each type occurs, so that only that part of the map is painted.
    for (const m of masks) {
      const data = m.pixels.data;
      for (let y = 0, at = 3; y < h; y++) for (let x = 0; x < w; x++, at += 4) {
        if (!data[at]) continue;
        if (x < m.x0) m.x0 = x;
        if (x > m.x1) m.x1 = x;
        if (y < m.y0) m.y0 = y;
        m.y1 = y;
      }
      m.context.putImageData(m.pixels, 0, 0);
    }
    return masks.filter(m => m.x1 >= 0);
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

  // Everything except the grass looks the same all year, so it is painted once
  // per map onto a transparent sheet.
  function bakeCover(terrain, width, height) {
    const canvas = surface(width * textureSize, height * textureSize);
    const cover = canvas.getContext('2d');
    const layer = surface(canvas.width, canvas.height);
    const paint = layer.getContext('2d');
    const scale = textureSize / maskSize;
    for (const {type, canvas: mask, x0, y0, x1, y1} of makeMasks(terrain, width, height)) {
      // One spare mask pixel on each side for the smoothed edge.
      const left = Math.max(0, x0 - 1) * scale, top = Math.max(0, y0 - 1) * scale;
      const wide = Math.min(mask.width, x1 + 2) * scale - left, tall = Math.min(mask.height, y1 + 2) * scale - top;
      paint.save();
      paint.beginPath();
      paint.rect(left, top, wide, tall);
      paint.clip();
      fillTexture(paint, textures[type], canvas.width, canvas.height);
      paint.globalCompositeOperation = 'destination-in';
      paint.drawImage(mask, 0, 0, canvas.width, canvas.height);
      paint.restore();
      cover.drawImage(layer, left, top, wide, tall, left, top, wide, tall);
      mask.width = 1;
    }
    // Release large scratch buffers on memory-constrained mobile browsers.
    layer.width = 1;
    return canvas;
  }

  // A change of season only swaps the grass under that sheet.
  function layGrass(winter) {
    if (!ground || ground.width !== cover.width || ground.height !== cover.height) {
      if (ground) ground.width = 1;
      ground = surface(cover.width, cover.height);
      ground.getContext('2d', {alpha:false});
    }
    const base = ground.getContext('2d');
    fillTexture(base, textures[winter ? 6 : 2], ground.width, ground.height);
    base.drawImage(cover, 0, 0);
  }

  return function drawIslandGround(context, terrain, width, height, winter, x0, y0, x1, y1) {
    if (terrain !== map || winter !== cold) {
      if (!textures.every(image => image.complete && image.naturalWidth)) return false;
      if (terrain !== map) {
        if (cover) cover.width = 1;
        cover = bakeCover(terrain, width, height);
      }
      layGrass(winter);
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
