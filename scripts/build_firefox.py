#!/usr/bin/env python3
"""Build a Firefox extension using only Python's standard library."""

import argparse
import hashlib
import json
from pathlib import Path
import shutil
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent.parent
# Firefox packages deliberately omit the upstream browsing-statistics scripts.
EXCLUDED = {
    "js/background.js",
    "js/background/statistics.js",
    "js/content/statistics.js",
}


def build(output):
    manifest = json.loads((ROOT / "manifest.json").read_text())
    package = json.loads((ROOT / "package.json").read_text())
    if manifest["version"] != package["version"]:
        raise ValueError("manifest.json and package.json versions must match")

    manifest["background"] = {
        "scripts": ["js/common.js", "js/background/main.js"],
    }
    manifest["content_scripts"] = [
        entry for entry in manifest["content_scripts"]
        if not any(script in EXCLUDED for script in entry.get("js", []))
    ]
    manifest["browser_specific_settings"] = {
        "gecko": {
            "id": "location-guard-v3@mast1ren",
            "strict_min_version": "140.0",
            # Map tiles and address searches disclose the selected map area
            # to map providers. There is no browsing-activity telemetry.
            "data_collection_permissions": {"required": ["locationInfo"]},
        },
        "gecko_android": {"strict_min_version": "142.0"},
    }

    output.mkdir(parents=True, exist_ok=True)
    extension = output / "firefox"
    if extension.exists():
        shutil.rmtree(extension)
    extension.mkdir()

    for name in ["css", "images", "js"]:
        for source in sorted((ROOT / name).rglob("*")):
            relative = source.relative_to(ROOT)
            if source.is_file() and relative.as_posix() not in EXCLUDED:
                target = extension / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
    for name in ["demo.html", "faq.html", "options.html", "popup.html", "LICENSE"]:
        shutil.copyfile(ROOT / name, extension / name)
    (extension / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    archive = output / f"location-guard-v3-{manifest['version']}-firefox-unsigned.zip"
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
        for source in sorted(extension.rglob("*")):
            if source.is_file():
                # Fixed metadata makes repeated builds byte-for-byte identical.
                info = ZipInfo(source.relative_to(extension).as_posix(), (2020, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                bundle.writestr(info, source.read_bytes())
    checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_text(f"{checksum}  {archive.name}\n")
    print(f"Firefox source: {extension}")
    print(f"Unsigned package (temporary installation only): {archive}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "dist")
    build(parser.parse_args().output_dir.resolve())
