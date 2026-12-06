const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

test('Firefox package and callback APIs', { timeout: 10000 }, async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'location-guard-firefox-'));
  try {
    execFileSync('python3', ['scripts/build_firefox.py', '--output-dir', output]);
    const rootManifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
    const extension = path.join(output, 'firefox');
    const manifest = JSON.parse(fs.readFileSync(path.join(extension, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, rootManifest.version);
    assert.equal(manifest.background.service_worker, undefined);
    assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '140.0');
    assert.equal(manifest.content_scripts[0].world, 'MAIN');
    for (const entry of manifest.content_scripts) {
      for (const file of entry.js) assert.ok(fs.existsSync(path.join(extension, file)), file);
    }
    for (const file of ['js/background.js', 'js/background/statistics.js', 'js/content/statistics.js']) {
      assert.equal(fs.existsSync(path.join(extension, file)), false, `${file} must not ship in Firefox`);
    }

    // Firefox exposes both namespaces. Its Promise-based browser API must not be
    // called with the callbacks used by our shared runtime.
    const store = {};
    const listeners = [];
    const chrome = {
      runtime: {
        getURL: (file) => 'moz-extension://test/' + file,
        getManifest: () => manifest,
        onInstalled: { addListener() {} },
        onMessage: { addListener: (listener) => listeners.push(listener) },
        sendMessage(id, message, callback) {
          for (const listener of listeners) listener(message, {}, callback);
        },
      },
      storage: {
        local: {
          get(key, callback) {
            callback(structuredClone(store));
          },
          set(items, callback) {
            Object.assign(store, structuredClone(items));
            callback();
          },
          clear(callback) {
            for (const key of Object.keys(store)) delete store[key];
            callback();
          },
        },
      },
      tabs: {
        query(options, callback) {
          callback([]);
        },
      },
      action: Object.fromEntries(['setTitle', 'setBadgeText', 'setBadgeBackgroundColor', 'setPopup', 'setIcon'].map((name) => [name, () => {}])),
    };
    const context = vm.createContext({
      chrome,
      browser: new Proxy(
        {},
        {
          get() {
            throw new Error('Callback APIs must use the chrome namespace in Firefox');
          },
        },
      ),
      console: { log() {} },
      navigator: { userAgent: 'Firefox' },
    });
    for (const file of manifest.background.scripts) {
      vm.runInContext(fs.readFileSync(path.join(extension, file), 'utf8'), context, { filename: file });
    }
    assert.equal(context.LocationGuard.Browser.capabilities._build, 'firefox');

    const archive = path.join(output, `location-guard-v3-${manifest.version}-firefox-unsigned.zip`);
    const firstBuild = fs.readFileSync(archive);
    const files = JSON.parse(
      execFileSync('python3', ['-c', 'import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))', archive], {
        encoding: 'utf8',
      }),
    );
    assert.ok(files.includes('manifest.json'), 'manifest must be at the archive root');
    assert.ok(files.includes('css/images/marker-icon.png'), 'nested map assets must be included');
    assert.ok(files.every((file) => !file.startsWith('tests/') && !file.startsWith('.git/')));
    const digest = crypto.createHash('sha256').update(firstBuild).digest('hex');
    assert.ok(fs.readFileSync(archive + '.sha256', 'utf8').startsWith(digest + '  '));
    execFileSync('python3', ['scripts/build_firefox.py', '--output-dir', output]);
    assert.deepEqual(fs.readFileSync(archive), firstBuild, 'packaging must be reproducible');

    const { Browser } = context.LocationGuard;
    const defaults = await Browser.storage.get();
    assert.equal(defaults.defaultLevel, 'medium');
    await Browser.rpc.call(null, 'saveFixedPos', [{ latitude: 31.2, longitude: 121.5 }]);
    const saved = await Browser.storage.get();
    assert.equal(saved.fixedPos.latitude, 31.2);
    assert.equal(saved.fixedPos.longitude, 121.5);
    console.log('Firefox package and callback API smoke ok');
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});
