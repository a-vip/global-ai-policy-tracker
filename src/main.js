import './style.css';
import { geoEqualEarth, geoPath, geoGraticule10 } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import 'd3-transition';

// DOM Elements
const infoPanel = document.getElementById('info-panel');
const closePanelBtn = document.getElementById('close-panel');
const panelTitleEl = document.getElementById('panel-title');
const panelRegionTagEl = document.getElementById('panel-region-tag');
const panelMaturityBadgeEl = document.getElementById('panel-maturity-badge');
const panelTopSectorEl = document.getElementById('panel-top-sector');
const overallStatusEl = document.getElementById('overall-status');
const statTotalEl = document.getElementById('stat-total');
const statEnactedPanelEl = document.getElementById('stat-enacted-panel');
const statProposedPanelEl = document.getElementById('stat-proposed-panel');
const statRatePanelEl = document.getElementById('stat-rate-panel');
const euMemberBannerEl = document.getElementById('eu-member-banner');
const includeEuCheckbox = document.getElementById('include-eu-laws-checkbox');
const subjurisdictionWrapEl = document.getElementById('subjurisdiction-wrap');
const subjurisdictionSelectEl = document.getElementById('subjurisdiction-select');
const panelSearchInputEl = document.getElementById('panel-search-input');
const regulationsListEl = document.getElementById('regulations-list');

const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const searchDropdown = document.getElementById('search-dropdown');
const sectorFilterSelect = document.getElementById('sector-filter-select');
const tabBtns = document.querySelectorAll('.tab-btn');
const timelineBtns = document.querySelectorAll('.timeline-btn');
const timelineActiveBadge = document.getElementById('timeline-active-badge');
const legendBtns = document.querySelectorAll('#interactive-legend .legend-item');
const mapModeBtns = document.querySelectorAll('.map-mode-btn');
const dockPills = document.querySelectorAll('.dock-pill');
const mapContainerEl = document.getElementById('map');
const mapTooltipEl = document.getElementById('map-tooltip');

const shareRegionBtn = document.getElementById('share-region-btn');
const exportRegionXlsBtn = document.getElementById('export-region-xls-btn');
const exportRegionCsvBtn = document.getElementById('export-region-csv-btn');
const exportRegionJsonBtn = document.getElementById('export-region-json-btn');
const exportAllXlsBtn = document.getElementById('export-all-xls-btn');
const exportAllCsvBtn = document.getElementById('export-all-csv-btn');
const exportAllJsonBtn = document.getElementById('export-all-csv-btn') ? document.getElementById('export-all-json-btn') : null;
const panelDragHandle = document.getElementById('panel-drag-handle');

// Equal Earth Map Engine State (D3 Geo + D3 Zoom)
let mapWidth = mapContainerEl ? (mapContainerEl.clientWidth || 1200) : 1200;
let mapHeight = mapContainerEl ? (mapContainerEl.clientHeight || 720) : 720;
let currentZoomK = 1;
let hasUserInteracted = false;
let mobileInitialApplied = false;

function isLightMode() {
  return document.documentElement.getAttribute('data-theme') === 'light';
}

const eeSvg = select('#map')
  .append('svg')
  .attr('class', 'ee-map-svg')
  .attr('width', '100%')
  .attr('height', '100%')
  .attr('viewBox', `0 0 ${mapWidth} ${mapHeight}`)
  .attr('preserveAspectRatio', 'xMidYMid meet');

const eeDefs = eeSvg.append('defs');
const oceanGrad = eeDefs.append('radialGradient')
  .attr('id', 'ee-ocean-grad')
  .attr('cx', '50%').attr('cy', '46%').attr('r', '62%');
const oceanStop0 = oceanGrad.append('stop').attr('offset', '0%').attr('stop-color', '#0a162d');
const oceanStop1 = oceanGrad.append('stop').attr('offset', '100%').attr('stop-color', '#030815');

const eeViewport = eeSvg.append('g').attr('class', 'ee-viewport');
const eeSpherePath = eeViewport.append('path').attr('class', 'ee-sphere').attr('vector-effect', 'non-scaling-stroke').datum({ type: 'Sphere' });
const eeGraticulePath = eeViewport.append('path').attr('class', 'ee-graticule').attr('vector-effect', 'non-scaling-stroke').datum(geoGraticule10());
const eeCountriesGroup = eeViewport.append('g').attr('class', 'ee-countries');
const eeNodesGroup = eeViewport.append('g').attr('class', 'ee-nodes');

const eeProjection = geoEqualEarth();
const eePathGen = geoPath(eeProjection);

function getNodeRadiusForZoom(k = currentZoomK) {
  const base = mapWidth <= 768 ? 3.2 : 4.2;
  return base / Math.pow(Math.max(0.9, k), 0.72);
}

function syncNodeRadiusCss(k = currentZoomK) {
  const r = getNodeRadiusForZoom(k);
  const node = eeNodesGroup.node();
  if (node) {
    node.style.setProperty('--ee-node-r', `${r.toFixed(2)}px`);
  }
  return r;
}

function applyTrackerTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem('avi-theme', next);
  } catch {
    // ignore storage restriction inside cross-origin iframe
  }
  if (next === 'light') {
    oceanStop0.attr('stop-color', '#e0f2fe');
    oceanStop1.attr('stop-color', '#cbd5e1');
  } else {
    oceanStop0.attr('stop-color', '#0a162d');
    oceanStop1.attr('stop-color', '#030815');
  }
  if (countriesSelection) {
    updateCountryStyles();
  }
}

window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'avi-theme') {
    applyTrackerTheme(event.data.theme);
  }
});
window.addEventListener('storage', (event) => {
  if (event.key === 'avi-theme' && event.newValue) {
    applyTrackerTheme(event.newValue);
  }
});
applyTrackerTheme(document.documentElement.getAttribute('data-theme') || 'light');

function applyMobileInitialFraming(animate = false) {
  if (mapWidth > 768) {
    if (animate) {
      eeSvg.transition().duration(480).call(eeZoom.transform, zoomIdentity);
    } else {
      eeSvg.call(eeZoom.transform, zoomIdentity);
    }
    return;
  }
  // Comfortable mobile framing on Europe/Africa/Middle East/Asia while allowing pinch-out to full world
  const focusPt = eeProjection([14, 22]);
  if (!focusPt) return;
  const scale = 1.95;
  const tx = mapWidth * 0.5 - focusPt[0] * scale;
  const ty = mapHeight * 0.48 - focusPt[1] * scale;
  const t = zoomIdentity.translate(tx, ty).scale(scale);
  if (animate) {
    eeSvg.transition().duration(480).call(eeZoom.transform, t);
  } else {
    eeSvg.call(eeZoom.transform, t);
  }
}

function updateProjectionFit() {
  if (!mapContainerEl) return;
  mapWidth = Math.max(320, mapContainerEl.clientWidth || window.innerWidth);
  mapHeight = Math.max(360, mapContainerEl.clientHeight || window.innerHeight);
  eeSvg.attr('viewBox', `0 0 ${mapWidth} ${mapHeight}`);

  const isMob = mapWidth <= 768;
  const padTop = isMob ? 62 : 98;
  const padBottom = isMob ? 120 : 112;
  const padSide = isMob ? 6 : 16;

  eeProjection.fitExtent(
    [[padSide, padTop], [mapWidth - padSide, mapHeight - padBottom]],
    { type: 'Sphere' }
  );
  eeSpherePath.attr('d', eePathGen);
  eeGraticulePath.attr('d', eePathGen);
  if (countriesSelection) {
    countriesSelection.attr('d', eePathGen);
  }
  eeZoom.translateExtent([
    [-mapWidth * 0.45, -mapHeight * 0.4],
    [mapWidth * 1.45, mapHeight * 1.4]
  ]);

  if (isMob && !mobileInitialApplied && !hasUserInteracted) {
    mobileInitialApplied = true;
    applyMobileInitialFraming(false);
  }
  syncNodeRadiusCss(currentZoomK);

  if (regulationsData.length) {
    renderMarkers();
  }
}

const eeZoom = zoom()
  .scaleExtent([0.9, 12])
  .translateExtent([
    [-mapWidth * 0.45, -mapHeight * 0.4],
    [mapWidth * 1.45, mapHeight * 1.4]
  ])
  .on('start', (event) => {
    if (event.sourceEvent) {
      hasUserInteracted = true;
    }
  })
  .on('zoom', (event) => {
    currentZoomK = event.transform.k;
    eeViewport.attr('transform', event.transform.toString());
    syncNodeRadiusCss(currentZoomK);
  })
  .on('end', () => {
    const r = syncNodeRadiusCss(currentZoomK);
    eeNodesGroup.selectAll('.ee-node').attr('r', r.toFixed(2));
  });

eeSvg.call(eeZoom);

const colors = {
  Banned: '#f43f5e',
  Proposed: '#facc15',
  Policy: '#c084fc',
  Passed: '#38bdf8',
  InEffect: '#10b981',
  Unregulated: '#475569',
  Default: 'rgba(15, 23, 42, 0.85)'
};

const MULTILATERAL_HUB_DEFS = {
  'European Union': {
    title: 'European Union (Supranational)',
    region: 'Europe & Supranational',
    coords: [9.0, 50.2],
    zoom: 3.4,
    match: (r) => r.country === 'European Union'
  },
  'United Nations': {
    title: 'United Nations (UNGA, CCW GGE & UNIDIR)',
    region: 'Multilateral / Geneva & New York',
    coords: [6.14, 46.2],
    zoom: 2.8,
    match: (r) => /\b(united nations|unga|unidir|ccw|global digital compact|a_78_l\.49|a\/78\/l\.49)\b/i.test(`${r.title} ${r.subJurisdiction} ${r.description}`)
  },
  'Council of Europe': {
    title: 'Council of Europe (CETS 225 & Conv. 108)',
    region: 'Multilateral / Strasbourg',
    coords: [7.75, 48.58],
    zoom: 3.6,
    match: (r) => /council of europe|framework convention|convention 108/i.test(`${r.title} ${r.subJurisdiction} ${r.description}`)
  },
  'African Union': {
    title: 'African Union Continental Strategy',
    region: 'Africa & AUDA-NEPAD',
    coords: [22.0, 2.0],
    zoom: 2.6,
    match: (r) => r.country === 'African Union'
  },
  'OECD': {
    title: 'OECD & GPAI Principles',
    region: 'Intergovernmental / Paris',
    coords: [2.35, 48.85],
    zoom: 3.2,
    match: (r) => /\b(oecd|gpai)\b/i.test(`${r.title} ${r.subJurisdiction} ${r.description} ${r.area}`)
  },
  'G7': {
    title: 'G7 Hiroshima AI Process & Code of Conduct',
    region: 'G7 Multilateral Framework',
    coords: [132.45, 34.38],
    zoom: 3.1,
    match: (r) => /\b(g7|hiroshima)\b/i.test(`${r.title} ${r.subJurisdiction} ${r.description}`)
  },
  'Global Summits': {
    title: 'Global AI Summits & Historic Treaties',
    region: 'International Summits & Treaties',
    coords: [12.0, 28.0],
    zoom: 1.9,
    match: (r) => r.country === 'Global' || /\b(bletchley|seoul|reaim|martens|geneva conventions|losing humanity)\b/i.test(`${r.title} ${r.subJurisdiction}`)
  },
  'United States': {
    title: 'United States (Federal & 50 States)',
    region: 'North America',
    coords: [-96.5, 38.5],
    zoom: 2.8,
    match: (r) => r.country === 'United States'
  }
};

// Global App State
let regulationsData = [];
let countrySummary = {};
let countriesSelection = null;
let countryFeatureMap = {};

let currentFilter = 'all';            // Panel status tab
let currentGlobalStatusFilter = 'all'; // Map legend status filter
let currentSectorFilter = 'all';      // Sector dropdown
let currentYearFilter = 'all';        // Timeline year scrubber
let currentRiskFilter = 'all';        // Substantive risk domain filter
let currentMapMode = 'clean';         // 'clean' (default Equal Earth, zero fill) | 'stance' | 'density'

let selectedRegion = null;
let currentSpecificReg = null;
let currentSubJurisdiction = 'all';
let currentPanelSearch = '';
let includeEuLaws = true;

// Analytics State
let areaStats = {};
let currentSortColumn = 'total';
let currentSortOrder = -1;
let lbSortColumn = 'maturityScore';
let lbSortOrder = -1;

// Chart.js Instances
let ChartLib = null;
let statsChartInstance = null;
let velocityChartInstance = null;
let statusDoughnutInstance = null;
let regionalBarInstance = null;
let compareChartInstance = null;

async function getChartJS() {
  if (!ChartLib) {
    const mod = await import('chart.js/auto');
    ChartLib = mod.default;
  }
  return ChartLib;
}

// Toast Utility
function showToast(message, icon = 'fa-check-circle', duration = 2600) {
  const toast = document.getElementById('toast-notification');
  const toastMsg = document.getElementById('toast-msg');
  if (!toast || !toastMsg) return;
  toastMsg.textContent = message;
  const iconEl = toast.querySelector('.toast-icon');
  if (iconEl) iconEl.className = `fas ${icon} toast-icon`;
  toast.classList.remove('hidden');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.add('hidden'), duration);
}

// Bulletproof Clipboard Copy
async function copyToClipboard(text) {
  if (!text) return false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function highlightQuery(text, query) {
  if (!text || !query) return escapeHtml(text);
  const regex = new RegExp(`(${query.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')})`, 'gi');
  return escapeHtml(text).replace(regex, '<span style="color: #38bdf8; font-weight: 700; text-decoration: underline;">$1</span>');
}

function getShareableUrl(params = {}) {
  const isCustomDomain = window.location.hostname.includes('aviperera.com');
  const baseUrl = isCustomDomain
    ? 'https://aviperera.com/ai-policy-tracker/'
    : window.location.origin + window.location.pathname;
  const url = new URL(baseUrl);
  Object.keys(params).forEach(k => {
    if (params[k] && params[k] !== 'all') url.searchParams.set(k, params[k]);
  });
  return url.toString();
}

function getStatusColor(statusStr) {
  const s = (statusStr || '').toLowerCase();
  if (s.includes('ban')) return colors.Banned;
  if (s.includes('pass')) return colors.Passed;
  if (s.includes('effect') || s.includes('enact') || s.includes('regulat') || s.includes('adopt')) return colors.InEffect;
  if (s.includes('propos') || s.includes('develop') || s.includes('draft') || s.includes('bill')) return colors.Proposed;
  if (s.includes('polic') || s.includes('strateg') || s.includes('framework')) return colors.Policy;
  return colors.Unregulated;
}

function getStatusClass(statusStr) {
  const s = (statusStr || '').toLowerCase();
  if (s.includes('ban')) return 'banned';
  if (s.includes('pass')) return 'passed';
  if (s.includes('effect') || s.includes('enact') || s.includes('regulat') || s.includes('adopt')) return 'in-effect';
  if (s.includes('propos') || s.includes('develop') || s.includes('draft') || s.includes('bill')) return 'proposed';
  if (s.includes('polic') || s.includes('strateg') || s.includes('framework')) return 'policy';
  return 'unregulated';
}

// Resolve GeoJSON feature name to canonical country name
function resolveCanonicalCountry(nameOrAlias) {
  if (!nameOrAlias) return 'Global';
  const entry = countrySummary[nameOrAlias];
  if (entry) {
    return entry.canonicalCountry || entry.country || nameOrAlias;
  }
  const low = nameOrAlias.toLowerCase();
  if (low === 'united states of america' || low === 'usa' || low === 'us') return 'United States';
  if (low === 'republic of serbia') return 'Serbia';
  if (low === 'united republic of tanzania') return 'Tanzania';
  if (low === 'swaziland') return 'Eswatini';
  if (low === 'türkiye') return 'Turkey';
  if (low === 'uk' || low === 'great britain') return 'United Kingdom';
  if (low === 'eu') return 'European Union';
  if (low === 'uae') return 'United Arab Emirates';
  return nameOrAlias;
}

// Density Heatmap Color Scale
function getDensityColor(count) {
  if (!count || count <= 0) return 'rgba(255,255,255,0.03)';
  if (count >= 50) return '#ec4899';
  if (count >= 15) return '#a855f7';
  if (count >= 6) return '#6366f1';
  if (count >= 3) return '#3b82f6';
  return '#0ea5e9';
}

// Styling Equal Earth countries: default 'clean' mode keeps continent outlines ultra-crisp
function getCountryFill(feature) {
  const light = isLightMode();
  if (currentMapMode === 'clean') {
    return light ? '#ffffff' : '#111c33';
  }
  const countryName = feature.properties.name;
  const canonical = resolveCanonicalCountry(countryName);
  const summary = countrySummary[canonical] || countrySummary[countryName] || countrySummary[feature.id];

  if (!summary) return light ? '#e2e8f0' : '#090f1d';

  if (currentMapMode === 'density') {
    const totalWithEu = summary.count + (summary.isEUMember ? 4 : 0);
    return getDensityColor(totalWithEu);
  }

  if (currentGlobalStatusFilter !== 'all') {
    let hasMatch = false;
    if (currentGlobalStatusFilter === 'in-effect' && (summary.inEffect > 0 || summary.isEUMember)) hasMatch = true;
    else if (currentGlobalStatusFilter === 'passed' && summary.passed > 0) hasMatch = true;
    else if (currentGlobalStatusFilter === 'proposed' && summary.proposed > 0) hasMatch = true;
    else if (currentGlobalStatusFilter === 'policy' && summary.policy > 0) hasMatch = true;
    else if (currentGlobalStatusFilter === 'banned' && summary.banned > 0) hasMatch = true;
    if (!hasMatch) return light ? '#e2e8f0' : '#090f1d';
  }
  return getStatusColor(summary.overallStance);
}

function updateCountryStyles() {
  if (!countriesSelection) return;
  const light = isLightMode();
  countriesSelection
    .attr('fill', d => getCountryFill(d))
    .attr('fill-opacity', d => {
      if (currentMapMode === 'clean') return 0.96;
      const canonical = resolveCanonicalCountry(d.properties.name);
      const summary = countrySummary[canonical] || countrySummary[d.properties.name] || countrySummary[d.id];
      return summary ? (light ? 0.62 : 0.45) : (light ? 0.85 : 0.72);
    })
    .attr('stroke', () => {
      if (light) {
        return currentMapMode === 'clean' ? 'rgba(71, 85, 105, 0.45)' : 'rgba(51, 65, 85, 0.35)';
      }
      return currentMapMode === 'clean' ? 'rgba(148, 163, 184, 0.32)' : 'rgba(255, 255, 255, 0.16)';
    });
}

// Check if a regulation passes current global filters (Sector, Year, Global Status, Risk Tag)
function passesGlobalFilters(reg) {
  if (currentSectorFilter !== 'all') {
    if ((reg.area || 'General') !== currentSectorFilter) return false;
  }

  if (currentGlobalStatusFilter !== 'all') {
    if (getStatusClass(reg.status) !== currentGlobalStatusFilter) return false;
  }

  if (currentRiskFilter !== 'all') {
    const tags = reg.riskTags || [];
    if (!tags.includes(currentRiskFilter)) return false;
  }

  if (currentYearFilter !== 'all') {
    if (!reg.date || reg.date === 'Unknown Date') return false;
    const year = new Date(reg.date).getFullYear();
    if (isNaN(year)) return false;
    if (currentYearFilter === 'pre-2022') {
      if (year > 2021) return false;
    } else if (year !== parseInt(currentYearFilter, 10)) {
      return false;
    }
  }

  return true;
}

// Update Header Live HUD & Legend Counts
function updateHeaderHUD() {
  const activeRegs = regulationsData.filter(passesGlobalFilters);
  const countriesSet = new Set(activeRegs.map(r => r.country).filter(c => c && c !== 'Global'));
  const enactedCount = activeRegs.filter(r => {
    const sc = getStatusClass(r.status);
    return sc === 'in-effect' || sc === 'passed';
  }).length;
  const defenseCount = activeRegs.filter(r => r.area === 'Government and Military').length;

  const hudPol = document.getElementById('hud-stat-policies');
  const hudCnt = document.getElementById('hud-stat-countries');
  const hudEnact = document.getElementById('hud-stat-enacted');
  const hudDef = document.getElementById('hud-stat-defense');

  if (hudPol) hudPol.textContent = activeRegs.length;
  if (hudCnt) hudCnt.textContent = countriesSet.size || Object.values(countrySummary).filter(c => !c.isAlias && c.country !== 'Global').length;
  if (hudEnact) hudEnact.textContent = enactedCount;
  if (hudDef) hudDef.textContent = defenseCount;

  // Legend counts
  let inEff = 0, pass = 0, prop = 0, pol = 0;
  regulationsData.forEach(r => {
    const sc = getStatusClass(r.status);
    if (sc === 'in-effect') inEff++;
    else if (sc === 'passed') pass++;
    else if (sc === 'proposed') prop++;
    else if (sc === 'policy') pol++;
  });
  const elInEff = document.getElementById('leg-count-ineffect');
  const elPass = document.getElementById('leg-count-passed');
  const elProp = document.getElementById('leg-count-proposed');
  const elPol = document.getElementById('leg-count-policy');
  if (elInEff) elInEff.textContent = `(${inEff})`;
  if (elPass) elPass.textContent = `(${pass})`;
  if (elProp) elProp.textContent = `(${prop})`;
  if (elPol) elPol.textContent = `(${pol})`;
}

function showMapTooltip(html, event) {
  if (!mapTooltipEl || !mapContainerEl) return;
  mapTooltipEl.innerHTML = html;
  mapTooltipEl.classList.remove('hidden');
  const rect = mapContainerEl.getBoundingClientRect();
  const x = Math.min(rect.width - 285, Math.max(12, event.clientX - rect.left + 14));
  const y = Math.min(rect.height - 95, Math.max(12, event.clientY - rect.top - 16));
  mapTooltipEl.style.left = `${x}px`;
  mapTooltipEl.style.top = `${y}px`;
}

function hideMapTooltip() {
  if (mapTooltipEl) mapTooltipEl.classList.add('hidden');
}

// Render crisp static single-circle SVG nodes on Equal Earth projection (zero continuous keyframes = 60fps zoom/pan)
function renderMarkers() {
  eeNodesGroup.selectAll('*').remove();

  const buckets = new Map();
  const nodesData = [];
  const r = syncNodeRadiusCss(currentZoomK);

  regulationsData.forEach(reg => {
    const lon = Number(reg.lon);
    const lat = Number(reg.lat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    if (!passesGlobalFilters(reg)) return;

    const pt = eeProjection([lon, lat]);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return;

    // Deterministic golden-angle micro-spiral dispersion so overlapping nodes remain selectable
    const key = `${lon.toFixed(2)},${lat.toFixed(2)}`;
    const idx = buckets.get(key) || 0;
    buckets.set(key, idx + 1);

    let x = pt[0];
    let y = pt[1];
    if (idx > 0) {
      const angle = idx * 2.399963;
      const dist = 3.8 * Math.sqrt(idx);
      x += Math.cos(angle) * dist;
      y += Math.sin(angle) * dist;
    }

    nodesData.push({
      reg,
      x,
      y,
      color: getStatusColor(reg.status)
    });
  });

  const nodes = eeNodesGroup
    .selectAll('.ee-node')
    .data(nodesData, d => d.reg.id || `${d.reg.title}-${d.x.toFixed(1)}`)
    .enter()
    .append('circle')
    .attr('class', d => `ee-node${currentSpecificReg && d.reg.id === currentSpecificReg.id ? ' is-selected' : ''}`)
    .attr('vector-effect', 'non-scaling-stroke')
    .attr('cx', d => d.x.toFixed(2))
    .attr('cy', d => d.y.toFixed(2))
    .attr('r', r.toFixed(2))
    .attr('fill', d => d.color);

  nodes
    .on('mouseenter', (event, d) => {
      const rItem = d.reg;
      const subLabel = rItem.subJurisdiction && rItem.subJurisdiction !== 'Federal / US' ? ` (${rItem.subJurisdiction})` : '';
      showMapTooltip(
        `<div class="tt-country">${escapeHtml(rItem.country || 'Global')}${escapeHtml(subLabel)}</div>
         <div class="tt-title">${escapeHtml(rItem.title)}</div>
         <div class="tt-meta">${escapeHtml(rItem.status)} &bull; ${escapeHtml(rItem.legalForce || rItem.area || '')}</div>`,
        event
      );
    })
    .on('mousemove', (event) => {
      if (mapTooltipEl && !mapTooltipEl.classList.contains('hidden')) {
        const rect = mapContainerEl.getBoundingClientRect();
        mapTooltipEl.style.left = `${Math.min(rect.width - 285, Math.max(12, event.clientX - rect.left + 14))}px`;
        mapTooltipEl.style.top = `${Math.min(rect.height - 95, Math.max(12, event.clientY - rect.top - 16))}px`;
      }
    })
    .on('mouseleave', hideMapTooltip)
    .on('click', (event, d) => {
      event.stopPropagation();
      hasUserInteracted = true;
      hideMapTooltip();
      eeNodesGroup.selectAll('.ee-node').classed('is-selected', n => n.reg.id === d.reg.id);
      showPanelForRegion(d.reg.country || 'Global', d.reg, true);
    });

  updateCountryStyles();
  updateHeaderHUD();
}

function flyToCoords(lon, lat, scale = 3.2) {
  const pt = eeProjection([lon, lat]);
  if (!pt) return;
  const tx = mapWidth * (selectedRegion ? 0.36 : 0.5) - pt[0] * scale;
  const ty = mapHeight * 0.5 - pt[1] * scale;
  eeSvg.transition().duration(750).call(
    eeZoom.transform,
    zoomIdentity.translate(tx, ty).scale(scale)
  );
}

// Camera Fly-To & Country Centering on Equal Earth
function focusOnRegion(regionName, specificReg = null) {
  if (specificReg && Number.isFinite(Number(specificReg.lat)) && Number.isFinite(Number(specificReg.lon))) {
    flyToCoords(Number(specificReg.lon), Number(specificReg.lat), 4.5);
    return;
  }

  if (MULTILATERAL_HUB_DEFS[regionName]) {
    const def = MULTILATERAL_HUB_DEFS[regionName];
    flyToCoords(def.coords[0], def.coords[1], def.zoom);
    return;
  }

  const canonical = resolveCanonicalCountry(regionName);
  if (MULTILATERAL_HUB_DEFS[canonical]) {
    const def = MULTILATERAL_HUB_DEFS[canonical];
    flyToCoords(def.coords[0], def.coords[1], def.zoom);
    return;
  }
  if (canonical === 'Global') {
    eeSvg.transition().duration(700).call(eeZoom.transform, zoomIdentity);
    return;
  }

  const norm = canonical.toLowerCase();
  const feature = countryFeatureMap[norm] || countryFeatureMap[(regionName || '').toLowerCase()];
  if (feature) {
    try {
      const b = eePathGen.bounds(feature);
      const dx = Math.max(18, b[1][0] - b[0][0]);
      const dy = Math.max(18, b[1][1] - b[0][1]);
      const x = (b[0][0] + b[1][0]) / 2;
      const y = (b[0][1] + b[1][1]) / 2;
      const scale = Math.max(1.2, Math.min(5.5, 0.52 / Math.max(dx / mapWidth, dy / mapHeight)));
      const tx = mapWidth * 0.36 - scale * x;
      const ty = mapHeight * 0.5 - scale * y;
      eeSvg.transition().duration(750).call(
        eeZoom.transform,
        zoomIdentity.translate(tx, ty).scale(scale)
      );
    } catch {
      // ignore bounds error
    }
  }
}

// Show Panel for Jurisdiction, Multilateral Hub, or Specific Regulation
function showPanelForRegion(rawRegionName, specificReg = null, shouldFly = false, presetSubJur = 'all') {
  const hubDef = MULTILATERAL_HUB_DEFS[rawRegionName] || null;
  const canonicalRegion = hubDef ? rawRegionName : resolveCanonicalCountry(rawRegionName);
  selectedRegion = canonicalRegion;
  currentSpecificReg = specificReg;
  currentSubJurisdiction = presetSubJur || 'all';
  currentPanelSearch = '';
  if (panelSearchInputEl) panelSearchInputEl.value = '';

  // Highlight active multilateral dock pill if applicable
  dockPills.forEach(p => p.classList.toggle('active', p.dataset.hub === canonicalRegion || p.dataset.hub === rawRegionName));

  const summary = !hubDef ? countrySummary[canonicalRegion] : countrySummary[canonicalRegion];

  // Populate Header
  panelTitleEl.textContent = specificReg ? specificReg.title : (hubDef ? hubDef.title : canonicalRegion);
  if (panelRegionTagEl) {
    panelRegionTagEl.textContent = hubDef ? hubDef.region : (summary ? summary.region : (specificReg ? specificReg.region : 'International'));
  }
  if (panelMaturityBadgeEl) {
    if (summary && summary.maturityScore && !hubDef) {
      panelMaturityBadgeEl.textContent = `Maturity Index: ${summary.maturityScore}/100`;
      panelMaturityBadgeEl.style.display = 'inline-block';
    } else if (hubDef) {
      panelMaturityBadgeEl.textContent = 'Multilateral / Treaty Hub';
      panelMaturityBadgeEl.style.display = 'inline-block';
    } else {
      panelMaturityBadgeEl.style.display = 'none';
    }
  }

  if (hubDef && !specificReg) {
    overallStatusEl.textContent = 'Multilateral Framework';
    overallStatusEl.style.backgroundColor = '#6366f1';
    overallStatusEl.style.color = '#fff';
    if (panelTopSectorEl) {
      panelTopSectorEl.textContent = 'Treaties, Resolutions & Principles';
      panelTopSectorEl.style.display = 'inline-block';
    }
  } else if (summary && !specificReg) {
    overallStatusEl.textContent = summary.overallStance;
    overallStatusEl.style.backgroundColor = getStatusColor(summary.overallStance);
    overallStatusEl.style.color = '#fff';
    if (panelTopSectorEl) {
      panelTopSectorEl.textContent = `Primary Focus: ${summary.topSector || 'General'}`;
      panelTopSectorEl.style.display = 'inline-block';
    }
  } else if (specificReg) {
    overallStatusEl.textContent = specificReg.status;
    overallStatusEl.style.backgroundColor = getStatusColor(specificReg.status);
    overallStatusEl.style.color = '#fff';
    if (panelTopSectorEl) {
      panelTopSectorEl.textContent = specificReg.legalForce || specificReg.area || 'Policy';
      panelTopSectorEl.style.display = 'inline-block';
    }
  } else {
    overallStatusEl.textContent = 'Unregulated / No Tracked Bills';
    overallStatusEl.style.backgroundColor = colors.Unregulated;
    overallStatusEl.style.color = '#fff';
    if (panelTopSectorEl) panelTopSectorEl.style.display = 'none';
  }

  // Show/Hide EU Member State Supranational Toggle Banner
  if (euMemberBannerEl) {
    if (!hubDef && summary && summary.isEUMember && canonicalRegion !== 'European Union') {
      euMemberBannerEl.classList.remove('hidden');
    } else {
      euMemberBannerEl.classList.add('hidden');
    }
  }

  // Populate Sub-Jurisdiction Dropdown
  if (subjurisdictionWrapEl && subjurisdictionSelectEl) {
    const subJurCounts = summary && summary.subJurisdictions ? summary.subJurisdictions : {};
    const subKeys = Object.keys(subJurCounts).sort((a, b) => subJurCounts[b] - subJurCounts[a]);
    if (!hubDef && subKeys.length > 1 && !specificReg) {
      subjurisdictionWrapEl.classList.remove('hidden');
      subjurisdictionSelectEl.innerHTML = `<option value="all">All ${escapeHtml(canonicalRegion)} Jurisdictions (${summary.count})</option>` +
        subKeys.map(k => `<option value="${escapeHtml(k)}" ${k === currentSubJurisdiction ? 'selected' : ''}>${escapeHtml(k)} (${subJurCounts[k]})</option>`).join('');
    } else {
      subjurisdictionWrapEl.classList.add('hidden');
    }
  }

  infoPanel.classList.remove('hidden');
  renderRegulationsList();

  if (shouldFly) {
    focusOnRegion(canonicalRegion, specificReg);
  }
  updateUrlParams();
}

// Get filtered regulations for current active region or multilateral hub
function getFilteredRegulations() {
  if (!selectedRegion) return [];

  const hubDef = MULTILATERAL_HUB_DEFS[selectedRegion];
  if (hubDef) {
    let baseList = regulationsData.filter(hubDef.match);
    let list = baseList.filter(passesGlobalFilters);
    const totalInScope = list.length;
    const enactedInScope = list.filter(r => {
      const sc = getStatusClass(r.status);
      return sc === 'in-effect' || sc === 'passed';
    }).length;
    const proposedInScope = list.filter(r => getStatusClass(r.status) === 'proposed').length;
    const rateInScope = totalInScope > 0 ? Math.round((enactedInScope / totalInScope) * 100) : 0;
    if (statTotalEl) statTotalEl.textContent = totalInScope;
    if (statEnactedPanelEl) statEnactedPanelEl.textContent = enactedInScope;
    if (statProposedPanelEl) statProposedPanelEl.textContent = proposedInScope;
    if (statRatePanelEl) statRatePanelEl.textContent = `${rateInScope}%`;
    if (currentFilter !== 'all') {
      list = list.filter(r => getStatusClass(r.status) === currentFilter);
    }
    if (currentPanelSearch.trim().length > 0) {
      const q = currentPanelSearch.trim().toLowerCase();
      list = list.filter(r =>
        (r.title || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.subJurisdiction || '').toLowerCase().includes(q)
      );
    }
    return list;
  }

  const canonical = resolveCanonicalCountry(selectedRegion);
  const summary = countrySummary[canonical];

  // Base set of regulations for this jurisdiction
  let baseList = regulationsData.filter(r => r.country === canonical);

  // If EU Member State and includeEuLaws is checked, include European Union supranational laws!
  if (summary && summary.isEUMember && canonical !== 'European Union' && includeEuLaws) {
    const euLaws = regulationsData.filter(r => r.country === 'European Union');
    baseList = [...baseList, ...euLaws];
  }

  // Sub-Jurisdiction filter
  if (currentSubJurisdiction !== 'all') {
    baseList = baseList.filter(r => r.subJurisdiction === currentSubJurisdiction);
  }

  // Apply Global filters (Sector, Year, Global Status, Risk Tag)
  let list = baseList.filter(passesGlobalFilters);

  // Update 4-Box Mini-KPIs in Panel Header based on baseList/list
  const totalInScope = list.length;
  const enactedInScope = list.filter(r => {
    const sc = getStatusClass(r.status);
    return sc === 'in-effect' || sc === 'passed';
  }).length;
  const proposedInScope = list.filter(r => getStatusClass(r.status) === 'proposed').length;
  const rateInScope = totalInScope > 0 ? Math.round((enactedInScope / totalInScope) * 100) : 0;

  if (statTotalEl) statTotalEl.textContent = totalInScope;
  if (statEnactedPanelEl) statEnactedPanelEl.textContent = enactedInScope;
  if (statProposedPanelEl) statProposedPanelEl.textContent = proposedInScope;
  if (statRatePanelEl) statRatePanelEl.textContent = `${rateInScope}%`;

  // Apply Panel Status Tab Filter
  if (currentFilter !== 'all') {
    list = list.filter(r => getStatusClass(r.status) === currentFilter);
  }

  // Apply In-Panel Search Query
  if (currentPanelSearch.trim().length > 0) {
    const q = currentPanelSearch.trim().toLowerCase();
    list = list.filter(r =>
      (r.title || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.subJurisdiction || '').toLowerCase().includes(q) ||
      (r.area || '').toLowerCase().includes(q) ||
      (r.legalForce || '').toLowerCase().includes(q)
    );
  }

  // Sort: highlighted specificReg first, then In Effect -> Passed -> Proposed -> Policy, then newest date
  const statusRank = { 'in-effect': 1, 'passed': 2, 'banned': 3, 'proposed': 4, 'policy': 5 };
  list.sort((a, b) => {
    if (currentSpecificReg) {
      if (a.id === currentSpecificReg.id) return -1;
      if (b.id === currentSpecificReg.id) return 1;
    }
    const rA = statusRank[getStatusClass(a.status)] || 9;
    const rB = statusRank[getStatusClass(b.status)] || 9;
    if (rA !== rB) return rA - rB;
    return String(b.date || '').localeCompare(String(a.date || ''));
  });

  return list;
}

function renderRegulationsList() {
  if (!selectedRegion) return;
  const filtered = getFilteredRegulations();

  if (filtered.length === 0) {
    regulationsListEl.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-file-signature"></i>
        <p>No matching regulations found in ${escapeHtml(selectedRegion)} with the current filters.</p>
      </div>`;
    return;
  }

  regulationsListEl.innerHTML = filtered
    .map(reg => formatRegulationCard(reg, currentSpecificReg && reg.id === currentSpecificReg.id))
    .join('');
}

function generateCitation(reg) {
  const jurisdiction = reg.subJurisdiction && reg.subJurisdiction !== 'Federal / US'
    ? `${reg.subJurisdiction}, ${reg.country}`
    : (reg.country || 'International');
  const year = reg.date && reg.date !== 'Unknown Date' ? new Date(reg.date).getFullYear() : '2026';
  const directUrl = reg.sourceUrl || `https://aviperera.com/ai-policy-tracker/?id=${reg.id}`;
  return `${jurisdiction}. (${year}). ${reg.title} [${reg.legalForce || reg.status}]. In Avi Perera (Ed.), Global AI Policy Tracker. Retrieved from ${directUrl}`;
}

function formatRegulationCard(reg, isHighlighted = false) {
  const statusClass = getStatusClass(reg.status);
  const dateStr = reg.date && reg.date !== 'Unknown Date' ? reg.date : '';
  const cleanDesc = reg.description || '';

  let displaySource = reg.sourceName || 'Official Source';
  if (displaySource.length > 36) displaySource = displaySource.substring(0, 33) + '...';

  const subJurBadge = reg.subJurisdiction
    ? `<span class="reg-subjur-badge"><i class="fas fa-map-pin"></i> ${escapeHtml(reg.subJurisdiction)}</span>`
    : (reg.country === 'European Union' ? `<span class="reg-subjur-badge">🇪🇺 EU Supranational</span>` : '');

  const forceBadge = reg.legalForce
    ? `<span class="reg-force-badge">${escapeHtml(reg.legalForce)}</span>`
    : '';

  const areaBadge = reg.area && reg.area !== 'General'
    ? `<span class="reg-area">${escapeHtml(reg.area)}</span>`
    : '';

  const riskTagsHtml = (reg.riskTags || [])
    .map(t => `<span class="reg-risk-tag">#${escapeHtml(t)}</span>`)
    .join('');

  const isLong = cleanDesc.length > 190;

  return `
    <div class="reg-card" data-reg-id="${escapeHtml(reg.id)}" ${isHighlighted ? 'style="border-color: #38bdf8; box-shadow: 0 0 18px rgba(56,189,248,0.22);"' : ''}>
      <div class="reg-header">
        <div class="reg-badges-wrap">
          <span class="reg-status ${statusClass}">${escapeHtml(reg.status)}</span>
          ${subJurBadge}
          ${forceBadge}
          ${areaBadge}
        </div>
        <span class="reg-date">${escapeHtml(dateStr)}</span>
      </div>
      <h3 class="reg-title">${escapeHtml(reg.title)}</h3>
      <div class="reg-desc">
        <div class="reg-desc-content ${isLong ? 'is-collapsed' : ''}">${escapeHtml(cleanDesc)}</div>
        ${isLong ? `<button class="expand-desc-btn" type="button">Read full summary <i class="fas fa-chevron-down"></i></button>` : ''}
      </div>
      ${riskTagsHtml ? `<div class="reg-risk-tags">${riskTagsHtml}</div>` : ''}
      <div class="reg-source-box">
        <span class="source-label"><i class="fas fa-university"></i> Primary Source:</span>
        <a href="${escapeHtml(reg.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="source-link" title="${escapeHtml(reg.sourceUrl)}">
          <span>${escapeHtml(displaySource)}</span> <i class="fas fa-external-link-alt"></i>
        </a>
      </div>
      <div class="card-actions-bar">
        <button class="card-action-btn copy-citation-btn" data-id="${escapeHtml(reg.id)}" title="Copy academic & legal citation">
          <i class="fas fa-quote-right"></i> Cite (APA/Legal)
        </button>
        <button class="card-action-btn share-card-btn" data-id="${escapeHtml(reg.id)}" title="Share direct link to this instrument">
          <i class="fas fa-share-alt"></i> Share Link
        </button>
      </div>
    </div>
  `;
}

// Delegation for Card Buttons
if (regulationsListEl) {
  regulationsListEl.addEventListener('click', async (e) => {
    const expandBtn = e.target.closest('.expand-desc-btn');
    if (expandBtn) {
      e.stopPropagation();
      const content = expandBtn.previousElementSibling;
      if (content && content.classList.contains('reg-desc-content')) {
        const isCollapsed = content.classList.toggle('is-collapsed');
        expandBtn.innerHTML = isCollapsed
          ? 'Read full summary <i class="fas fa-chevron-down"></i>'
          : 'Show less <i class="fas fa-chevron-up"></i>';
      }
      return;
    }

    const citeBtn = e.target.closest('.copy-citation-btn');
    if (citeBtn) {
      e.stopPropagation();
      const reg = regulationsData.find(r => r.id === citeBtn.dataset.id);
      if (reg) {
        const ok = await copyToClipboard(generateCitation(reg));
        if (ok) {
          citeBtn.classList.add('copied');
          citeBtn.innerHTML = '<i class="fas fa-check"></i> Cited!';
          showToast('Academic citation copied to clipboard!', 'fa-quote-left');
          setTimeout(() => {
            citeBtn.classList.remove('copied');
            citeBtn.innerHTML = '<i class="fas fa-quote-right"></i> Cite (APA/Legal)';
          }, 2000);
        }
      }
      return;
    }

    const shareBtn = e.target.closest('.share-card-btn');
    if (shareBtn) {
      e.stopPropagation();
      const shareUrl = getShareableUrl({ id: shareBtn.dataset.id });
      const ok = await copyToClipboard(shareUrl);
      if (ok) {
        shareBtn.classList.add('copied');
        shareBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
        showToast('Direct legislation link copied!', 'fa-share-alt');
        setTimeout(() => {
          shareBtn.classList.remove('copied');
          shareBtn.innerHTML = '<i class="fas fa-share-alt"></i> Share Link';
        }, 2000);
      }
    }
  });
}

// Deep Search Logic (Countries, US States, & Specific Laws)
let searchDebounceTimeout = null;
function performDeepSearch(query) {
  if (!query || query.trim().length < 2) {
    searchDropdown.classList.add('hidden');
    searchDropdown.innerHTML = '';
    clearSearchBtn.classList.add('hidden');
    return;
  }

  clearSearchBtn.classList.remove('hidden');
  const q = query.trim().toLowerCase();

  // 1. Match Canonical Countries
  const canonicalCountries = Object.values(countrySummary)
    .filter(c => !c.isAlias && c.country.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count);

  // 2. Match US States / Sub-Jurisdictions
  const usSummary = countrySummary['United States'];
  const matchedStates = [];
  if (usSummary && usSummary.subJurisdictions) {
    for (const [st, cnt] of Object.entries(usSummary.subJurisdictions)) {
      if (st.toLowerCase().includes(q)) {
        matchedStates.push({ state: st, count: cnt });
      }
    }
  }

  // 3. Match Specific Regulations
  const matchedRegs = regulationsData.filter(r => {
    return (r.title || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.country || '').toLowerCase().includes(q) ||
      (r.subJurisdiction || '').toLowerCase().includes(q) ||
      (r.area || '').toLowerCase().includes(q);
  }).slice(0, 10);

  if (canonicalCountries.length === 0 && matchedStates.length === 0 && matchedRegs.length === 0) {
    searchDropdown.innerHTML = `<div class="search-empty"><i class="fas fa-search"></i> No matching policies or jurisdictions for "<strong>${escapeHtml(query)}</strong>"</div>`;
    searchDropdown.classList.remove('hidden');
    return;
  }

  let html = '';

  if (canonicalCountries.length > 0) {
    html += `<div class="search-group-title"><i class="fas fa-flag"></i> Sovereign Jurisdictions (${canonicalCountries.length})</div>`;
    canonicalCountries.slice(0, 5).forEach(c => {
      const sClass = getStatusClass(c.overallStance);
      html += `
        <div class="search-item search-country-item" data-country="${escapeHtml(c.country)}">
          <div class="search-item-header">
            <span class="search-item-title">${highlightQuery(c.country, q)}</span>
            <span class="search-badge reg-status ${sClass}">${escapeHtml(c.overallStance)}</span>
          </div>
          <div class="search-item-meta">
            <span><i class="fas fa-landmark"></i> ${c.count} Policies</span>
            <span>&bull; Maturity: ${c.maturityScore}/100</span>
            <span>&bull; ${escapeHtml(c.region)}</span>
          </div>
        </div>`;
    });
  }

  if (matchedStates.length > 0) {
    html += `<div class="search-group-title"><i class="fas fa-map-marker-alt"></i> US States &amp; Sub-Jurisdictions (${matchedStates.length})</div>`;
    matchedStates.slice(0, 4).forEach(st => {
      html += `
        <div class="search-item search-state-item" data-country="United States" data-subjur="${escapeHtml(st.state)}">
          <div class="search-item-header">
            <span class="search-item-title">🇺🇸 ${highlightQuery(st.state, q)} (United States)</span>
            <span class="search-badge reg-subjur-badge">${st.count} Laws/Bills</span>
          </div>
        </div>`;
    });
  }

  if (matchedRegs.length > 0) {
    html += `<div class="search-group-title"><i class="fas fa-gavel"></i> Legislation, Treaties &amp; Policies (${matchedRegs.length})</div>`;
    matchedRegs.forEach(r => {
      const sClass = getStatusClass(r.status);
      const loc = r.subJurisdiction ? `${r.country} (${r.subJurisdiction})` : r.country;
      html += `
        <div class="search-item search-reg-item" data-id="${escapeHtml(r.id)}" data-country="${escapeHtml(r.country || 'Global')}">
          <div class="search-item-header">
            <span class="search-item-title">${highlightQuery(r.title, q)}</span>
            <span class="search-badge reg-status ${sClass}">${escapeHtml(r.status)}</span>
          </div>
          <div class="search-item-meta">
            <span><i class="fas fa-globe"></i> ${escapeHtml(loc)}</span>
            <span>&bull; ${escapeHtml(r.legalForce || r.area)}</span>
          </div>
        </div>`;
    });
  }

  searchDropdown.innerHTML = html;
  searchDropdown.classList.remove('hidden');
}

searchInput.addEventListener('input', (e) => {
  clearTimeout(searchDebounceTimeout);
  searchDebounceTimeout = setTimeout(() => performDeepSearch(e.target.value), 150);
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchDropdown.classList.add('hidden');
  clearSearchBtn.classList.add('hidden');
  searchInput.focus();
});

searchDropdown.addEventListener('click', (e) => {
  const countryItem = e.target.closest('.search-country-item');
  if (countryItem) {
    showPanelForRegion(countryItem.dataset.country, null, true);
    searchDropdown.classList.add('hidden');
    return;
  }
  const stateItem = e.target.closest('.search-state-item');
  if (stateItem) {
    showPanelForRegion('United States', null, true, stateItem.dataset.subjur);
    searchDropdown.classList.add('hidden');
    return;
  }
  const regItem = e.target.closest('.search-reg-item');
  if (regItem) {
    const reg = regulationsData.find(r => r.id === regItem.dataset.id);
    if (reg) showPanelForRegion(reg.country, reg, true);
    searchDropdown.classList.add('hidden');
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-box')) searchDropdown.classList.add('hidden');
});

// Controls Listeners
if (sectorFilterSelect) {
  sectorFilterSelect.addEventListener('change', (e) => {
    currentSectorFilter = e.target.value;
    currentRiskFilter = 'all';
    renderMarkers();
    if (selectedRegion) renderRegulationsList();
    updateUrlParams();
    showToast(currentSectorFilter === 'all' ? 'Showing all sectors' : `Sector: ${currentSectorFilter}`, 'fa-layer-group');
  });
}

legendBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    legendBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentGlobalStatusFilter = btn.dataset.statusFilter;
    renderMarkers();
    if (selectedRegion) renderRegulationsList();
    showToast(
      currentGlobalStatusFilter === 'all'
        ? 'Showing all regulatory statuses'
        : `Filtered map to: ${btn.textContent.trim()}`,
      'fa-filter'
    );
  });
});

mapModeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    mapModeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentMapMode = btn.dataset.mapMode;
    updateCountryStyles();
    const labels = {
      clean: 'Nodes View: Equal Earth globe with interactive policy beacons',
      stance: 'Stance Mode: Countries shaded by highest enacted status',
      density: 'Heatmap Mode: Countries shaded by legislative volume'
    };
    showToast(labels[currentMapMode] || labels.clean, 'fa-map');
  });
});

// Zoom Controls Wiring
const zoomInBtn = document.getElementById('map-zoom-in');
const zoomOutBtn = document.getElementById('map-zoom-out');
const zoomResetBtn = document.getElementById('map-zoom-reset');
if (zoomInBtn) zoomInBtn.addEventListener('click', () => {
  hasUserInteracted = true;
  eeSvg.transition().duration(260).call(eeZoom.scaleBy, 1.55);
});
if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => {
  hasUserInteracted = true;
  eeSvg.transition().duration(260).call(eeZoom.scaleBy, 0.65);
});
if (zoomResetBtn) zoomResetBtn.addEventListener('click', () => {
  hasUserInteracted = true;
  eeSvg.transition().duration(440).call(eeZoom.transform, zoomIdentity);
});

dockPills.forEach(pill => {
  pill.addEventListener('click', () => {
    showPanelForRegion(pill.dataset.hub, null, true);
  });
});

timelineBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    timelineBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentYearFilter = btn.dataset.year;
    if (timelineActiveBadge) timelineActiveBadge.textContent = btn.textContent;
    renderMarkers();
    if (selectedRegion) renderRegulationsList();
    updateUrlParams();
    showToast(`Timeline filter: ${btn.textContent}`, 'fa-calendar-alt');
  });
});

tabBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    tabBtns.forEach(b => b.classList.remove('active'));
    e.currentTarget.classList.add('active');
    currentFilter = e.currentTarget.dataset.filter;
    renderRegulationsList();
    updateUrlParams();
  });
});

if (includeEuCheckbox) {
  includeEuCheckbox.addEventListener('change', (e) => {
    includeEuLaws = e.target.checked;
    renderRegulationsList();
  });
}

if (subjurisdictionSelectEl) {
  subjurisdictionSelectEl.addEventListener('change', (e) => {
    currentSubJurisdiction = e.target.value;
    renderRegulationsList();
  });
}

if (panelSearchInputEl) {
  panelSearchInputEl.addEventListener('input', (e) => {
    currentPanelSearch = e.target.value;
    renderRegulationsList();
  });
}

closePanelBtn.addEventListener('click', () => {
  infoPanel.classList.add('hidden');
  selectedRegion = null;
  currentSpecificReg = null;
  eeNodesGroup.selectAll('.ee-node').classed('is-selected', false);
  dockPills.forEach(p => p.classList.remove('active'));
  updateUrlParams();
});

// Mobile Bottom Sheet Drag
if (panelDragHandle) {
  let startY = 0;
  panelDragHandle.addEventListener('click', () => {
    infoPanel.style.height = infoPanel.style.height === '90vh' ? '45vh' : '90vh';
  });
  panelDragHandle.addEventListener('touchstart', (e) => { startY = e.touches[0].clientY; }, { passive: true });
  panelDragHandle.addEventListener('touchmove', (e) => {
    const deltaY = startY - e.touches[0].clientY;
    if (deltaY > 50) infoPanel.style.height = '90vh';
    else if (deltaY < -50) infoPanel.style.height = '45vh';
  }, { passive: true });
}

// ── Multi-Format Exporters (Excel .XLS, .CSV, .JSON) ──
function exportToXLS(data, filename = 'ai-regulations-export.xls') {
  if (!data || !data.length) {
    showToast('No data available to export.', 'fa-exclamation-circle');
    return;
  }
  const rowsHtml = data.map(r => `
    <tr>
      <td>${escapeHtml(r.country || '')}</td>
      <td>${escapeHtml(r.subJurisdiction || '')}</td>
      <td>${escapeHtml(r.region || '')}</td>
      <td style="font-weight:bold;">${escapeHtml(r.title || '')}</td>
      <td>${escapeHtml(r.status || '')}</td>
      <td>${escapeHtml(r.legalForce || '')}</td>
      <td>${escapeHtml(r.area || '')}</td>
      <td>${escapeHtml((r.riskTags || []).join(', '))}</td>
      <td>${escapeHtml(r.date || '')}</td>
      <td>${escapeHtml(r.description || '')}</td>
      <td><a href="${escapeHtml(r.sourceUrl || '')}">${escapeHtml(r.sourceName || 'Official Source')}</a></td>
    </tr>`).join('');

  const workbook = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8">
      <style>
        table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 10pt; }
        th { background-color: #0f172a; color: #38bdf8; font-weight: bold; border: 1px solid #334155; padding: 8px; }
        td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; }
      </style>
    </head>
    <body>
      <table>
        <thead>
          <tr>
            <th>Country / Sovereign</th>
            <th>State / Sub-Jurisdiction</th>
            <th>Macro-Region</th>
            <th>Legislation / Policy Title</th>
            <th>Status</th>
            <th>Legal Force</th>
            <th>Sector</th>
            <th>Risk Domains</th>
            <th>Date</th>
            <th>Summary</th>
            <th>Official Primary Source</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body></html>`;

  downloadBlob('\uFEFF' + workbook, filename, 'application/vnd.ms-excel;charset=utf-8;');
  showToast(`Exported ${data.length} records to Excel (.XLS)!`, 'fa-file-excel');
}

function exportToCSV(data, filename = 'ai-regulations-export.csv') {
  if (!data || !data.length) {
    showToast('No data available to export.', 'fa-exclamation-circle');
    return;
  }
  const headers = [
    'ID', 'Country', 'Sub-Jurisdiction', 'Macro-Region', 'Title', 'Status',
    'Legal Force', 'Sector', 'Risk Domains', 'Date', 'Source Name', 'Source URL', 'Summary'
  ];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = data.map(r => [
    r.id, r.country, r.subJurisdiction, r.region, r.title, r.status,
    r.legalForce, r.area, (r.riskTags || []).join(' | '), r.date, r.sourceName, r.sourceUrl, r.description
  ].map(esc).join(','));

  downloadBlob('\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n'), filename, 'text/csv;charset=utf-8;');
  showToast(`Exported ${data.length} records to CSV!`, 'fa-file-csv');
}

function exportToJSON(data, filename = 'ai-regulations-export.json') {
  if (!data || !data.length) return;
  downloadBlob(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8;');
  showToast(`Exported ${data.length} records to JSON!`, 'fa-file-code');
}

function downloadBlob(content, filename, contentType) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Region Export & Share Handlers
if (shareRegionBtn) {
  shareRegionBtn.addEventListener('click', async () => {
    const shareUrl = getShareableUrl({
      country: selectedRegion,
      sector: currentSectorFilter,
      status: currentFilter,
      year: currentYearFilter
    });
    const ok = await copyToClipboard(shareUrl);
    if (ok) showToast('Shareable jurisdiction link copied!', 'fa-share-alt');
  });
}
if (exportRegionXlsBtn) {
  exportRegionXlsBtn.addEventListener('click', () => {
    const slug = (selectedRegion || 'region').toLowerCase().replace(/[^a-z0-9]/g, '-');
    exportToXLS(getFilteredRegulations(), `ai-policies-${slug}.xls`);
  });
}
if (exportRegionCsvBtn) {
  exportRegionCsvBtn.addEventListener('click', () => {
    const slug = (selectedRegion || 'region').toLowerCase().replace(/[^a-z0-9]/g, '-');
    exportToCSV(getFilteredRegulations(), `ai-policies-${slug}.csv`);
  });
}
if (exportRegionJsonBtn) {
  exportRegionJsonBtn.addEventListener('click', () => {
    const slug = (selectedRegion || 'region').toLowerCase().replace(/[^a-z0-9]/g, '-');
    exportToJSON(getFilteredRegulations(), `ai-policies-${slug}.json`);
  });
}
if (exportAllXlsBtn) {
  exportAllXlsBtn.addEventListener('click', () => exportToXLS(regulationsData, 'avi-perera-global-ai-policy-database.xls'));
}
if (exportAllCsvBtn) {
  exportAllCsvBtn.addEventListener('click', () => exportToCSV(regulationsData, 'avi-perera-global-ai-policy-database.csv'));
}
if (exportAllJsonBtn) {
  exportAllJsonBtn.addEventListener('click', () => exportToJSON(regulationsData, 'avi-perera-global-ai-policy-database.json'));
}

// URL Parameter Sync
function updateUrlParams() {
  const params = new URLSearchParams();
  if (selectedRegion && !currentSpecificReg) params.set('country', selectedRegion);
  if (currentSpecificReg) params.set('id', currentSpecificReg.id);
  if (currentSectorFilter !== 'all') params.set('sector', currentSectorFilter);
  if (currentFilter !== 'all') params.set('status', currentFilter);
  if (currentYearFilter !== 'all') params.set('year', currentYearFilter);
  const newUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
  window.history.replaceState({}, '', newUrl);
}

function parseUrlParamsOnLoad() {
  const params = new URLSearchParams(window.location.search);
  const countryParam = params.get('country');
  const idParam = params.get('id');
  const sectorParam = params.get('sector');
  const statusParam = params.get('status');
  const yearParam = params.get('year');

  if (sectorParam) {
    currentSectorFilter = sectorParam;
    if (sectorFilterSelect) sectorFilterSelect.value = sectorParam;
  }
  if (statusParam) {
    currentFilter = statusParam;
    tabBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.filter === statusParam));
  }
  if (yearParam) {
    currentYearFilter = yearParam;
    timelineBtns.forEach(btn => {
      if (btn.dataset.year === yearParam) {
        timelineBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (timelineActiveBadge) timelineActiveBadge.textContent = btn.textContent;
      }
    });
  }
  if (idParam) {
    const foundReg = regulationsData.find(r => r.id === idParam);
    if (foundReg) {
      hasUserInteracted = true;
      showPanelForRegion(foundReg.country || 'Global', foundReg, true);
    }
  } else if (countryParam) {
    hasUserInteracted = true;
    showPanelForRegion(countryParam, null, true);
  }
}

// ============================================================================
// EXECUTIVE 5-TAB ANALYTICS, LEADERBOARD, COMPARISON & DATABASE SUITE
// ============================================================================

function computeAreaStats() {
  areaStats = {};
  regulationsData.forEach(reg => {
    const a = reg.area || 'General';
    if (!areaStats[a]) {
      areaStats[a] = { area: a, inEffect: 0, passed: 0, proposed: 0, policy: 0, banned: 0, total: 0 };
    }
    const s = getStatusClass(reg.status);
    if (s === 'in-effect') areaStats[a].inEffect++;
    else if (s === 'passed') areaStats[a].passed++;
    else if (s === 'proposed') areaStats[a].proposed++;
    else if (s === 'banned') areaStats[a].banned++;
    else areaStats[a].policy++;
    areaStats[a].total++;
  });
}

// Global bridges for modal interactive actions
window.__showPolicy = (country, regId) => {
  document.getElementById('stats-modal').classList.remove('active');
  const reg = regulationsData.find(r => r.id === regId);
  showPanelForRegion(country, reg, true);
};

window.__flyToCountry = (country, subJur = 'all') => {
  document.getElementById('stats-modal').classList.remove('active');
  showPanelForRegion(country, null, true, subJur);
};

window.__filterBySector = (sector) => {
  document.getElementById('stats-modal').classList.remove('active');
  currentSectorFilter = sector;
  currentRiskFilter = 'all';
  if (sectorFilterSelect) sectorFilterSelect.value = sector;
  renderMarkers();
  if (selectedRegion) renderRegulationsList();
  showToast(`Filtered map to Sector: ${sector}`, 'fa-layer-group');
};

window.__filterByRiskDomain = (riskTag) => {
  document.getElementById('stats-modal').classList.remove('active');
  currentRiskFilter = riskTag;
  currentSectorFilter = 'all';
  if (sectorFilterSelect) sectorFilterSelect.value = 'all';
  renderMarkers();
  if (selectedRegion) renderRegulationsList();
  showToast(`Filtered map to Risk Domain: ${riskTag}`, 'fa-bullseye');
};

function renderStatsModal(renderCharts = true) {
  const statsArray = Object.values(areaStats);
  const canonicalSummaries = Object.values(countrySummary).filter(c => !c.isAlias && c.country !== 'Global');

  // 1. Update 8 Executive KPIs
  const totalRegulations = regulationsData.length;
  let totalEnacted = 0;
  let totalProposed = 0;
  let genAiCount = 0;
  let militaryCount = 0;
  let globalTreaties = 0;
  const internationalPolicies = [];
  const sectorSpotlights = [];

  regulationsData.forEach(r => {
    const s = getStatusClass(r.status);
    if (s === 'in-effect' || s === 'passed') totalEnacted++;
    if (s === 'proposed') totalProposed++;
    if (r.area === 'Generative AI' || (r.riskTags || []).includes('Generative AI & Foundation Models')) genAiCount++;
    if (r.area === 'Government and Military' || (r.riskTags || []).includes('Military AI & Autonomous Weapons')) militaryCount++;

    if (r.country === 'Global' || r.country === 'European Union' || r.country === 'African Union' || r.legalForce === 'International Treaty / Accord') {
      globalTreaties++;
      internationalPolicies.push(r);
    }
    if (r.area === 'Government and Military' || r.area === 'Generative AI') {
      sectorSpotlights.push(r);
    }
  });

  const setElText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setElText('global-total-stat', totalRegulations);
  setElText('global-coverage-stat', canonicalSummaries.length);
  setElText('global-enacted-count', totalEnacted);
  setElText('global-enactment-rate', `${Math.round((totalEnacted / (totalRegulations || 1)) * 100)}%`);
  setElText('global-proposed-count', totalProposed);
  setElText('global-genai-count', genAiCount);
  setElText('global-military-count', militaryCount);
  setElText('global-treaties-stat', globalTreaties);
  setElText('global-active-sectors', `${statsArray.length} Active Policy Sectors`);

  const usSubCount = countrySummary['United States'] && countrySummary['United States'].subJurisdictions
    ? Object.keys(countrySummary['United States'].subJurisdictions).length
    : 45;
  setElText('global-subjurisdictions-sub', `+ ${usSubCount} US States & Sub-Jurisdictions`);

  let topSector = 'Data & Privacy';
  let topSectorCount = 0;
  statsArray.forEach(s => {
    if (s.total > topSectorCount && s.area !== 'General') {
      topSectorCount = s.total;
      topSector = s.area === 'Data, Internet, Privacy, and Advertising' ? 'Data, Privacy & Cyber' : s.area;
    }
  });
  setElText('global-top-sector', `${topSector} (${topSectorCount})`);

  // Spotlights Helper
  const renderMiniCard = (policy) => {
    const sClass = getStatusClass(policy.status);
    const loc = policy.subJurisdiction ? `${policy.country} (${policy.subJurisdiction})` : policy.country;
    return `
      <div class="search-item" style="padding: 10px 12px; border-radius: 10px; background: rgba(2,6,23,0.5); border: 1px solid rgba(255,255,255,0.07); cursor: pointer;" onclick="window.__showPolicy('${escapeHtml(policy.country || 'Global')}', '${escapeHtml(policy.id)}');">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 4px;">
          <strong style="color: #fff; font-size: 0.83rem; line-height: 1.35;">${escapeHtml(policy.title)}</strong>
          <span class="reg-status ${sClass}" style="flex-shrink: 0;">${escapeHtml(policy.status)}</span>
        </div>
        <div style="color: #94a3b8; font-size: 0.74rem; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span><i class="fas fa-globe"></i> ${escapeHtml(loc)}</span>
          <span>&bull; ${escapeHtml(policy.legalForce || policy.area)}</span>
          <span>&bull; ${escapeHtml(policy.date || '')}</span>
        </div>
      </div>`;
  };

  const intlEl = document.getElementById('international-frameworks-list');
  if (intlEl) {
    internationalPolicies.sort((a, b) => (getStatusClass(a.status) === 'in-effect' ? -1 : 1));
    intlEl.innerHTML = internationalPolicies.slice(0, 12).map(renderMiniCard).join('');
  }

  const spotEl = document.getElementById('sector-spotlights-list');
  if (spotEl) {
    sectorSpotlights.sort((a, b) => (getStatusClass(a.status) === 'in-effect' ? -1 : 1));
    spotEl.innerHTML = sectorSpotlights.slice(0, 12).map(renderMiniCard).join('');
  }

  // Render Tab 2: Country Leaderboard & US States Grid
  renderCountryLeaderboard();
  renderUSStatesLeaderboard();

  // Render Tab 3: Risk Domains & Sector Breakdown Table
  renderRiskDomainsGrid();
  renderSectorTable(statsArray);

  // Render Tab 4: Jurisdiction Comparator
  initComparatorSelectors();
  renderComparisonView();

  // Render Tab 5: Master Database Explorer
  renderMasterDatabaseTable();

  if (renderCharts) {
    renderOverviewCharts();
    renderStatsChart(statsArray);
  }
}

// Render 3 Executive Charts in Tab 1
async function renderOverviewCharts() {
  const Chart = await getChartJS();

  // 1. Velocity by Year Chart
  const velCtx = document.getElementById('timeline-velocity-chart');
  if (velCtx) {
    if (velocityChartInstance) velocityChartInstance.destroy();
    const yearBuckets = { '≤2021': { enacted: 0, proposed: 0, policy: 0 }, '2022': { enacted: 0, proposed: 0, policy: 0 }, '2023': { enacted: 0, proposed: 0, policy: 0 }, '2024': { enacted: 0, proposed: 0, policy: 0 }, '2025': { enacted: 0, proposed: 0, policy: 0 }, '2026': { enacted: 0, proposed: 0, policy: 0 } };
    regulationsData.forEach(r => {
      const y = r.date ? new Date(r.date).getFullYear() : 2025;
      const key = y <= 2021 ? '≤2021' : (yearBuckets[String(y)] ? String(y) : '2026');
      const sc = getStatusClass(r.status);
      if (sc === 'in-effect' || sc === 'passed' || sc === 'banned') yearBuckets[key].enacted++;
      else if (sc === 'proposed') yearBuckets[key].proposed++;
      else yearBuckets[key].policy++;
    });
    const labels = Object.keys(yearBuckets);
    velocityChartInstance = new Chart(velCtx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Enacted / Passed', data: labels.map(l => yearBuckets[l].enacted), backgroundColor: '#10b981', borderRadius: 4 },
          { label: 'Proposed Bills', data: labels.map(l => yearBuckets[l].proposed), backgroundColor: '#eab308', borderRadius: 4 },
          { label: 'Strategies & Policies', data: labels.map(l => yearBuckets[l].policy), backgroundColor: '#a855f7', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8' } },
          y: { stacked: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8' } }
        },
        plugins: { legend: { labels: { color: '#e2e8f0', boxWidth: 12, font: { size: 11 } } } }
      }
    });
  }

  // 2. Legal Status Doughnut Chart
  const statusCtx = document.getElementById('status-doughnut-chart');
  if (statusCtx) {
    if (statusDoughnutInstance) statusDoughnutInstance.destroy();
    let inEff = 0, pass = 0, prop = 0, pol = 0, ban = 0;
    regulationsData.forEach(r => {
      const sc = getStatusClass(r.status);
      if (sc === 'in-effect') inEff++;
      else if (sc === 'passed') pass++;
      else if (sc === 'proposed') prop++;
      else if (sc === 'banned') ban++;
      else pol++;
    });
    statusDoughnutInstance = new Chart(statusCtx, {
      type: 'doughnut',
      data: {
        labels: ['In Effect', 'Passed', 'Proposed Bills', 'Strategy / Policy', 'Banned'],
        datasets: [{
          data: [inEff, pass, prop, pol, ban],
          backgroundColor: ['#10b981', '#3b82f6', '#eab308', '#a855f7', '#ef4444'],
          borderColor: '#070d19',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { color: '#e2e8f0', boxWidth: 11, font: { size: 11 } } }
        }
      }
    });
  }

  // 3. Regional Distribution Bar Chart
  const regCtx = document.getElementById('regional-bar-chart');
  if (regCtx) {
    if (regionalBarInstance) regionalBarInstance.destroy();
    const regCounts = {};
    regulationsData.forEach(r => {
      const reg = r.region || 'International & Multilateral';
      if (!regCounts[reg]) regCounts[reg] = { enacted: 0, other: 0 };
      const sc = getStatusClass(r.status);
      if (sc === 'in-effect' || sc === 'passed') regCounts[reg].enacted++;
      else regCounts[reg].other++;
    });
    const rLabels = Object.keys(regCounts).sort((a, b) => (regCounts[b].enacted + regCounts[b].other) - (regCounts[a].enacted + regCounts[a].other));
    const shortLabels = rLabels.map(l => l.replace(' & Caribbean', '').replace(' & North Africa', '').replace(' & Multilateral', ''));
    regionalBarInstance = new Chart(regCtx, {
      type: 'bar',
      data: {
        labels: shortLabels,
        datasets: [
          { label: 'Enacted / Passed', data: rLabels.map(l => regCounts[l].enacted), backgroundColor: '#38bdf8', borderRadius: 4 },
          { label: 'Proposed & Policy', data: rLabels.map(l => regCounts[l].other), backgroundColor: 'rgba(148, 163, 184, 0.35)', borderRadius: 4 }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8' } },
          y: { stacked: true, grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 11 } } }
        },
        plugins: { legend: { labels: { color: '#e2e8f0', boxWidth: 11, font: { size: 11 } } } }
      }
    });
  }
}

// Tab 2: Country Leaderboard Table
function renderCountryLeaderboard() {
  const tbody = document.getElementById('country-leaderboard-tbody');
  if (!tbody) return;

  const searchQ = (document.getElementById('leaderboard-search')?.value || '').trim().toLowerCase();
  const regionFilter = document.getElementById('leaderboard-region-filter')?.value || 'all';

  let list = Object.values(countrySummary).filter(c => !c.isAlias);
  if (regionFilter !== 'all') {
    list = list.filter(c => c.region === regionFilter);
  }
  if (searchQ) {
    list = list.filter(c => c.country.toLowerCase().includes(searchQ) || (c.region || '').toLowerCase().includes(searchQ));
  }

  list.sort((a, b) => {
    const vA = a[lbSortColumn];
    const vB = b[lbSortColumn];
    if (typeof vA === 'string') return vA.localeCompare(vB) * lbSortOrder;
    return ((vA || 0) - (vB || 0)) * lbSortOrder;
  });

  tbody.innerHTML = list.map((c, idx) => {
    const euBadge = c.isEUMember ? `<span style="font-size:0.65rem; color:#60a5fa; margin-left:5px;" title="EU AI Act & Supranational Laws Apply">🇪🇺 EU</span>` : '';
    return `
      <tr>
        <td style="font-family:'JetBrains Mono',monospace; color:#64748b; font-weight:700;">#${idx + 1}</td>
        <td style="font-weight:700; color:#fff;">${escapeHtml(c.country)}${euBadge}</td>
        <td style="color:#94a3b8; font-size:0.76rem;">${escapeHtml(c.region)}</td>
        <td>
          <div class="maturity-bar-wrap">
            <div class="maturity-bar-bg"><div class="maturity-bar-fill" style="width:${c.maturityScore}%;"></div></div>
            <span class="maturity-score-num">${c.maturityScore}</span>
          </div>
        </td>
        <td style="color:#34d399; font-weight:600;">${c.inEffect}</td>
        <td style="color:#60a5fa; font-weight:600;">${c.passed}</td>
        <td style="color:#fde047;">${c.proposed}</td>
        <td style="color:#d8b4fe;">${c.policy}</td>
        <td style="font-weight:800; color:#fff;">${c.count}</td>
        <td style="font-family:'JetBrains Mono',monospace; color:#38bdf8;">${c.enactmentRate}%</td>
        <td>
          <button class="table-action-btn" onclick="window.__flyToCountry('${escapeHtml(c.country)}')">
            Explore Map &rarr;
          </button>
        </td>
      </tr>`;
  }).join('');
}

function renderUSStatesLeaderboard() {
  const grid = document.getElementById('us-states-grid');
  if (!grid) return;
  const usSummary = countrySummary['United States'];
  if (!usSummary || !usSummary.subJurisdictions) return;

  const entries = Object.entries(usSummary.subJurisdictions)
    .sort((a, b) => b[1] - a[1]);

  grid.innerHTML = entries.map(([st, cnt]) => `
    <div class="us-state-card" onclick="window.__flyToCountry('United States', '${escapeHtml(st)}')">
      <div>
        <div style="font-weight:700; color:#fff; font-size:0.86rem;">${escapeHtml(st)}</div>
        <div style="font-size:0.7rem; color:#94a3b8;">Click to inspect bills &amp; laws</div>
      </div>
      <span class="risk-domain-count">${cnt}</span>
    </div>
  `).join('');
}

// Tab 3: Risk Domains & Sector Table
function renderRiskDomainsGrid() {
  const grid = document.getElementById('risk-domains-grid');
  if (!grid) return;

  const domainMap = {};
  regulationsData.forEach(r => {
    const sc = getStatusClass(r.status);
    const isEnacted = sc === 'in-effect' || sc === 'passed';
    (r.riskTags || []).forEach(tag => {
      if (!domainMap[tag]) domainMap[tag] = { tag, count: 0, enacted: 0 };
      domainMap[tag].count++;
      if (isEnacted) domainMap[tag].enacted++;
    });
  });

  const sorted = Object.values(domainMap).sort((a, b) => b.count - a.count);
  grid.innerHTML = sorted.map(d => {
    const rate = Math.round((d.enacted / (d.count || 1)) * 100);
    return `
      <div class="risk-domain-card" onclick="window.__filterByRiskDomain('${escapeHtml(d.tag)}')">
        <div class="risk-domain-top">
          <span class="risk-domain-title">${escapeHtml(d.tag)}</span>
          <span class="risk-domain-count">${d.count}</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:0.74rem; color:#94a3b8;">
          <span>Enacted/Passed: <strong style="color:#10b981;">${d.enacted}</strong> (${rate}%)</span>
          <span style="color:#38bdf8; font-weight:600;">Filter Map &rarr;</span>
        </div>
      </div>`;
  }).join('');
}

function renderSectorTable(statsArray) {
  statsArray.sort((a, b) => {
    const valA = a[currentSortColumn];
    const valB = b[currentSortColumn];
    if (typeof valA === 'string') return valA.localeCompare(valB) * currentSortOrder;
    return (valA - valB) * currentSortOrder;
  });

  const tbody = document.querySelector('#dynamic-stats-table tbody');
  if (!tbody) return;

  let html = '';
  let totals = { inEffect: 0, passed: 0, proposed: 0, policy: 0, banned: 0, total: 0 };

  statsArray.forEach(row => {
    totals.inEffect += row.inEffect;
    totals.passed += row.passed;
    totals.proposed += row.proposed;
    totals.policy += row.policy;
    totals.banned += row.banned;
    totals.total += row.total;
    const rate = row.total > 0 ? Math.round(((row.inEffect + row.passed) / row.total) * 100) : 0;

    html += `
      <tr>
        <td style="font-weight:700; color:#fff;">${escapeHtml(row.area)}</td>
        <td>${row.inEffect}</td>
        <td>${row.passed}</td>
        <td>${row.proposed}</td>
        <td>${row.policy}</td>
        <td>${row.banned}</td>
        <td style="font-weight:700; color:#fff;">${row.total}</td>
        <td style="font-family:'JetBrains Mono',monospace; color:#38bdf8;">${rate}%</td>
        <td><button class="table-action-btn" onclick="window.__filterBySector('${escapeHtml(row.area)}')">Filter Map</button></td>
      </tr>`;
  });

  const totalRate = totals.total > 0 ? Math.round(((totals.inEffect + totals.passed) / totals.total) * 100) : 0;
  html += `
    <tr style="background: rgba(255,255,255,0.06); font-weight: 800; color: #fff;">
      <td>Global Total</td>
      <td>${totals.inEffect}</td>
      <td>${totals.passed}</td>
      <td>${totals.proposed}</td>
      <td>${totals.policy}</td>
      <td>${totals.banned}</td>
      <td>${totals.total}</td>
      <td style="color:#10b981;">${totalRate}%</td>
      <td><button class="table-action-btn" onclick="window.__filterBySector('all')">Reset All</button></td>
    </tr>`;
  tbody.innerHTML = html;
}

async function renderStatsChart(statsArray) {
  const ctx = document.getElementById('stats-chart');
  if (!ctx) return;
  const Chart = await getChartJS();
  if (statsChartInstance) statsChartInstance.destroy();

  const labels = statsArray.map(s => s.area === 'Data, Internet, Privacy, and Advertising' ? 'Data, Privacy & Cyber' : s.area);
  statsChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'In Effect', data: statsArray.map(s => s.inEffect), backgroundColor: colors.InEffect, borderRadius: 3 },
        { label: 'Passed', data: statsArray.map(s => s.passed), backgroundColor: colors.Passed, borderRadius: 3 },
        { label: 'Proposed', data: statsArray.map(s => s.proposed), backgroundColor: colors.Proposed, borderRadius: 3 },
        { label: 'Policy', data: statsArray.map(s => s.policy), backgroundColor: colors.Policy, borderRadius: 3 },
        { label: 'Banned', data: statsArray.map(s => s.banned), backgroundColor: colors.Banned, borderRadius: 3 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#cbd5e1' } },
        y: { stacked: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }
      },
      plugins: { legend: { labels: { color: '#fff' } } }
    }
  });
}

// Tab 4: 3-Way Jurisdiction Comparator
const GOVERNANCE_MODELS = {
  'United States': 'Federal Executive Orders + Sectoral Agency Rules (NIST, FTC, DoD) + High-Velocity 50-State Statutory Patchwork (CA, CO, NY, UT, TX).',
  'European Union': 'Comprehensive Horizontal Risk-Based Hard Law (EU AI Act, GDPR, Revised Product Liability Directive) with extraterritorial reach and tiered fines.',
  'China': 'Vertical Iterative Administrative Regulations (CAC Algorithmic Recommendation, Deep Synthesis & GenAI Measures + Mandatory GB 45438-2025 Content Labelling).',
  'United Kingdom': 'Pro-Innovation Context-Specific Sectoral Regulator Model + Frontier AI Safety Institute (AISI) testing & Bletchley Summit leadership.',
  'South Korea': 'Binding Omnibus Statutory Model (AI Basic Act passed Dec 2024, effective Jan 2026) combining high-impact AI safety rules with industrial promotion.',
  'Singapore': 'Agile Technical Governance & Testing Standards (Model AI Governance Framework, Agentic AI Guidelines, AI Verify Foundation testing toolkit).',
  'Canada': 'Twin-Track Federal Public Sector Algorithmic Impact Assessments (AIA) + Proposed AIDA & Provincial Workplace/Privacy Statutes (Ontario, Quebec).',
  'Japan': 'Agile Co-Regulation & AI Promotion Act (2025) paired with G7 Hiroshima International Code of Conduct for Foundation Models.',
  'Brazil': 'Rights-Based & Risk-Tiered Statutory Model (Bill 2338/2023 Senate-approved framework) modeled on EU risk tiers plus copyright remuneration.',
  'India': 'Digital Public Infrastructure (DPI) & DPDP Act 2023 statutory data governance combined with IndiaAI Mission sovereign compute investments.'
};

let comparatorInitialized = false;
function initComparatorSelectors() {
  if (comparatorInitialized) return;
  const selA = document.getElementById('compare-select-a');
  const selB = document.getElementById('compare-select-b');
  const selC = document.getElementById('compare-select-c');
  if (!selA || !selB || !selC) return;

  const countries = Object.values(countrySummary)
    .filter(c => !c.isAlias)
    .sort((a, b) => b.count - a.count)
    .map(c => c.country);

  const buildOpts = (defaultVal) =>
    countries.map(c => `<option value="${escapeHtml(c)}" ${c === defaultVal ? 'selected' : ''}>${escapeHtml(c)} (${countrySummary[c].count})</option>`).join('');

  selA.innerHTML = buildOpts('United States');
  selB.innerHTML = buildOpts('European Union');
  selC.innerHTML = buildOpts('China');

  [selA, selB, selC].forEach(s => s.addEventListener('change', () => renderComparisonView()));

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const parts = btn.dataset.preset.split(',');
      if (parts.length === 3) {
        selA.value = parts[0];
        selB.value = parts[1];
        selC.value = parts[2];
        renderComparisonView();
      }
    });
  });

  comparatorInitialized = true;
}

async function renderComparisonView() {
  const selA = document.getElementById('compare-select-a')?.value || 'United States';
  const selB = document.getElementById('compare-select-b')?.value || 'European Union';
  const selC = document.getElementById('compare-select-c')?.value || 'China';
  const container = document.getElementById('compare-cards-container');
  if (!container) return;

  const chosen = [selA, selB, selC];
  container.innerHTML = chosen.map(cName => {
    const sum = countrySummary[cName] || { count: 0, inEffect: 0, passed: 0, proposed: 0, policy: 0, maturityScore: 20, enactmentRate: 0, topSector: 'General', region: 'Global' };
    const topLaws = regulationsData
      .filter(r => r.country === cName)
      .sort((a, b) => (getStatusClass(a.status) === 'in-effect' ? -1 : 1))
      .slice(0, 4);

    const modelDesc = GOVERNANCE_MODELS[cName] || `Sovereign regulatory and policy governance framework across ${sum.region}, with primary emphasis on ${sum.topSector}.`;

    return `
      <div class="compare-col-card">
        <div class="compare-col-header">
          <div class="compare-col-title">
            <span>${escapeHtml(cName)}</span>
            <span class="panel-maturity-badge">${sum.maturityScore}/100</span>
          </div>
          <div style="font-size:0.74rem; color:#38bdf8; margin-top:3px;">${escapeHtml(sum.region)} &bull; ${escapeHtml(sum.overallStance || 'Policy')}</div>
        </div>
        <p style="font-size:0.78rem; color:#cbd5e1; line-height:1.45;">${escapeHtml(modelDesc)}</p>
        <div class="compare-metrics-list">
          <div class="compare-metric-box">
            <div class="compare-metric-val">${sum.count}</div>
            <div class="compare-metric-lbl">Total Tracked</div>
          </div>
          <div class="compare-metric-box">
            <div class="compare-metric-val" style="color:#10b981;">${sum.inEffect + sum.passed}</div>
            <div class="compare-metric-lbl">Enacted / Passed</div>
          </div>
          <div class="compare-metric-box">
            <div class="compare-metric-val" style="color:#eab308;">${sum.proposed}</div>
            <div class="compare-metric-lbl">Proposed Bills</div>
          </div>
          <div class="compare-metric-box">
            <div class="compare-metric-val" style="color:#38bdf8;">${sum.enactmentRate}%</div>
            <div class="compare-metric-lbl">Enactment Rate</div>
          </div>
        </div>
        <div style="margin-top:4px;">
          <div style="font-size:0.7rem; font-weight:700; text-transform:uppercase; color:#94a3b8; margin-bottom:6px;">Flagship Instruments:</div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${topLaws.map(l => `
              <div style="font-size:0.76rem; background:rgba(2,6,23,0.45); padding:6px 8px; border-radius:6px; border:1px solid rgba(255,255,255,0.05); cursor:pointer;" onclick="window.__showPolicy('${escapeHtml(cName)}', '${escapeHtml(l.id)}')">
                <div style="color:#f8fafc; font-weight:600; line-height:1.3;">${escapeHtml(l.title)}</div>
                <div style="color:#38bdf8; font-size:0.68rem;">${escapeHtml(l.status)} &bull; ${escapeHtml(l.date || '')}</div>
              </div>
            `).join('')}
          </div>
        </div>
        <button class="table-action-btn" style="margin-top:auto; width:100%; padding:7px;" onclick="window.__flyToCountry('${escapeHtml(cName)}')">
          Open ${escapeHtml(cName)} Dossier on Map &rarr;
        </button>
      </div>`;
  }).join('');

  // Render Grouped Sector Comparison Chart
  const cmpCtx = document.getElementById('compare-sector-chart');
  if (cmpCtx) {
    const Chart = await getChartJS();
    if (compareChartInstance) compareChartInstance.destroy();
    const sectors = ['General', 'Data, Internet, Privacy, and Advertising', 'Generative AI', 'Government and Military', 'Employment', 'Health', 'Financial and Insurance'];
    const shortSectors = ['Omnibus/General', 'Data & Privacy', 'Generative AI', 'Defense & Gov', 'Employment', 'Health', 'Finance'];
    const palette = ['#38bdf8', '#10b981', '#c084fc'];

    compareChartInstance = new Chart(cmpCtx, {
      type: 'bar',
      data: {
        labels: shortSectors,
        datasets: chosen.map((cName, idx) => {
          const sCounts = countrySummary[cName]?.sectorCounts || {};
          return {
            label: cName,
            data: sectors.map(sec => sCounts[sec] || 0),
            backgroundColor: palette[idx],
            borderRadius: 4
          };
        })
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#e2e8f0' } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8' } }
        },
        plugins: { legend: { labels: { color: '#fff' } } }
      }
    });
  }
}

// Tab 5: Master Database Explorer
function renderMasterDatabaseTable() {
  const tbody = document.getElementById('db-master-tbody');
  const countEl = document.getElementById('db-results-count');
  if (!tbody) return;

  const q = (document.getElementById('db-search-input')?.value || '').trim().toLowerCase();
  const statusF = document.getElementById('db-status-filter')?.value || 'all';
  const forceF = document.getElementById('db-force-filter')?.value || 'all';

  let filtered = regulationsData.filter(r => {
    if (statusF !== 'all' && getStatusClass(r.status) !== statusF) return false;
    if (forceF !== 'all' && r.legalForce !== forceF) return false;
    if (q) {
      return (r.title || '').toLowerCase().includes(q) ||
        (r.country || '').toLowerCase().includes(q) ||
        (r.subJurisdiction || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.area || '').toLowerCase().includes(q);
    }
    return true;
  });

  if (countEl) countEl.textContent = `${filtered.length} records`;

  tbody.innerHTML = filtered.slice(0, 250).map(r => {
    const sClass = getStatusClass(r.status);
    const sub = r.subJurisdiction ? `<div style="font-size:0.7rem; color:#38bdf8;">${escapeHtml(r.subJurisdiction)}</div>` : '';
    return `
      <tr>
        <td style="font-weight:700; color:#fff;">${escapeHtml(r.country)}${sub}</td>
        <td style="text-align:left; max-width:360px;">
          <div style="font-weight:700; color:#f8fafc;">${escapeHtml(r.title)}</div>
          <div style="font-size:0.73rem; color:#94a3b8; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${escapeHtml(r.description)}</div>
        </td>
        <td><span class="reg-status ${sClass}">${escapeHtml(r.status)}</span></td>
        <td style="font-size:0.75rem; color:#cbd5e1;">${escapeHtml(r.legalForce || '')}</td>
        <td style="font-size:0.75rem; color:#d8b4fe;">${escapeHtml(r.area)}</td>
        <td style="font-family:'JetBrains Mono',monospace; font-size:0.74rem; white-space:nowrap;">${escapeHtml(r.date || '')}</td>
        <td style="white-space:nowrap;">
          <a href="${escapeHtml(r.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="table-action-btn" style="text-decoration:none; margin-right:4px;">Source ↗</a>
          <button class="table-action-btn" onclick="window.__showPolicy('${escapeHtml(r.country)}', '${escapeHtml(r.id)}')">Map</button>
        </td>
      </tr>`;
  }).join('');
}

// Initialize App
async function init() {
  try {
    const [regRes, sumRes, geoRes] = await Promise.all([
      fetch('./data/unified-regulations.json'),
      fetch('./data/country-summary.json'),
      fetch('./data/countries.geo.json')
    ]);

    regulationsData = await regRes.json();
    countrySummary = await sumRes.json();
    const geoData = await geoRes.json();

    updateProjectionFit();

    countriesSelection = eeCountriesGroup
      .selectAll('.ee-country')
      .data(geoData.features)
      .enter()
      .append('path')
      .attr('class', 'ee-country')
      .attr('vector-effect', 'non-scaling-stroke')
      .attr('d', eePathGen)
      .style('stroke-width', '0.75px')
      .each(function(d) {
        const name = d.properties && d.properties.name;
        const canonical = resolveCanonicalCountry(name);
        if (name) countryFeatureMap[name.toLowerCase()] = d;
        if (canonical) countryFeatureMap[canonical.toLowerCase()] = d;
        if (d.id) countryFeatureMap[String(d.id).toLowerCase()] = d;
      })
      .on('mouseenter', function(event, d) {
        const canonical = resolveCanonicalCountry(d.properties.name);
        const summary = countrySummary[canonical] || countrySummary[d.properties.name];
        const light = isLightMode();
        select(this)
          .attr('fill', light ? 'rgba(2, 132, 199, 0.18)' : 'rgba(56, 189, 248, 0.16)')
          .attr('stroke', light ? '#0284c7' : '#38bdf8');
        if (summary) {
          const euNote = summary.isEUMember ? `<div class="tt-eu">🇪🇺 + EU Supranational Laws Apply</div>` : '';
          showMapTooltip(
            `<div class="tt-title">${escapeHtml(canonical)}</div>
             <div class="tt-country">${escapeHtml(summary.overallStance)} &bull; Maturity: ${summary.maturityScore}/100</div>
             <div class="tt-meta">Tracked: <strong>${summary.count}</strong> (Enacted: ${summary.inEffect + summary.passed}, Proposed: ${summary.proposed})</div>
             ${euNote}`,
            event
          );
        } else {
          showMapTooltip(
            `<div class="tt-title">${escapeHtml(canonical)}</div>
             <div class="tt-meta">Click to inspect tracked status</div>`,
            event
          );
        }
      })
      .on('mousemove', (event) => {
        if (mapTooltipEl && !mapTooltipEl.classList.contains('hidden')) {
          const rect = mapContainerEl.getBoundingClientRect();
          mapTooltipEl.style.left = `${Math.min(rect.width - 285, Math.max(12, event.clientX - rect.left + 14))}px`;
          mapTooltipEl.style.top = `${Math.min(rect.height - 95, Math.max(12, event.clientY - rect.top - 16))}px`;
        }
      })
      .on('mouseleave', () => {
        hideMapTooltip();
        updateCountryStyles();
      })
      .on('click', (event, d) => {
        hideMapTooltip();
        const canonical = resolveCanonicalCountry(d.properties.name);
        showPanelForRegion(canonical, null, true);
      });

    if (typeof ResizeObserver !== 'undefined' && mapContainerEl) {
      const ro = new ResizeObserver(() => updateProjectionFit());
      ro.observe(mapContainerEl);
    }

    renderMarkers();
    computeAreaStats();
    renderStatsModal(false);
    parseUrlParamsOnLoad();
  } catch (err) {
    console.error('Failed to load map data:', err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const appContainer = document.getElementById('app-container');
  const mobileHudToggle = document.getElementById('mobile-hud-toggle');
  const mobileHudLabel = document.getElementById('mobile-hud-toggle-label');
  if (appContainer && mobileHudToggle) {
    const setHudCollapsed = (collapsed) => {
      appContainer.classList.toggle('hud-collapsed', collapsed);
      mobileHudToggle.setAttribute('aria-expanded', String(!collapsed));
      if (mobileHudLabel) mobileHudLabel.textContent = collapsed ? 'Filters' : 'Hide';
    };
    if (window.innerWidth <= 768) {
      setHudCollapsed(true);
    }
    mobileHudToggle.addEventListener('click', () => {
      const isCollapsed = appContainer.classList.contains('hud-collapsed');
      setHudCollapsed(!isCollapsed);
    });
  }

  const statsBtn = document.getElementById('stats-btn');
  const modalOverlay = document.getElementById('stats-modal');
  const closeBtn = document.getElementById('close-modal');

  if (statsBtn && modalOverlay && closeBtn) {
    statsBtn.addEventListener('click', () => {
      renderStatsModal(true);
      modalOverlay.classList.add('active');
    });
    closeBtn.addEventListener('click', () => modalOverlay.classList.remove('active'));
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) modalOverlay.classList.remove('active');
    });
  }

  // Suite Navigation Tabs
  const suiteTabs = document.querySelectorAll('.analytics-tab-btn');
  const suitePanes = document.querySelectorAll('.analytics-tab-pane');
  suiteTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      suiteTabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      suitePanes.forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const targetPane = document.getElementById(`tab-pane-${tab.dataset.analyticsTab}`);
      if (targetPane) targetPane.classList.add('active');

      if (tab.dataset.analyticsTab === 'overview') renderOverviewCharts();
      if (tab.dataset.analyticsTab === 'sectors') renderStatsChart(Object.values(areaStats));
      if (tab.dataset.analyticsTab === 'compare') renderComparisonView();
    });
  });

  // Leaderboard search & sort
  const lbSearch = document.getElementById('leaderboard-search');
  const lbRegion = document.getElementById('leaderboard-region-filter');
  if (lbSearch) lbSearch.addEventListener('input', renderCountryLeaderboard);
  if (lbRegion) lbRegion.addEventListener('change', renderCountryLeaderboard);

  document.querySelectorAll('#country-leaderboard-table th[data-lb-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.lbSort;
      if (lbSortColumn === col) lbSortOrder *= -1;
      else { lbSortColumn = col; lbSortOrder = -1; }
      renderCountryLeaderboard();
    });
  });

  // Sector table sorting
  document.querySelectorAll('#dynamic-stats-table th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (currentSortColumn === col) currentSortOrder *= -1;
      else { currentSortColumn = col; currentSortOrder = -1; }
      renderSectorTable(Object.values(areaStats));
    });
  });

  // Database explorer filters
  ['db-search-input', 'db-status-filter', 'db-force-filter'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener(id === 'db-search-input' ? 'input' : 'change', renderMasterDatabaseTable);
    }
  });
});

init();
