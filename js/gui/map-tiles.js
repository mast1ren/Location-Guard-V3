(function () {
  const { Browser } = globalThis.LocationGuard;
  const L = globalThis.L;

  Browser.gui.createMapTileLayer = function () {
    const config = Browser.gui.mapTiles();
    if (Browser.capabilities._build !== 'firefox') return new L.TileLayer(config.url, config.info);

    // Extension pages have no HTTP Referer. Firefox lets fetch identify this
    // application with its own User-Agent, as required by OSM's tile policy.
    const api = globalThis.browser || globalThis.chrome;
    const userAgent = 'LocationGuard/' + api.runtime.getManifest().version + ' (+https://github.com/mast1ren/Location-Guard-V3)';
    const requests = new WeakMap();
    const IdentifiedTileLayer = L.GridLayer.extend({
      createTile: function (coords, done) {
        const tile = document.createElement('img');
        tile.alt = '';
        tile.setAttribute('role', 'presentation');
        const request = { controller: new AbortController(), objectUrl: null, active: true };
        requests.set(tile, request);

        function release() {
          tile.onload = tile.onerror = null;
          if (request.objectUrl) URL.revokeObjectURL(request.objectUrl);
          requests.delete(tile);
        }

        function finish(error) {
          if (!request.active) return;
          request.active = false;
          release();
          done(error, tile);
        }

        // The default HTTP cache honours the provider's cache headers. Do not
        // add cache-busting parameters, no-cache headers, or a fake Referer.
        fetch(L.Util.template(config.url, coords), {
          headers: { 'User-Agent': userAgent },
          credentials: 'omit',
          signal: request.controller.signal,
        })
          .then(function (response) {
            if (!response.ok) throw new Error('OpenStreetMap tile request failed: HTTP ' + response.status);
            return response.blob();
          })
          .then(function (blob) {
            if (!request.active) return;
            request.objectUrl = URL.createObjectURL(blob);
            tile.onload = function () {
              finish(null);
            };
            tile.onerror = function () {
              finish(new Error('Could not decode the map tile.'));
            };
            tile.src = request.objectUrl;
          })
          .catch(finish);

        return tile;
      },
    });

    const layer = new IdentifiedTileLayer(
      Object.assign({}, config.info, {
        maxZoom: 19,
        updateWhenIdle: true,
        updateWhenZooming: false,
        keepBuffer: 1,
      }),
    );
    layer.on('tileunload', function (event) {
      const request = requests.get(event.tile);
      if (!request) return;
      request.active = false;
      request.controller.abort();
      event.tile.onload = event.tile.onerror = null;
      if (request.objectUrl) URL.revokeObjectURL(request.objectUrl);
      requests.delete(event.tile);
    });
    return layer;
  };
})();
