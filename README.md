# Bharatiya Flora, Algae, Lichen & Fungus Atlas

**Concept & Design by K.S. Chandra, 2026** • [kavikondalaschandra@gmail.com](mailto:kavikondalaschandra@gmail.com)

An interactive, colorful, cross-platform visual Atlas documenting India's **Botanical Plants, Algae, Lichens, and Fungi** from earliest classical & historical records up to 2026 — spanning all **28 States & 8 Union Territories**, including the **Western & Eastern Himalayas**, **Andaman & Nicobar Islands**, and **Lakshadweep Islands**.

## Instant Launch (Zero Setup)
- **Ready-to-Launch `index.html`**: Simply double-click **`index.html`** (at the project root) in any browser on Windows, macOS, or Linux! All **159 species**, **159 locally cached photographs**, and **institutional citations** are pre-bundled via `atlas/data/atlas_bundle.js`, so it works immediately over `file://` with no `.bat` file or server required. *(Internet connection enables ESRI Satellite/Terrain map tiles and Live GBIF India searches.)*

## GitHub Pages Deployment
This repository is pre-configured for **GitHub Pages** with lowercase `index.html`, `.nojekyll`, and `.github/workflows/deploy-pages.yml`:
1. Push the full folder (including `index.html`, `.nojekyll`, `.github/`, and `atlas/`) using `git push` or GitHub Desktop *(avoid GitHub Web drag-and-drop upload, which caps at 100 files and skips some photos in `atlas/assets/photos/`)*.
2. In your GitHub repo go to **Settings → Pages**:
   - Either choose **Source: Deploy from a branch** → **Branch: `main`** → **Folder: `/ (root)`**, OR
   - Choose **Source: GitHub Actions** (uses `.github/workflows/deploy-pages.yml`).
3. If migrating from an older commit that had `Index.html` (capital `I`), run:
   ```bash
   git rm -r --cached Index.html 2>/dev/null || true
   git add -A && git commit -m "Fix lowercase index.html and add GitHub Pages config" && git push
   ```

## Features
- **Verified Photographs & Offline-Ready Cache**: Every cataloged taxon includes verified photography cached locally in `atlas/assets/photos/` plus remote Wikipedia/Wikimedia Commons & GBIF taxonomy links.
- **Full Multi-Dimensional Classification Filters**:
  - **Kingdom / Group**: Botanical Plant, Algae, Lichen, Fungus
  - **Geographic**: All 28 States & 8 UTs + Biogeographic Regions (Himalayas, Andaman & Nicobar, Lakshadweep, Western Ghats, North-East, Indo-Gangetic Plains, Deccan & Central, Arid & Coastal)
  - **Season-wise**: Kharif / Monsoon, Rabi / Winter, Zaid / Summer, Spring / Pre-Monsoon, Year-Round
  - **Habit & Foliage**: Perennial, Annual/Biennial, Evergreen, Deciduous, Thalloid / Non-Vascular
  - **Toxicity & Edibility**: Poisonous, Non-poisonous, Edible, Non-edible, Medicinal, Cultivated Crops
  - **Origin Status**: Indigenous (and Endemic), Exotic, Invasive
- **API-Key-Free ESRI Satellite & Terrain Map**: Built on Leaflet with live layer switching between **ESRI World Imagery (Satellite)**, **ESRI World Topo (Terrain)**, **ESRI World Physical Relief**, and **ESRI Reference Labels**, plus quick-fly presets for Himalayas, Andaman & Nicobar, Lakshadweep, Western Ghats, and North-East India.
- **Live GBIF India Explorer (55,000+ Taxa)**: Query live georeferenced Indian observations with field photos directly from `api.gbif.org` (`country=IN`) and pin new species straight into your Atlas Gallery & ESRI Map.
- **Analytics, Discovery Timeline & Institutional Citations**: Breakdowns and full bibliographic references citing **BSI, IIFM, Wadia Institute (WIHG), MoEFCC, FSI, ICFRE, State Forest Departments, State/City Gazetteers, Research Reports & GBIF**.

## Optional GUI & Web Deployment Launchers
- **Desktop GUI Launcher**: Run `python launcher.py` (or `./launch_india_atlas.sh` on macOS/Linux)
- **Direct Web Deployment Server (Local, LAN & Cloud)**: Run `python web_deploy_launcher.py` (or `./launch_web_deploy.sh`)
- **Cloud PaaS / Docker / Static Hosting**: Includes `Procfile`, `Dockerfile`, `netlify.toml`, and `vercel.json`, plus `python web_deploy_launcher.py --build-dist` to generate a ready-to-upload `dist/` folder.

## Refresh / Re-Enrich Dataset & Photos
Run via the GUI Launcher's **Refresh** button or directly:
```bash
python scripts/build_atlas_dataset.py --workers 12
```
