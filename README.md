# Bharatiya Flora, Algae, Lichen & Fungus Atlas

**Concept & Design by K.S. Chandra, 2026** • [kavikondalaschandra@gmail.com](mailto:kavikondalaschandra@gmail.com)

An interactive, colorful, cross-platform visual Atlas documenting India's **Botanical Plants, Algae, Lichens, and Fungi** from earliest classical & historical records up to 2026 — spanning all **28 States & 8 Union Territories**, including the **Western & Eastern Himalayas**, **Andaman & Nicobar Islands**, and **Lakshadweep Islands**.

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

## Quick Launch (Desktop GUI)
- **Windows**: Double-click `Launch_India_Atlas.bat`
- **macOS / Linux**: Run `./launch_india_atlas.sh` (or `python3 launcher.py`)

## Direct Web Deployment Launcher (Local, LAN & Cloud)
- **Windows**: Double-click `Launch_Web_Deploy.bat`
- **macOS / Linux**: Run `./launch_web_deploy.sh` (or `python3 web_deploy_launcher.py`)
- **Cloud PaaS / Docker**: Automatically binds `0.0.0.0:$PORT`, serves `/` directly from `atlas/`, exposes `/healthz`, and includes `Procfile`, `Dockerfile`, `netlify.toml`, and `vercel.json`.
- **Static Bundle Export**: Run `python web_deploy_launcher.py --build-dist` to generate a ready-to-upload `dist/` folder for Netlify Drop, Vercel, Cloudflare Pages, or GitHub Pages.

## Refresh / Re-Enrich Dataset & Photos
Run via the GUI Launcher's **Refresh** button or directly:
```bash
python scripts/build_atlas_dataset.py --workers 12
```
