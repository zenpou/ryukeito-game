// オフライン用の Service Worker。
// このままでは動かない。tools/build.mjs が下の2行に、版の名前と「出力した全ファイルの一覧」を書き込む。
// 一覧を手で書かないので、画像や音が増えても漏れない。1つでも変わると版が変わり、端末は新しい版を取りに来る。
const BUILD = '159a5a00';
const FILES = {
 "assets/img/buildings/barn.png": "9629e64af62183b3",
 "assets/img/buildings/bed.png": "72a89e79777a7355",
 "assets/img/buildings/bench.png": "7434f3c7c7b6c79a",
 "assets/img/buildings/brew.png": "485f0eb079d0e91f",
 "assets/img/buildings/cell.png": "8ee6b83416de2767",
 "assets/img/buildings/chair.png": "42bbc0d6818fbe11",
 "assets/img/buildings/dice.png": "516d23df763e66bd",
 "assets/img/buildings/door.png": "dc28c361f8265ce9",
 "assets/img/buildings/fire.png": "19837a7080e1ebd3",
 "assets/img/buildings/fire_out.png": "481d83c5cad1ec77",
 "assets/img/buildings/grave.png": "5a5fe45e07452976",
 "assets/img/buildings/post.png": "97f94cb0cc725499",
 "assets/img/buildings/pot.png": "b0cd3e2f0d15a858",
 "assets/img/buildings/rtable.png": "817590989cab197d",
 "assets/img/buildings/ship.png": "092b3777276b538f",
 "assets/img/buildings/smelter.png": "c4e378d33917f123",
 "assets/img/buildings/smoke.png": "2fcfcf80373e5917",
 "assets/img/buildings/stove.png": "8b93700824270c85",
 "assets/img/buildings/table.png": "1c2ce7448aeda85e",
 "assets/img/buildings/wall_stone.png": "b0ae1d9299185e78",
 "assets/img/buildings/wall_wood.png": "d0e2e5001d00b65b",
 "assets/img/items/ale.png": "3d1a6c8337351884",
 "assets/img/items/bow.png": "813b9b7b786fc087",
 "assets/img/items/egg.png": "f71868093b54ec1a",
 "assets/img/items/fish.png": "debb82efa4b36618",
 "assets/img/items/grain.png": "414e8cae58c624db",
 "assets/img/items/iron.png": "7ce6568684ae332c",
 "assets/img/items/meal.png": "da39899742dfd3fd",
 "assets/img/items/meat.png": "01944134de827320",
 "assets/img/items/milk.png": "25100429c7022338",
 "assets/img/items/musket.png": "436dbe8e3e8f83a3",
 "assets/img/items/ore.png": "2c378ce34ed47d2e",
 "assets/img/items/plate.png": "75a883730fda1037",
 "assets/img/items/smoked.png": "4e55801a28af9abd",
 "assets/img/items/stone.png": "3fb8da2fff1a61a2",
 "assets/img/items/vest.png": "accd4007cece0a8c",
 "assets/img/items/wood.png": "d4651bfd510afc01",
 "assets/img/people/bandit.png": "ee60716673ec2f2b",
 "assets/img/people/colonist_a.png": "876f0f06e83465f9",
 "assets/img/people/colonist_b.png": "bf83f1b29b59d2ff",
 "assets/img/people/colonist_c.png": "11864e75b6d1a30f",
 "assets/img/people/colonist_downed.png": "8f2544a77e41e48b",
 "assets/img/people/guard.png": "09ca88264f865bb1",
 "assets/img/people/islander.png": "9988b37db05b89f6",
 "assets/img/people/pirate.png": "e08c46b51bb7cfb0",
 "assets/img/people/pirate_club.png": "ccdc0b56611b28a7",
 "assets/img/people/soldier.png": "f984ae91550eec7e",
 "assets/img/scenes/autumn_ship.png": "3c7e4389c3ff0400",
 "assets/img/scenes/end_bandit.png": "870aa59da3358f9e",
 "assets/img/scenes/end_indep.png": "34868b862ab14ec3",
 "assets/img/scenes/end_pardon.png": "feedfab9f9a02a7f",
 "assets/img/scenes/end_wipe.png": "88508450a789d322",
 "assets/img/scenes/punishment.png": "af12c68f430275ab",
 "assets/img/scenes/raid.png": "f22c0220a1d37123",
 "assets/img/scenes/route_choice.png": "97996df6a63196d9",
 "assets/img/scenes/spring_ship.png": "100c2cce184b2b51",
 "assets/img/scenes/title.png": "f0e52af9106f0987",
 "assets/img/terrain/crop_growing.png": "d60b37aed18b762d",
 "assets/img/terrain/crop_ripe.png": "997ff7869932b39f",
 "assets/img/terrain/crop_sprout.png": "0c8cad6f7e72d3db",
 "assets/img/terrain/deer.png": "8ae46eeecd203764",
 "assets/img/terrain/dog.png": "352cf0150b771793",
 "assets/img/terrain/goat.png": "5b52bd3edfaf27fb",
 "assets/img/terrain/goat_wild.png": "6e618ce1c10b9551",
 "assets/img/terrain/hen.png": "3f92eb0ff355894c",
 "assets/img/terrain/ore.png": "753470e95f14e70b",
 "assets/img/terrain/rock.png": "afa2488ba09bbc38",
 "assets/img/terrain/stump.png": "17eedf5cfe79d55a",
 "assets/img/terrain/tree.png": "a6de82180a510d14",
 "assets/img/terrain/tree_winter.png": "0a7fea941eda8c2c",
 "assets/img/tiles/farm_soil.png": "60fe90456a092135",
 "assets/img/tiles/grass.png": "180e435a7c58febe",
 "assets/img/tiles/grass_winter.png": "b5721448e818c1d0",
 "assets/img/tiles/marsh.png": "f28d92997336b5d8",
 "assets/img/tiles/mountain_floor.png": "3874956c8aacbce3",
 "assets/img/tiles/sand.png": "7019f615692dc4a3",
 "assets/img/tiles/stockpile.png": "7a9d1f7d18764168",
 "assets/img/tiles/stream.png": "643414aafaef3b9d",
 "assets/img/tiles/water.png": "ac135c32df8f6304",
 "assets/img/ui/cache.png": "eb7798acaeeae987",
 "assets/img/ui/pardon.png": "629b307a37bc587d",
 "assets/img/ui/ship.png": "99205c120e9b9645",
 "assets/img/ui/suspicion.png": "e33d17726bf8dfe8",
 "assets/img/ui/tribute.png": "844f269326725a74",
 "ground.js": "27ba285983915899",
 "icons/apple-touch-icon.png": "e25ebf0746a74557",
 "icons/icon-192.png": "bf29e7f51e9724b8",
 "icons/icon-512.png": "897580913089c938",
 "index.html": "b6e0b4b5022b6b58",
 "manifest.webmanifest": "a97966f0798a7499",
 "pwa.js": "88823e71645d3b1b",
 "sound.js": "fd754bf130f61a37",
 "web/index.html": "e32a3cf7ce7df6cd"
}; // 相対パス → 中身のハッシュ(先頭16桁)

const PREFIX = 'ryukeito-app-';
const CACHE = PREFIX + BUILD;
const FONTS = 'ryukeito-fonts';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const HASH = 'x-ryukeito-hash';
const urlOf = path => new URL(path, self.registration.scope).href;

async function digest(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h, b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// 1ファイルを新しい版の置き場に入れる。中身が同じものが手元にあれば写すだけで、通信しない。
async function put(cache, path, hash, olds) {
  const url = urlOf(path);
  for (const old of olds) {
    const hit = await old.match(url);
    if (hit && hit.headers.get(HASH) === hash) {
      if (old !== cache) await cache.put(url, hit);
      return;
    }
  }
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(path + ' ' + res.status);
  const buf = await res.arrayBuffer();
  // 公開の途中で新旧のファイルが混ざったら、この版は入れない(次の確認でやり直す)
  if (await digest(buf) !== hash) throw new Error(path + ' は一覧と中身が違う');
  await cache.put(url, new Response(buf, { headers: {
    'content-type': res.headers.get('content-type') || 'application/octet-stream', [HASH]: hash } }));
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const olds = [cache];
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) olds.push(await caches.open(k));
  const queue = Object.entries(FILES);
  // 途中で失敗しても、取れた分は残るので次は続きからになる
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f; (f = queue.shift());) await put(cache, f[0], f[1], olds);
  }));
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'skip') self.skipWaiting();
  // 最初の起動では、文字の書体が Service Worker より先に読まれる。後から控えを取る
  if (m.type === 'fonts') e.waitUntil(Promise.all((m.urls || [])
    .filter(u => FONT_HOSTS.includes(new URL(u).hostname)).map(u => font(u).catch(() => {}))));
});

async function font(req) {
  const cache = await caches.open(FONTS);
  const url = typeof req === 'string' ? req : req.url;
  const hit = await cache.match(url);
  if (hit) return hit;
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (res.ok) await cache.put(url, res.clone());
  return res;
}

// Safari の音声は一部分ずつ(Range)で取りに来る
async function ranged(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || (!m[1] && !m[2])) return res;
  const buf = await res.arrayBuffer(), n = buf.byteLength;
  const from = m[1] ? +m[1] : Math.max(0, n - +m[2]);
  const to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${n}` } });
  return new Response(buf.slice(from, to + 1), { status: 206, headers: {
    'content-type': res.headers.get('content-type'), 'content-range': `bytes ${from}-${to}/${n}`,
    'content-length': String(to - from + 1), 'accept-ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(font(req)); return; }
  if (!url.href.startsWith(self.registration.scope)) return;
  let path;
  try { path = decodeURIComponent(url.href.slice(self.registration.scope.length).replace(/[?#].*$/, '')); } catch (_) { return; }
  if (path === '' || path.endsWith('/')) path += 'index.html';
  if (!Object.hasOwn(FILES, path)) return; // 一覧にないものは普通に通信する
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(urlOf(path));
    if (!hit) return fetch(req);
    return req.headers.has('range') ? ranged(req, hit) : hit;
  })());
});
