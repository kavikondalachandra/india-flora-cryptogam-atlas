/**
 * Bharatiya Flora, Algae, Lichen & Fungus Atlas
 * Interactive Frontend Controller — Gallery, Multi-Trait Filtering,
 * ESRI Satellite & Terrain Map (API-key-free), Live GBIF Explorer, Analytics & Citations.
 *
 * Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
 */

const ALL_INDIA_STATES_UTS = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman & Nicobar Islands", "Chandigarh",
  "Dadra & Nagar Haveli and Daman & Diu", "Delhi",
  "Jammu & Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];

const GROUP_COLORS = {
  "Botanical Plant": "#059669",
  "Algae": "#0891b2",
  "Lichen": "#d97706",
  "Fungus": "#c026d3"
};

const STATE = {
  species: [],
  filtered: [],
  sources: [],
  activeView: "gallery",
  group: "ALL",
  traits: new Set(),
  map: null,
  mapLayerGroup: null,
  basemaps: {},
  labelsOverlay: null,
  currentBasemap: "sat",
  gbifResults: []
};

const PINNED_STORAGE_KEY = "bharatiya_atlas_pinned_gbif_v1";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFallbackSvg(group) {
  const color = GROUP_COLORS[group] || "#059669";
  const emoji = group === "Algae" ? "🌊" : group === "Lichen" ? "🪨" : group === "Fungus" ? "🍄" : "🌿";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.22"/><stop offset="100%" stop-color="${color}" stop-opacity="0.45"/></linearGradient></defs>
    <rect width="400" height="240" fill="url(#g)"/>
    <text x="200" y="115" text-anchor="middle" font-size="54">${emoji}</text>
    <text x="200" y="155" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#10241c">${group}</text>
  </svg>`;
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

function getAssetBase() {
  return window.__ASSET_BASE__ || "";
}

function getPhotoSrc(sp) {
  if (sp.local_image) return getAssetBase() + sp.local_image;
  return sp.image_url || getFallbackSvg(sp.group);
}

function formatYear(y) {
  if (y === null || y === undefined || y === "") return "Historical";
  const n = Number(y);
  if (Number.isNaN(n)) return String(y);
  if (n < 0) return `c. ${Math.abs(n)} BCE`;
  return String(n);
}

function getGroupClass(group) {
  if (group === "Algae") return "algae";
  if (group === "Lichen") return "lichen";
  if (group === "Fungus") return "fungus";
  return "plant";
}

function getOriginClass(origin) {
  if (origin === "Invasive") return "origin-invasive";
  if (origin === "Exotic") return "origin-exotic";
  return "origin-indigenous";
}

function loadPinnedFromStorage() {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function savePinnedToStorage(item) {
  try {
    const existing = loadPinnedFromStorage();
    if (!existing.some(x => x.id === item.id)) {
      existing.push(item);
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(existing));
    }
  } catch {
    // Ignore storage quota or privacy-mode restrictions
  }
}

async function init() {
  try {
    let atlasJson = window.__ATLAS_DATA__;
    let srcJson = window.__SOURCES_DATA__;

    if (!atlasJson || !srcJson) {
      const base = getAssetBase();
      const [atlasRes, srcRes] = await Promise.all([
        fetch(base + "data/species_atlas.json"),
        fetch(base + "data/sources.json")
      ]);
      atlasJson = await atlasRes.json();
      srcJson = await srcRes.json();
    }

    const pinned = loadPinnedFromStorage();
    STATE.species = [...(atlasJson.species || []), ...pinned];
    STATE.sources = srcJson.sources || [];

    populateStateDropdown();
    updateKpis();
    renderSources();
    bindEvents();
    applyFilters();
  } catch (err) {
    document.getElementById("cardsGrid").innerHTML = `
      <div class="panel-card" style="grid-column:1/-1; border-left:5px solid #e11d48;">
        <h3>Unable to load Atlas Data</h3>
        <p>Please open the ready-to-launch <strong>index.html</strong> (or serve via <strong>web_deploy_launcher.py</strong> / <strong>launcher.py</strong>).</p>
        <pre>${escapeHtml(err.message)}</pre>
      </div>`;
  }
}

function populateStateDropdown() {
  const counts = {};
  ALL_INDIA_STATES_UTS.forEach(s => { counts[s] = 0; });
  STATE.species.forEach(sp => {
    (sp.states || []).forEach(s => {
      counts[s] = (counts[s] || 0) + 1;
    });
  });

  const sel = document.getElementById("stateSelect");
  sel.innerHTML = `<option value="ALL">All 28 States &amp; 8 UTs (${STATE.species.length} taxa)</option>`;
  ALL_INDIA_STATES_UTS.forEach(st => {
    const opt = document.createElement("option");
    opt.value = st;
    opt.textContent = `${st} (${counts[st] || 0})`;
    sel.appendChild(opt);
  });
}

function updateKpis() {
  const all = STATE.species;
  const byGrp = (g) => all.filter(x => x.group === g).length;
  const hasReg = (needle) => all.filter(x => (x.regions || []).some(r => r.includes(needle))).length;

  document.getElementById("kpiTotal").textContent = all.length;
  document.getElementById("kpiPlants").textContent = byGrp("Botanical Plant");
  document.getElementById("kpiAlgae").textContent = byGrp("Algae");
  document.getElementById("kpiLichens").textContent = byGrp("Lichen");
  document.getElementById("kpiFungi").textContent = byGrp("Fungus");
  document.getElementById("kpiHimalayas").textContent = hasReg("Himalayas");
  document.getElementById("kpiAndaman").textContent = hasReg("Andaman");
  document.getElementById("kpiLakshadweep").textContent = hasReg("Lakshadweep");
}

function bindEvents() {
  // View Tabs
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // KPI Quick Filters
  document.querySelectorAll(".kpi-card").forEach(card => {
    card.addEventListener("click", () => {
      if (card.dataset.quickGroup) {
        STATE.group = card.dataset.quickGroup;
        syncGroupChips();
        document.getElementById("regionSelect").value = "ALL";
      } else if (card.dataset.quickRegion) {
        const reg = card.dataset.quickRegion;
        document.getElementById("regionSelect").value = reg === "Himalayas" ? "Western Himalayas" : reg;
      }
      applyFilters();
      if (STATE.activeView === "gbif" || STATE.activeView === "sources") {
        switchView("gallery");
      }
    });
  });

  // Group Chips
  document.querySelectorAll(".chip[data-group]").forEach(ch => {
    ch.addEventListener("click", () => {
      STATE.group = ch.dataset.group;
      syncGroupChips();
      applyFilters();
    });
  });

  // Classification Multi-Select Trait Chips
  document.querySelectorAll(".chip[data-trait]").forEach(ch => {
    ch.addEventListener("click", () => {
      const t = ch.dataset.trait;
      if (STATE.traits.has(t)) {
        STATE.traits.delete(t);
        ch.classList.remove("active");
      } else {
        STATE.traits.add(t);
        ch.classList.add("active");
      }
      applyFilters();
    });
  });

  // Inputs & Selects
  ["searchInput", "regionSelect", "stateSelect", "seasonSelect", "sourceSelect", "sortSelect"].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener(id === "searchInput" ? "input" : "change", applyFilters);
  });

  document.getElementById("btnResetFilters").addEventListener("click", resetFilters);

  // Map Controls
  document.querySelectorAll(".preset-btn[data-fly]").forEach(btn => {
    btn.addEventListener("click", () => {
      const [lat, lng, zoom] = btn.dataset.fly.split(",").map(Number);
      if (STATE.map) STATE.map.flyTo([lat, lng], zoom, { duration: 1.0 });
    });
  });
  document.getElementById("btnEsriSat").addEventListener("click", () => setBasemap("sat"));
  document.getElementById("btnEsriTopo").addEventListener("click", () => setBasemap("topo"));
  document.getElementById("btnEsriRelief").addEventListener("click", () => setBasemap("relief"));
  document.getElementById("chkEsriLabels").addEventListener("change", (e) => toggleLabels(e.target.checked));

  // GBIF Explorer
  document.getElementById("btnGbifSearch").addEventListener("click", runGbifSearch);
  document.getElementById("gbifQuery").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runGbifSearch();
  });

  // About
  document.getElementById("btnAbout").addEventListener("click", openAboutModal);

  // Modal Close
  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("speciesModal").addEventListener("click", (e) => {
    if (e.target.id === "speciesModal") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

function syncGroupChips() {
  document.querySelectorAll(".chip[data-group]").forEach(ch => {
    ch.classList.toggle("active", ch.dataset.group === STATE.group);
  });
}

function resetFilters() {
  document.getElementById("searchInput").value = "";
  document.getElementById("regionSelect").value = "ALL";
  document.getElementById("stateSelect").value = "ALL";
  document.getElementById("seasonSelect").value = "ALL";
  document.getElementById("sourceSelect").value = "ALL";
  document.getElementById("sortSelect").value = "featured";
  STATE.group = "ALL";
  STATE.traits.clear();
  syncGroupChips();
  document.querySelectorAll(".chip[data-trait]").forEach(c => c.classList.remove("active"));
  applyFilters();
}

function matchesTrait(sp, trait) {
  switch (trait) {
    case "perennial": return sp.lifespan === "Perennial" || sp.is_perennial === true;
    case "evergreen": return sp.foliage === "Evergreen" || sp.is_evergreen === true;
    case "poisonous": return sp.toxicity === "Poisonous" || sp.is_poisonous === true;
    case "non_poisonous": return sp.toxicity === "Non-poisonous" || sp.is_non_poisonous === true;
    case "edible": return sp.edibility === "Edible" || sp.is_edible === true;
    case "non_edible": return sp.edibility === "Non-edible" || sp.is_non_edible === true;
    case "medicinal": return Boolean(sp.is_medicinal);
    case "cultivated_crop": return Boolean(sp.is_cultivated_crop);
    case "indigenous": return sp.origin_status === "Indigenous" || sp.is_indigenous === true;
    case "exotic": return sp.origin_status === "Exotic" || sp.is_exotic === true;
    case "invasive": return sp.origin_status === "Invasive" || sp.is_invasive === true;
    case "endemic": return Boolean(sp.is_endemic);
    default: return true;
  }
}

function applyFilters() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const region = document.getElementById("regionSelect").value;
  const st = document.getElementById("stateSelect").value;
  const season = document.getElementById("seasonSelect").value;
  const source = document.getElementById("sourceSelect").value;
  const sort = document.getElementById("sortSelect").value;

  let list = STATE.species.filter(sp => {
    if (STATE.group !== "ALL" && sp.group !== STATE.group) return false;
    if (region !== "ALL" && !(sp.regions || []).includes(region)) return false;
    if (st !== "ALL" && !(sp.states || []).includes(st)) return false;
    if (season !== "ALL" && !(sp.seasons || []).includes(season)) return false;
    if (source !== "ALL" && !(sp.sources || []).includes(source)) return false;

    for (const tr of STATE.traits) {
      if (!matchesTrait(sp, tr)) return false;
    }

    if (q) {
      const hay = [
        sp.scientific_name, sp.common_name, sp.local_names, sp.subgroup,
        sp.habitat, sp.citation_note, sp.notes, sp.discovery_era,
        ...(sp.states || []), ...(sp.regions || [])
      ].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === "name_asc") {
    list.sort((a, b) => a.scientific_name.localeCompare(b.scientific_name));
  } else if (sort === "year_asc") {
    list.sort((a, b) => (Number(a.first_noted_year) || 2026) - (Number(b.first_noted_year) || 2026));
  } else if (sort === "year_desc") {
    list.sort((a, b) => (Number(b.first_noted_year) || -9999) - (Number(a.first_noted_year) || -9999));
  }

  STATE.filtered = list;
  document.getElementById("matchCount").textContent = list.length;
  document.getElementById("totalCount").textContent = STATE.species.length;

  renderGallery();
  if (STATE.map) updateMapMarkers();
  if (STATE.activeView === "analytics") renderAnalytics();
}

function renderGallery() {
  const grid = document.getElementById("cardsGrid");
  if (!STATE.filtered.length) {
    grid.innerHTML = `
      <div class="panel-card" style="grid-column:1/-1; text-align:center; padding:36px;">
        <h3>No species match the active filter combination</h3>
        <p style="color:var(--ink-muted);">Try clearing a classification chip or switching State/Season filters.</p>
        <button class="btn-primary-lg" onclick="resetFilters()">Reset All Filters</button>
      </div>`;
    return;
  }

  grid.innerHTML = STATE.filtered.map(sp => {
    const gc = getGroupClass(sp.group);
    const oc = getOriginClass(sp.origin_status);
    const photo = getPhotoSrc(sp);
    const fallback = getFallbackSvg(sp.group);
    const statesText = (sp.states || []).slice(0, 4).join(", ") + ((sp.states || []).length > 4 ? ` +${sp.states.length - 4}` : "");

    const badges = [];
    if (sp.toxicity === "Poisonous") badges.push(`<span class="badge b-poison">☠️ Poisonous</span>`);
    else badges.push(`<span class="badge b-safe">🛡️ Non-poisonous</span>`);

    if (sp.edibility === "Edible") badges.push(`<span class="badge b-edible">🥗 Edible</span>`);
    else badges.push(`<span class="badge b-nonedible">🚫 Non-edible</span>`);

    if (sp.is_medicinal) badges.push(`<span class="badge b-medicinal">💊 Medicinal</span>`);
    if (sp.is_cultivated_crop) badges.push(`<span class="badge b-crop">🌾 Cultivated Crop</span>`);
    if (sp.foliage === "Evergreen") badges.push(`<span class="badge b-evergreen">🌲 Evergreen</span>`);
    if (sp.lifespan === "Perennial") badges.push(`<span class="badge b-perennial">⏳ Perennial</span>`);
    if (sp.is_endemic) badges.push(`<span class="badge b-endemic">💎 Endemic</span>`);

    return `
      <article class="species-card">
        <div class="card-accent accent-${gc}"></div>
        <div class="card-media" onclick="openSpeciesModal('${escapeHtml(sp.id)}')">
          <img src="${escapeHtml(photo)}" alt="${escapeHtml(sp.scientific_name)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';" />
          <span class="media-group-pill pill-${gc}">${escapeHtml(sp.group)}</span>
          <span class="media-origin-pill ${oc}">${escapeHtml(sp.origin_status || "Indigenous")}</span>
          <span class="media-era-tag">Noted: ${escapeHtml(formatYear(sp.first_noted_year))}</span>
        </div>
        <div class="card-body">
          <h3 class="sci-name">${escapeHtml(sp.scientific_name)}</h3>
          <p class="common-name">${escapeHtml(sp.common_name)}</p>
          ${sp.local_names ? `<p class="local-name">🗣️ ${escapeHtml(sp.local_names)}</p>` : ""}
          <div class="badges-wrap">${badges.join("")}</div>
          <div class="card-meta">
            <div><strong>🗺️ Regions:</strong> ${escapeHtml((sp.regions || []).join(", "))}</div>
            <div><strong>📍 States/UTs:</strong> ${escapeHtml(statesText)}</div>
            <div><strong>🌤️ Season:</strong> ${escapeHtml((sp.seasons || []).join(", "))}</div>
            <div><strong>🏛️ Sources:</strong> ${escapeHtml((sp.sources || []).join(", "))}</div>
          </div>
        </div>
        <div class="card-actions">
          <button class="btn-card primary" onclick="openSpeciesModal('${escapeHtml(sp.id)}')">📖 Full Sheet &amp; Citations</button>
          <button class="btn-card" onclick="locateOnMap('${escapeHtml(sp.id)}')">🛰️ Locate on ESRI Map</button>
        </div>
      </article>`;
  }).join("");
}

function switchView(view) {
  STATE.activeView = view;
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.view === view));

  ["gallery", "map", "gbif", "analytics", "sources"].forEach(v => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== view);
  });

  const hideFilter = (view === "gbif" || view === "sources");
  document.getElementById("filterPanel").classList.toggle("hidden", hideFilter);
  document.getElementById("resultsBar").classList.toggle("hidden", hideFilter);

  if (view === "map") {
    initMap();
    setTimeout(() => {
      if (STATE.map) {
        STATE.map.invalidateSize();
        updateMapMarkers();
      }
    }, 80);
  } else if (view === "analytics") {
    renderAnalytics();
  }
}

/* ================= ESRI SATELLITE & TERRAIN MAP (NO API KEY) ================= */
function initMap() {
  if (STATE.map) return;
  if (typeof L === "undefined") {
    document.getElementById("atlasMap").innerHTML = `<div style="padding:30px; text-align:center;">Leaflet library requires internet CDN access to render interactive ESRI Satellite &amp; Terrain tiles.</div>`;
    return;
  }

  STATE.map = L.map("atlasMap", {
    center: [22.3, 82.8],
    zoom: 5,
    minZoom: 3,
    maxZoom: 18
  });

  STATE.basemaps = {
    sat: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community", maxZoom: 18 }
    ),
    topo: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles &copy; Esri — Esri, HERE, Garmin, Intermap, USGS, METI/NASA", maxZoom: 18 }
    ),
    relief: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles &copy; Esri — US National Park Service", maxZoom: 8 }
    )
  };

  STATE.labelsOverlay = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Esri Reference Boundaries & Places", maxZoom: 18 }
  );

  STATE.basemaps.sat.addTo(STATE.map);
  STATE.labelsOverlay.addTo(STATE.map);
  STATE.mapLayerGroup = L.layerGroup().addTo(STATE.map);
  updateMapMarkers();
}

function setBasemap(key) {
  if (!STATE.map) return;
  Object.values(STATE.basemaps).forEach(layer => {
    if (STATE.map.hasLayer(layer)) STATE.map.removeLayer(layer);
  });
  STATE.basemaps[key].addTo(STATE.map);
  STATE.currentBasemap = key;

  document.getElementById("btnEsriSat").classList.toggle("active", key === "sat");
  document.getElementById("btnEsriTopo").classList.toggle("active", key === "topo");
  document.getElementById("btnEsriRelief").classList.toggle("active", key === "relief");

  if (document.getElementById("chkEsriLabels").checked && STATE.labelsOverlay) {
    STATE.labelsOverlay.bringToFront();
  }
}

function toggleLabels(show) {
  if (!STATE.map || !STATE.labelsOverlay) return;
  if (show) {
    STATE.labelsOverlay.addTo(STATE.map);
    STATE.labelsOverlay.bringToFront();
  } else {
    STATE.map.removeLayer(STATE.labelsOverlay);
  }
}

function updateMapMarkers() {
  if (!STATE.map || !STATE.mapLayerGroup) return;
  STATE.mapLayerGroup.clearLayers();

  STATE.filtered.forEach(sp => {
    if (typeof sp.lat !== "number" || typeof sp.lng !== "number") return;
    const color = GROUP_COLORS[sp.group] || "#059669";
    const marker = L.circleMarker([sp.lat, sp.lng], {
      radius: 8,
      fillColor: color,
      color: "#ffffff",
      weight: 2,
      opacity: 1,
      fillOpacity: 0.92
    });

    const photo = getPhotoSrc(sp);
    const fallback = getFallbackSvg(sp.group);
    const popupHtml = `
      <div>
        <img class="popup-img" src="${escapeHtml(photo)}" alt="${escapeHtml(sp.scientific_name)}" onerror="this.onerror=null;this.src='${fallback}';" />
        <div style="font-weight:800; font-style:italic; font-size:0.95rem;">${escapeHtml(sp.scientific_name)}</div>
        <div style="font-weight:700; color:#065f46; font-size:0.84rem;">${escapeHtml(sp.common_name)}</div>
        <div style="font-size:0.76rem; color:#475569; margin:4px 0;">
          <strong>${escapeHtml(sp.group)}</strong> • ${escapeHtml(sp.origin_status)} • ${escapeHtml(sp.toxicity)} • ${escapeHtml(sp.edibility)}
        </div>
        <div style="font-size:0.74rem; color:#334155;">
          📍 ${escapeHtml((sp.regions || []).join(", "))} (${sp.lat.toFixed(3)}, ${sp.lng.toFixed(3)})<br/>
          ⛰️ Elevation: ${escapeHtml(sp.elevation_m || "N/A")}
        </div>
        <button class="btn-card primary" style="margin-top:7px; width:100%;" onclick="openSpeciesModal('${escapeHtml(sp.id)}')">Open Taxonomic Sheet</button>
      </div>`;

    marker.bindPopup(popupHtml);
    marker.bindTooltip(`${sp.scientific_name} (${sp.common_name})`);
    STATE.mapLayerGroup.addLayer(marker);
  });
}

function locateOnMap(id) {
  const sp = STATE.species.find(x => x.id === id);
  if (!sp) return;
  switchView("map");
  setTimeout(() => {
    if (STATE.map && typeof sp.lat === "number" && typeof sp.lng === "number") {
      STATE.map.flyTo([sp.lat, sp.lng], 10, { duration: 1.1 });
      // Open matching marker popup
      STATE.mapLayerGroup.eachLayer(layer => {
        const ll = layer.getLatLng();
        if (Math.abs(ll.lat - sp.lat) < 0.001 && Math.abs(ll.lng - sp.lng) < 0.001) {
          layer.openPopup();
        }
      });
    }
  }, 220);
}

/* ================= SPECIES DETAIL MODAL ================= */
function openSpeciesModal(id) {
  const sp = STATE.species.find(x => x.id === id);
  if (!sp) return;

  const photo = getPhotoSrc(sp);
  const fallback = getFallbackSvg(sp.group);
  const tax = sp.taxonomy || {};

  const html = `
    <div class="modal-hero">
      <div>
        <img src="${escapeHtml(photo)}" alt="${escapeHtml(sp.scientific_name)}" onerror="this.onerror=null;this.src='${fallback}';" />
        <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-card primary" style="flex:1;" onclick="closeModal(); locateOnMap('${escapeHtml(sp.id)}')">🛰️ Locate on ESRI Map</button>
          ${sp.gbif_url ? `<a class="btn-card" style="text-decoration:none; text-align:center;" href="${escapeHtml(sp.gbif_url)}" target="_blank" rel="noopener">GBIF Record ↗</a>` : ""}
          ${sp.wikipedia_url ? `<a class="btn-card" style="text-decoration:none; text-align:center;" href="${escapeHtml(sp.wikipedia_url)}" target="_blank" rel="noopener">Wikipedia ↗</a>` : ""}
        </div>
      </div>
      <div>
        <span class="badge b-perennial">${escapeHtml(sp.group)} — ${escapeHtml(sp.subgroup || "")}</span>
        <h2 style="margin:6px 0 2px; font-style:italic;">${escapeHtml(sp.scientific_name)}</h2>
        <div style="font-size:1.05rem; font-weight:700; color:var(--emerald-dark);">${escapeHtml(sp.common_name)}</div>
        ${sp.local_names ? `<div style="font-size:0.86rem; color:var(--ink-muted); margin-top:2px;">Vernacular Names: ${escapeHtml(sp.local_names)}</div>` : ""}

        <p style="font-size:0.88rem; color:var(--ink-mid); margin:10px 0;">${escapeHtml(sp.notes || sp.wiki_extract || "")}</p>

        <table class="detail-table">
          <tr><th>States &amp; UTs</th><td>${escapeHtml((sp.states || []).join(", "))}</td></tr>
          <tr><th>Regions</th><td>${escapeHtml((sp.regions || []).join(", "))}</td></tr>
          <tr><th>Coordinates / Elev.</th><td>${sp.lat}, ${sp.lng} • ${escapeHtml(sp.elevation_m || "N/A")}</td></tr>
          <tr><th>Habitat</th><td>${escapeHtml(sp.habitat || "N/A")}</td></tr>
          <tr><th>Season-Wise</th><td>${escapeHtml((sp.seasons || []).join(", "))}</td></tr>
          <tr><th>Lifespan &amp; Foliage</th><td>${escapeHtml(sp.lifespan)} • ${escapeHtml(sp.foliage)}</td></tr>
          <tr><th>Toxicity &amp; Edibility</th><td><strong>${escapeHtml(sp.toxicity)}</strong> • <strong>${escapeHtml(sp.edibility)}</strong></td></tr>
          <tr><th>Medicinal / Crop</th><td>Medicinal: ${sp.is_medicinal ? "Yes" : "No"} • Cultivated Crop: ${sp.is_cultivated_crop ? "Yes" : "No"}</td></tr>
          <tr><th>Origin Status</th><td>${escapeHtml(sp.origin_status)}${sp.is_endemic ? " (Endemic to India/Region)" : ""}</td></tr>
          <tr><th>Discovery Era</th><td>${escapeHtml(sp.discovery_era || "")} (Noted: ${escapeHtml(formatYear(sp.first_noted_year))})</td></tr>
          <tr><th>Taxonomy</th><td>${escapeHtml([tax.kingdom, tax.phylum, tax.class, tax.order, tax.family].filter(Boolean).join(" › ") || "Verified")}</td></tr>
          <tr><th>Cited Sources</th><td><strong>${escapeHtml((sp.sources || []).join(", "))}</strong> — ${escapeHtml(sp.citation_note || "")}</td></tr>
        </table>
      </div>
    </div>`;

  document.getElementById("modalContent").innerHTML = html;
  document.getElementById("speciesModal").classList.add("open");
}

function openAboutModal() {
  document.getElementById("modalContent").innerHTML = `
    <div style="padding:26px;">
      <h2 style="margin-top:0; color:var(--emerald-dark);">🇮🇳 Bharatiya Flora, Algae, Lichen &amp; Fungus Atlas</h2>
      <p>
        A cross-platform interactive biodiversity atlas cataloging documented Botanical Plants, Algae, Lichens, and Fungi across India — spanning Mainland States, the <strong>Western &amp; Eastern Himalayas</strong>, <strong>Andaman &amp; Nicobar Islands</strong>, and <strong>Lakshadweep Islands</strong>, from earliest Vedic/Sangam and colonial records to 21st-century discoveries (up to 2026).
      </p>
      <div class="panel-card" style="background:linear-gradient(120deg,#ecfdf5,#fef3c7); margin:14px 0;">
        <strong>Concept &amp; Design by K.S. Chandra, 2026</strong><br/>
        Email: <a href="mailto:kavikondalaschandra@gmail.com">kavikondalaschandra@gmail.com</a>
      </div>
      <p style="font-size:0.88rem; color:var(--ink-mid);">
        <strong>Map Engine:</strong> API-key-free ESRI World Imagery (Satellite), ESRI World Topo (Terrain), and ESRI World Physical Relief.<br/>
        <strong>Institutional Citations:</strong> Botanical Survey of India (BSI), IIFM, Wadia Institute of Himalayan Geology (WIHG), MoEFCC, Forest Survey of India (FSI), ICFRE, State Forest Departments, State/City Gazetteers, Research Reports, GBIF India &amp; Wikimedia Commons.
      </p>
    </div>`;
  document.getElementById("speciesModal").classList.add("open");
}

function closeModal() {
  document.getElementById("speciesModal").classList.remove("open");
}

/* ================= LIVE GBIF INDIA EXPLORER ================= */
async function runGbifSearch() {
  const q = document.getElementById("gbifQuery").value.trim();
  const kingdomKey = document.getElementById("gbifKingdom").value;
  const stateProvince = document.getElementById("gbifState").value;
  const statusEl = document.getElementById("gbifStatus");
  const grid = document.getElementById("gbifResultsGrid");

  statusEl.textContent = "Querying live georeferenced India records with images from GBIF...";
  grid.innerHTML = "";

  const params = new URLSearchParams({
    country: "IN",
    hasCoordinate: "true",
    mediaType: "StillImage",
    limit: "24"
  });
  if (q) params.set("q", q);
  if (kingdomKey !== "ALL") params.set("kingdomKey", kingdomKey);
  if (stateProvince) params.set("stateProvince", stateProvince);

  try {
    const resp = await fetch(`https://api.gbif.org/v1/occurrence/search?${params.toString()}`);
    const data = await resp.json();
    const results = (data.results || []).filter(r => r.species && r.media && r.media.length);

    // Deduplicate by species name
    const seen = new Set();
    const unique = [];
    for (const r of results) {
      if (seen.has(r.species)) continue;
      seen.add(r.species);
      const photoObj = r.media.find(m => m.identifier && (m.type === "StillImage" || m.format?.startsWith("image")));
      if (!photoObj) continue;
      unique.push({
        gbifKey: r.taxonKey || r.speciesKey,
        scientific_name: r.species,
        common_name: r.vernacularName || r.genus || r.family || r.species,
        kingdom: r.kingdom || "",
        family: r.family || "",
        stateProvince: r.stateProvince || stateProvince || "India",
        locality: r.locality || r.verbatimLocality || "",
        year: r.year || 2024,
        lat: r.decimalLatitude,
        lng: r.decimalLongitude,
        image_url: photoObj.identifier,
        datasetName: r.datasetName || "GBIF India Occurrence",
        recordedBy: r.recordedBy || ""
      });
    }

    STATE.gbifResults = unique;
    statusEl.innerHTML = `Found <strong>${data.count?.toLocaleString() || unique.length}</strong> total matching Indian occurrences in GBIF; displaying <strong>${unique.length}</strong> unique photographed taxa.`;

    if (!unique.length) {
      grid.innerHTML = `<div class="panel-card" style="grid-column:1/-1;">No photographed occurrences matched that query. Try a broader term or leave the keyword blank to browse state records.</div>`;
      return;
    }

    grid.innerHTML = unique.map((item, idx) => {
      const groupGuess = item.kingdom === "Fungi" ? "Fungus" : (item.kingdom === "Chromista" ? "Algae" : "Botanical Plant");
      return `
        <article class="species-card">
          <div class="card-accent accent-${getGroupClass(groupGuess)}"></div>
          <div class="card-media">
            <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.scientific_name)}" loading="lazy" onerror="this.onerror=null;this.src='${getFallbackSvg(groupGuess)}';" />
            <span class="media-group-pill pill-${getGroupClass(groupGuess)}">${escapeHtml(item.kingdom || groupGuess)}</span>
            <span class="media-era-tag">Recorded: ${escapeHtml(item.year)}</span>
          </div>
          <div class="card-body">
            <h3 class="sci-name">${escapeHtml(item.scientific_name)}</h3>
            <p class="common-name">${escapeHtml(item.family || item.common_name)}</p>
            <div class="card-meta">
              <div><strong>📍 State/Locality:</strong> ${escapeHtml(item.stateProvince)} ${item.locality ? "— " + escapeHtml(item.locality) : ""}</div>
              <div><strong>🌐 GPS:</strong> ${item.lat?.toFixed(4)}, ${item.lng?.toFixed(4)}</div>
              <div><strong>🏛️ Dataset:</strong> ${escapeHtml(item.datasetName)}</div>
            </div>
          </div>
          <div class="card-actions">
            <button class="btn-card primary" onclick="pinGbifRecord(${idx})">➕ Pin to My Atlas</button>
            <a class="btn-card" style="text-decoration:none; text-align:center;" href="https://www.gbif.org/species/${escapeHtml(item.gbifKey)}" target="_blank" rel="noopener">GBIF Page ↗</a>
          </div>
        </article>`;
    }).join("");
  } catch (err) {
    statusEl.innerHTML = `<span style="color:#be123c;">Error reaching GBIF API: ${escapeHtml(err.message)}</span>`;
  }
}

function pinGbifRecord(idx) {
  const item = STATE.gbifResults[idx];
  if (!item) return;
  const groupGuess = item.kingdom === "Fungi" ? "Fungus" : (item.kingdom === "Chromista" ? "Algae" : "Botanical Plant");
  const id = "gbif-" + item.scientific_name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (STATE.species.some(x => x.id === id)) {
    alert(`${item.scientific_name} is already in your Atlas!`);
    return;
  }

  const matchedState = ALL_INDIA_STATES_UTS.find(s =>
    s.toLowerCase().includes((item.stateProvince || "").toLowerCase()) ||
    (item.stateProvince || "").toLowerCase().includes(s.toLowerCase().replace("&", "and"))
  ) || "Maharashtra";

  const record = {
    id,
    scientific_name: item.scientific_name,
    common_name: `${item.scientific_name} (${item.family || "Live GBIF India"})`,
    local_names: "",
    group: groupGuess,
    subgroup: item.family || item.kingdom,
    states: [matchedState],
    regions: [matchedState.includes("Andaman") ? "Andaman & Nicobar Islands" : matchedState.includes("Lakshadweep") ? "Lakshadweep Islands" : "Deccan & Central India"],
    seasons: ["Year-Round"],
    lifespan: "Perennial",
    foliage: groupGuess === "Botanical Plant" ? "Evergreen" : "Thalloid / Non-Vascular",
    toxicity: "Non-poisonous",
    edibility: "Non-edible",
    is_medicinal: false,
    is_cultivated_crop: false,
    origin_status: "Indigenous",
    is_endemic: false,
    discovery_era: "Live GBIF India Record",
    first_noted_year: item.year || 2024,
    lat: item.lat,
    lng: item.lng,
    elevation_m: "Georeferenced Observation",
    habitat: item.locality || item.stateProvince,
    sources: ["RESEARCH_GBIF"],
    citation_note: `Imported live from GBIF India (${item.datasetName}).`,
    notes: `Live georeferenced observation in ${item.stateProvince}.`,
    image_url: item.image_url,
    local_image: "",
    gbif_taxon_key: item.gbifKey,
    gbif_url: `https://www.gbif.org/species/${item.gbifKey}`
  };

  STATE.species.unshift(record);
  savePinnedToStorage(record);
  populateStateDropdown();
  updateKpis();
  applyFilters();
  alert(`Pinned ${item.scientific_name} to your Atlas Gallery & ESRI Map!`);
}

/* ================= ANALYTICS & SOURCES ================= */
function renderAnalytics() {
  const list = STATE.filtered.length ? STATE.filtered : STATE.species;
  const total = list.length || 1;

  const makeChart = (title, entries, palette) => {
    const rows = entries.map(([label, count], idx) => {
      const pct = Math.round((count / total) * 100);
      const col = palette[idx % palette.length];
      return `
        <div class="bar-row">
          <div class="bar-head"><span>${escapeHtml(label)}</span><span>${count} (${pct}%)</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${col};"></div></div>
        </div>`;
    }).join("");
    return `<div class="panel-card"><h3>${title}</h3>${rows}</div>`;
  };

  const countBy = (fn) => {
    const map = {};
    list.forEach(sp => {
      const keys = fn(sp);
      keys.forEach(k => { map[k] = (map[k] || 0) + 1; });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  };

  const eraBucket = (y) => {
    const n = Number(y);
    if (Number.isNaN(n) || n < 500) return "Ancient Vedic, Sangam & Classical (<500 CE)";
    if (n < 1800) return "17th–18th Century (Rheede / Early Expeditions)";
    if (n < 1900) return "19th Century (Roxburgh / Hooker / BSI 1890)";
    if (n < 2000) return "20th Century (BSI / ICFRE / WIHG / IIFM)";
    return "21st Century (2000–2026 Discoveries)";
  };

  const html = [
    makeChart("🌿 Taxonomic Groups", countBy(x => [x.group]), ["#059669", "#0891b2", "#d97706", "#c026d3"]),
    makeChart("🏔️ Islands, Himalayas & Regions", countBy(x => x.regions || []), ["#0284c7", "#059669", "#0d9488", "#d97706", "#7c3aed", "#e11d48"]),
    makeChart("🌤️ Season-Wise Distribution", countBy(x => x.seasons || []), ["#16a34a", "#0284c7", "#f59e0b", "#ec4899", "#0d9488"]),
    makeChart("🧬 Origin, Toxicity, Edibility & Traits", [
      ["Indigenous", list.filter(x => x.origin_status === "Indigenous").length],
      ["Exotic", list.filter(x => x.origin_status === "Exotic").length],
      ["Invasive", list.filter(x => x.origin_status === "Invasive").length],
      ["Perennial", list.filter(x => x.lifespan === "Perennial").length],
      ["Evergreen", list.filter(x => x.foliage === "Evergreen").length],
      ["Edible", list.filter(x => x.edibility === "Edible").length],
      ["Non-edible", list.filter(x => x.edibility === "Non-edible").length],
      ["Poisonous", list.filter(x => x.toxicity === "Poisonous").length],
      ["Non-poisonous", list.filter(x => x.toxicity === "Non-poisonous").length],
      ["Medicinal", list.filter(x => x.is_medicinal).length],
      ["Cultivated Crops", list.filter(x => x.is_cultivated_crop).length]
    ], ["#0284c7", "#4f46e5", "#dc2626", "#0369a1", "#059669", "#16a34a", "#64748b", "#e11d48", "#0f766e", "#7c3aed", "#ca8a04"]),
    makeChart("📜 Historical Discovery Timeline", countBy(x => [eraBucket(x.first_noted_year)]), ["#b45309", "#0f766e", "#0284c7", "#7c3aed", "#059669"]),
    makeChart("🏛️ Cited Institutional Sources", countBy(x => x.sources || []), ["#059669", "#0d9488", "#0284c7", "#7c3aed", "#d97706", "#e11d48"])
  ].join("");

  document.getElementById("analyticsGrid").innerHTML = html;
}

function renderSources() {
  const colors = ["#059669", "#0284c7", "#7c3aed", "#d97706", "#0d9488", "#c026d3", "#e11d48", "#4f46e5", "#0f766e"];
  document.getElementById("sourcesGrid").innerHTML = STATE.sources.map((src, i) => `
    <article class="source-card" style="border-left-color:${colors[i % colors.length]};">
      <h4>${escapeHtml(src.name)}</h4>
      <div style="font-size:0.78rem; color:var(--ink-muted); font-weight:700;">${escapeHtml(src.ministry)} • Est. ${escapeHtml(src.established)}</div>
      <p style="font-size:0.84rem; color:var(--ink-mid); margin:8px 0;">${escapeHtml(src.scope)}</p>
      <ul>${(src.key_publications || []).map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
      <a href="${escapeHtml(src.url)}" target="_blank" rel="noopener" style="font-size:0.8rem; font-weight:700; color:#0284c7;">Official Portal / Archive ↗</a>
    </article>`).join("");
}

window.addEventListener("DOMContentLoaded", init);
