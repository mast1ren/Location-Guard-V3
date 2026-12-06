Firefox desktop 140 or later is required.

- `*-firefox.xpi`, **if present**, is signed by Mozilla and supports normal installation: download it, open `about:addons`, choose the gear menu, then **Install Add-on From File**.
- `*-firefox-unsigned.zip` is for **temporary installation only**: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the ZIP. It is removed when Firefox restarts. Unzip it and select `manifest.json` if the file picker does not accept ZIP files.
- `.sha256` files contain the package checksums.

If there is no `.xpi` asset, Mozilla signing was not configured for this release. An unsigned ZIP renamed to `.xpi` cannot be installed permanently in normal Firefox.

The Firefox package excludes the upstream browsing-statistics scripts. Its options and demo maps still contact map providers for map tiles and address searches; the install prompt declares location data transmission for those features.

After installation, grant access to the websites you want to protect and reload existing tabs. In **Options → Fixed Location**, choose a location, then select **Use fixed location** as the default level. Test on an ordinary HTTPS page, not a privileged Firefox or Mozilla Add-ons page.
