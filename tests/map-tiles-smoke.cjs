const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

function setup(build = 'firefox') {
  const fetches = [];
  const revoked = [];
  const created = [];
  const Browser = {
    capabilities: { _build: build },
    gui: { mapTiles: () => ({ url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', info: { attribution: 'OSM' } }) },
  };
  class GridLayer {
    constructor(options) {
      this.options = options;
      this.events = {};
    }
    on(name, handler) {
      this.events[name] = handler;
    }
    static extend(methods) {
      class Layer extends GridLayer {}
      Object.assign(Layer.prototype, methods);
      return Layer;
    }
  }
  class TileLayer {
    constructor(url, options) {
      this.url = url;
      this.options = options;
    }
  }
  const context = vm.createContext({
    LocationGuard: { Browser },
    L: { GridLayer, TileLayer, Util: { template: (url, coords) => url.replace(/\{(\w+)\}/g, (_, key) => coords[key]) } },
    browser: { runtime: { getManifest: () => ({ version: '3.1.1' }) } },
    document: { createElement: () => ({ setAttribute() {} }) },
    AbortController,
    URL: {
      createObjectURL(blob) {
        created.push(blob);
        return 'blob:test';
      },
      revokeObjectURL(url) {
        revoked.push(url);
      },
    },
    fetch(url, options) {
      return new Promise((resolve, reject) => fetches.push({ url, options, resolve, reject }));
    },
  });
  vm.runInContext(fs.readFileSync('js/gui/map-tiles.js', 'utf8'), context);
  return { layer: Browser.gui.createMapTileLayer(), fetches, revoked, created, TileLayer };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('Firefox tiles identify the application and retain normal HTTP caching', async () => {
  const { layer, fetches, revoked } = setup();
  let result;
  const tile = layer.createTile({ x: 1, y: 2, z: 3 }, (error, image) => {
    result = { error, image };
  });
  const request = fetches[0];
  assert.equal(request.url, 'https://tile.openstreetmap.org/3/1/2.png');
  assert.equal(request.options.headers['User-Agent'], 'LocationGuard/3.1.1 (+https://github.com/mast1ren/Location-Guard-V3)');
  assert.equal(request.options.headers.Referer, undefined);
  assert.equal(request.options.headers['Cache-Control'], undefined);
  assert.equal(request.options.cache, undefined);
  assert.equal(request.options.credentials, 'omit');
  request.resolve({ ok: true, blob: async () => ({ type: 'image/png' }) });
  await flush();
  assert.equal(tile.src, 'blob:test');
  tile.onload();
  assert.equal(result.error, null);
  assert.equal(result.image, tile);
  assert.deepEqual(revoked, ['blob:test']);
});

test('HTTP failures reach Leaflet instead of displaying a blocked tile', async () => {
  const { layer, fetches, created } = setup();
  let error;
  layer.createTile({ x: 0, y: 0, z: 0 }, (value) => {
    error = value;
  });
  fetches[0].resolve({ ok: false, status: 403 });
  await flush();
  assert.match(error.message, /HTTP 403/);
  assert.equal(created.length, 0);
});

test('unloading tiles aborts unused requests and releases image URLs', async () => {
  const { layer, fetches, revoked } = setup();
  let callbacks = 0;
  const first = layer.createTile({ x: 0, y: 0, z: 1 }, () => callbacks++);
  layer.events.tileunload({ tile: first });
  assert.equal(fetches[0].options.signal.aborted, true);
  fetches[0].resolve({ ok: true, blob: async () => ({}) });
  await flush();
  assert.equal(first.src, undefined);
  const second = layer.createTile({ x: 1, y: 0, z: 1 }, () => callbacks++);
  fetches[1].resolve({ ok: true, blob: async () => ({}) });
  await flush();
  layer.events.tileunload({ tile: second });
  assert.deepEqual(revoked, ['blob:test']);
  assert.equal(callbacks, 0);
});

test('other browsers keep the image tile layer', () => {
  const { layer, TileLayer, fetches } = setup('chrome');
  assert.ok(layer instanceof TileLayer);
  assert.equal(fetches.length, 0);
});
