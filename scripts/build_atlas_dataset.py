"""
Automated Botanical, Algal, Lichen & Fungal Dataset Enricher and Photo Verifier
for the Bharatiya Flora & Cryptogam Atlas.

Uses concurrent requests to Wikipedia REST API, Wikimedia Commons API, and GBIF API
to verify taxonomic hierarchy, attach real photographs (and cache thumbnails locally
for instant offline/cross-platform rendering), and produce atlas/data/species_atlas.json.

Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
"""

import argparse
import concurrent.futures
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from curated_species_data import CURATED_SPECIES

USER_AGENT = "IndiaFloraCryptogamAtlas/1.0 (Concept by K.S. Chandra; mailto:kavikondalaschandra@gmail.com)"
ROOT_DIR = Path(__file__).resolve().parent.parent
ATLAS_DATA_PATH = ROOT_DIR / "atlas" / "data" / "species_atlas.json"
PHOTOS_DIR = ROOT_DIR / "atlas" / "assets" / "photos"


def http_get_json(url: str, timeout: int = 12):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def download_image(url: str, dest_base: Path, force: bool = False) -> str | None:
    if not url:
        return None
    # Check existing cached image with common extensions
    if not force:
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            candidate = dest_base.with_suffix(ext)
            if candidate.exists() and candidate.stat().st_size > 800:
                return f"assets/photos/{candidate.name}"

    parsed_path = urllib.parse.urlparse(url).path.lower()
    ext = ".jpg"
    for candidate_ext in (".png", ".webp", ".jpeg", ".jpg"):
        if parsed_path.endswith(candidate_ext):
            ext = ".jpg" if candidate_ext == ".jpeg" else candidate_ext
            break

    dest = dest_base.with_suffix(ext)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=15) as resp:
            ctype = resp.headers.get("Content-Type", "").lower()
            if "png" in ctype:
                dest = dest_base.with_suffix(".png")
            elif "webp" in ctype:
                dest = dest_base.with_suffix(".webp")
            data = resp.read()
            if len(data) > 800:
                dest.write_bytes(data)
                return f"assets/photos/{dest.name}"
    except Exception:
        return None
    return None


def fetch_wikipedia_media(title: str) -> dict:
    if not title:
        return {}
    encoded = urllib.parse.quote(title.replace(" ", "_"), safe="")
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{encoded}"
    try:
        data = http_get_json(url, timeout=10)
        thumb = (data.get("thumbnail") or {}).get("source")
        orig = (data.get("originalimage") or {}).get("source")
        page_url = ((data.get("content_urls") or {}).get("desktop") or {}).get("page")
        extract = data.get("extract") or ""
        return {
            "image_url": thumb or orig,
            "original_image_url": orig or thumb,
            "wikipedia_url": page_url,
            "wiki_extract": extract,
        }
    except Exception:
        return {}


def fetch_wikimedia_commons_image(query: str) -> dict:
    q = urllib.parse.quote(query)
    url = (
        "https://commons.wikimedia.org/w/api.php?action=query&generator=search"
        f"&gsrnamespace=6&gsrsearch={q}&gsrlimit=4&prop=imageinfo"
        "&iiprop=url|mime|extmetadata&iiurlwidth=480&format=json"
    )
    try:
        data = http_get_json(url, timeout=12)
        pages = (data.get("query") or {}).get("pages") or {}
        for page in pages.values():
            info_list = page.get("imageinfo") or []
            if not info_list:
                continue
            info = info_list[0]
            mime = info.get("mime", "")
            if mime not in ("image/jpeg", "image/png", "image/webp"):
                continue
            thumb = info.get("thumburl") or info.get("url")
            if thumb:
                return {
                    "image_url": thumb,
                    "original_image_url": info.get("url") or thumb,
                    "commons_title": page.get("title", ""),
                }
    except Exception:
        pass
    return {}


def fetch_gbif_match(scientific_name: str) -> dict:
    q = urllib.parse.quote(scientific_name)
    url = f"https://api.gbif.org/v1/species/match?name={q}"
    try:
        data = http_get_json(url, timeout=10)
        if data.get("matchType") in ("EXACT", "FUZZY", "HIGHERRANK") and data.get("usageKey"):
            return {
                "gbif_taxon_key": data.get("usageKey"),
                "gbif_canonical_name": data.get("canonicalName") or scientific_name,
                "taxonomy": {
                    "kingdom": data.get("kingdom") or "",
                    "phylum": data.get("phylum") or "",
                    "class": data.get("class") or "",
                    "order": data.get("order") or "",
                    "family": data.get("family") or "",
                },
            }
    except Exception:
        pass
    return {}


def enrich_species(sp: dict, download_photos: bool = True, force_images: bool = False) -> dict:
    item = dict(sp)

    # Try Wikipedia summary first (wiki_title -> scientific_name -> genus)
    media = {}
    candidates = []
    if item.get("wiki_title"):
        candidates.append(item["wiki_title"])
    candidates.append(item["scientific_name"])
    genus = item["scientific_name"].split()[0]
    if genus not in candidates:
        candidates.append(genus)

    for cand in candidates:
        res = fetch_wikipedia_media(cand)
        if res.get("image_url"):
            media = res
            break
        elif res.get("wikipedia_url") and not media.get("wikipedia_url"):
            media.update(res)

    if not media.get("image_url"):
        commons = fetch_wikimedia_commons_image(item["scientific_name"])
        if not commons.get("image_url"):
            commons = fetch_wikimedia_commons_image(genus)
        if commons.get("image_url"):
            media.update(commons)

    gbif = fetch_gbif_match(item["scientific_name"])

    local_img = None
    if download_photos and media.get("image_url"):
        local_img = download_image(media["image_url"], PHOTOS_DIR / item["id"], force=force_images)
        if not local_img and media.get("original_image_url"):
            local_img = download_image(media["original_image_url"], PHOTOS_DIR / item["id"], force=force_images)

    item["image_url"] = media.get("image_url") or ""
    item["local_image"] = local_img or ""
    item["wikipedia_url"] = media.get("wikipedia_url") or ""
    item["wiki_extract"] = media.get("wiki_extract") or ""
    item["gbif_taxon_key"] = gbif.get("gbif_taxon_key")
    item["gbif_url"] = (
        f"https://www.gbif.org/species/{gbif['gbif_taxon_key']}"
        if gbif.get("gbif_taxon_key")
        else ""
    )
    item["taxonomy"] = gbif.get("taxonomy") or {
        "kingdom": "Fungi" if item["group"] in ("Fungus", "Lichen") else ("Plantae" if item["group"] == "Botanical Plant" else "Algae/Chromista"),
        "phylum": "",
        "class": "",
        "order": "",
        "family": "",
    }

    # Explicit normalized boolean flags for exact multi-category filtering
    item["is_perennial"] = item["lifespan"] == "Perennial"
    item["is_evergreen"] = item["foliage"] == "Evergreen"
    item["is_poisonous"] = item["toxicity"] == "Poisonous"
    item["is_non_poisonous"] = item["toxicity"] == "Non-poisonous"
    item["is_edible"] = item["edibility"] == "Edible"
    item["is_non_edible"] = item["edibility"] == "Non-edible"
    item["is_indigenous"] = item["origin_status"] == "Indigenous"
    item["is_exotic"] = item["origin_status"] == "Exotic"
    item["is_invasive"] = item["origin_status"] == "Invasive"

    return item


def build_dataset(download_photos: bool = True, force_images: bool = False, workers: int = 10):
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    ATLAS_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)

    print(f"Enriching {len(CURATED_SPECIES)} Indian species across Plants, Algae, Lichens & Fungi...")
    t0 = time.time()
    enriched = [None] * len(CURATED_SPECIES)

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        fut_map = {
            ex.submit(enrich_species, sp, download_photos, force_images): idx
            for idx, sp in enumerate(CURATED_SPECIES)
        }
        done_count = 0
        for fut in concurrent.futures.as_completed(fut_map):
            idx = fut_map[fut]
            try:
                enriched[idx] = fut.result()
            except Exception as exc:
                print(f"  [WARN] Error enriching {CURATED_SPECIES[idx]['id']}: {exc}")
                enriched[idx] = CURATED_SPECIES[idx]
            done_count += 1
            if done_count % 25 == 0 or done_count == len(CURATED_SPECIES):
                print(f"  Processed {done_count}/{len(CURATED_SPECIES)} species...")

    with_local = sum(1 for x in enriched if x.get("local_image"))
    with_remote = sum(1 for x in enriched if x.get("image_url"))
    with_gbif = sum(1 for x in enriched if x.get("gbif_taxon_key"))

    payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "concept_and_design": "Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)",
        "total_species": len(enriched),
        "stats": {
            "with_local_photo": with_local,
            "with_remote_photo": with_remote,
            "with_gbif_match": with_gbif,
        },
        "species": enriched,
    }

    ATLAS_DATA_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    write_bundle_js()
    elapsed = time.time() - t0
    print(f"Done in {elapsed:.1f}s -> {ATLAS_DATA_PATH}")
    print(f"Photos cached locally: {with_local}/{len(enriched)} | Remote URLs: {with_remote}/{len(enriched)} | GBIF matched: {with_gbif}/{len(enriched)}")


def write_bundle_js():
    sources_path = ATLAS_DATA_PATH.parent / "sources.json"
    bundle_path = ATLAS_DATA_PATH.parent / "atlas_bundle.js"
    atlas_raw = ATLAS_DATA_PATH.read_text(encoding="utf-8")
    sources_raw = sources_path.read_text(encoding="utf-8")
    bundle_content = (
        "// Auto-generated offline/direct-launch data bundle for index.html\n"
        f"window.__ATLAS_DATA__ = {atlas_raw};\n"
        f"window.__SOURCES_DATA__ = {sources_raw};\n"
    )
    bundle_path.write_text(bundle_content, encoding="utf-8")
    print(f"Updated direct-launch bundle -> {bundle_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build & enrich the India Flora & Cryptogam Atlas dataset.")
    parser.add_argument("--no-download", action="store_true", help="Skip downloading local image cache")
    parser.add_argument("--force-images", action="store_true", help="Re-download existing local thumbnails")
    parser.add_argument("--workers", type=int, default=10, help="Concurrent HTTP workers")
    parser.add_argument("--bundle-only", action="store_true", help="Regenerate atlas_bundle.js from existing JSON files")
    args = parser.parse_args()
    if args.bundle_only:
        write_bundle_js()
    else:
        build_dataset(download_photos=not args.no_download, force_images=args.force_images, workers=args.workers)
