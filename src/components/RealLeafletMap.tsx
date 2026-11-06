/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Household, PickupRequest, SlaStatus } from '../types';
import {
  Layers,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Flame,
} from 'lucide-react';

export interface MapNode extends Household {
  activeReq?: PickupRequest;
  slaStatus: SlaStatus;
  markerMeta: {
    color: string;
    label: string;
    tailwindBg?: string;
    tailwindText?: string;
    borderColor?: string;
    pulseClass?: string;
  };
}

interface RealLeafletMapProps {
  nodes: MapNode[];
  selectedHousehold: Household | null;
  onSelectHousehold: (household: Household) => void;
  showHeatmap: boolean;
  onNavigateToCollector?: () => void;
  className?: string;
}

const TPS_CENTER: [number, number] = [-6.9175, 107.6191];

const TILE_PROVIDERS = {
  osm: {
    name: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  cartoVoyager: {
    name: 'Carto Voyager (Cerah)',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CartoDB &copy; OpenStreetMap',
    maxZoom: 19,
  },
  cartoDark: {
    name: 'Dark Tactical (Malam)',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CartoDB &copy; OpenStreetMap',
    maxZoom: 19,
  },
};

export const RealLeafletMap: React.FC<RealLeafletMapProps> = ({
  nodes,
  selectedHousehold,
  onSelectHousehold,
  showHeatmap,
  onNavigateToCollector,
  className = '',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatmapLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);

  const [activeTileKey, setActiveTileKey] = useState<'osm' | 'cartoVoyager' | 'cartoDark'>('osm');
  const [mapZoom, setMapZoom] = useState<number>(15);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Create Map
    const map = L.map(mapContainerRef.current, {
      center: TPS_CENTER,
      zoom: 15,
      zoomControl: false, // Custom toolbar controls
      attributionControl: true,
    });

    // Add initial tile layer (OpenStreetMap - 100% free, zero token)
    const initialTile = TILE_PROVIDERS[activeTileKey];
    const tileLayer = L.tileLayer(initialTile.url, {
      attribution: initialTile.attribution,
      maxZoom: initialTile.maxZoom,
    }).addTo(map);

    tileLayerRef.current = tileLayer;

    // Layer groups for markers and heatmaps
    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;

    const heatmapGroup = L.layerGroup().addTo(map);
    heatmapLayerRef.current = heatmapGroup;

    mapInstanceRef.current = map;

    // Listen to zoom
    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    // Invalidate size to handle flex/container reflows cleanly
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Switch Tile Provider smoothly
  const handleTileChange = (key: 'osm' | 'cartoVoyager' | 'cartoDark') => {
    if (!mapInstanceRef.current) return;
    setActiveTileKey(key);

    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }

    const provider = TILE_PROVIDERS[key];
    const newTile = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
    }).addTo(mapInstanceRef.current);

    tileLayerRef.current = newTile;
  };

  // Re-render Markers & Overlays whenever nodes, selectedHousehold, or showHeatmap changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersLayerRef.current;
    const heatmapGroup = heatmapLayerRef.current;
    if (!map || !markersGroup || !heatmapGroup) return;

    markersGroup.clearLayers();
    heatmapGroup.clearLayers();

    // 1. Central TPS 3R Hub Marker
    const tpsHtml = `
      <div class="relative flex items-center justify-center group cursor-pointer" title="TPS 3R Berkah Mandiri (Pusat Fasilitas)">
        <span class="animate-ping absolute inline-flex h-10 w-10 rounded-full bg-emerald-400 opacity-30"></span>
        <div class="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 border-2 border-white shadow-xl flex items-center justify-center text-white font-black text-xs">
          ♻️
        </div>
        <div class="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-slate-900 text-emerald-400 text-[10px] font-black px-2 py-0.5 rounded shadow whitespace-nowrap border border-emerald-500/40">
          TPS 3R PUSAT
        </div>
      </div>
    `;

    const tpsIcon = L.divIcon({
      html: tpsHtml,
      className: 'tps-facility-marker',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    const tpsMarker = L.marker(TPS_CENTER, { icon: tpsIcon, zIndexOffset: 1000 }).addTo(markersGroup);
    tpsMarker.bindPopup(`
      <div class="p-3.5 bg-slate-900 text-white rounded-xl min-w-[220px]">
        <div class="flex items-center gap-2 mb-2 pb-2 border-b border-slate-800">
          <span class="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-bold text-sm">♻️</span>
          <div>
            <h4 class="font-extrabold text-sm text-emerald-400">TPS 3R Berkah Mandiri</h4>
            <p class="text-[10px] text-slate-400">Pusat Fasilitas Pengolahan & Komposting</p>
          </div>
        </div>
        <div class="space-y-1 text-xs text-slate-300">
          <div class="flex justify-between"><span>Kapasitas Harian:</span> <strong class="text-white">5.0 Ton / Hari</strong></div>
          <div class="flex justify-between"><span>Inflow Hari Ini:</span> <strong class="text-emerald-400">3,730 kg (74.6%)</strong></div>
          <div class="flex justify-between"><span>Diversi TPA:</span> <strong class="text-teal-400">77.3%</strong></div>
          <div class="flex justify-between"><span>Armada Aktif:</span> <strong class="text-amber-400">3 Unit Beroperasi</strong></div>
        </div>
      </div>
    `);

    // 2. Active Collector Vehicle Marker
    const vehicleCoords: [number, number] = [TPS_CENTER[0] + 0.0018, TPS_CENTER[1] - 0.0012];
    const vehicleHtml = `
      <div class="relative flex items-center justify-center group cursor-pointer" title="Viar D 3341 SKM (Pak Agus - On Route)">
        <span class="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-amber-400 opacity-40"></span>
        <div class="w-8 h-8 rounded-full bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-slate-950 font-bold text-xs">
          🚛
        </div>
        <div class="absolute -bottom-5 left-1/2 -translate-x-1/2 bg-amber-950 text-amber-300 text-[9px] font-bold px-1.5 py-0.2 rounded shadow whitespace-nowrap border border-amber-500/50">
          D 3341 SKM (65%)
        </div>
      </div>
    `;

    const vehicleIcon = L.divIcon({
      html: vehicleHtml,
      className: 'vehicle-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const vehicleMarker = L.marker(vehicleCoords, { icon: vehicleIcon, zIndexOffset: 900 }).addTo(markersGroup);
    vehicleMarker.bindPopup(`
      <div class="p-3 bg-slate-900 text-white rounded-xl min-w-[200px]">
        <div class="flex items-center gap-2 mb-2 pb-1.5 border-b border-slate-800">
          <span class="p-1 rounded-md bg-amber-500/20 text-amber-400 text-sm">🚛</span>
          <div>
            <h4 class="font-bold text-xs text-amber-400">Viar Karya 200 (D 3341 SKM)</h4>
            <p class="text-[10px] text-slate-400">Driver: Pak Agus Santoso • RW 01</p>
          </div>
        </div>
        <div class="space-y-1 text-[11px] text-slate-300 mb-2.5">
          <div class="flex justify-between"><span>Muatan:</span> <strong class="text-amber-400">260 / 400 kg (65%)</strong></div>
          <div class="flex justify-between"><span>Titik Selesai:</span> <strong class="text-white">6 dari 10 Titik</strong></div>
          <div class="flex justify-between"><span>Status:</span> <strong class="text-emerald-400">On Route (Aktif)</strong></div>
        </div>
        <button id="btn-open-collector-mobile" class="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer text-center">
          Buka Tampilan Petugas ➔
        </button>
      </div>
    `);

    vehicleMarker.on('popupopen', () => {
      const btn = document.getElementById('btn-open-collector-mobile');
      if (btn && onNavigateToCollector) {
        btn.onclick = () => onNavigateToCollector();
      }
    });

    // 3. Route Polyline Connecting TPS -> Vehicle -> Scheduled / In-Progress Stops
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
    }

    const routeWaypoints: [number, number][] = [
      TPS_CENTER,
      vehicleCoords,
      ...nodes
        .filter((n) => n.activeReq && ['SCHEDULED', 'ASSIGNED', 'ON_ROUTE'].includes(n.activeReq.status))
        .map((n) => [n.lat, n.lng] as [number, number]),
    ];

    if (routeWaypoints.length > 2) {
      const routeLine = L.polyline(routeWaypoints, {
        color: '#10b981',
        weight: 3.5,
        opacity: 0.8,
        dashArray: '6, 6',
      }).addTo(map);
      routeLayerRef.current = routeLine;
    }

    // 4. Render All Household Nodes
    nodes.forEach((node) => {
      const isSelected = selectedHousehold?.id === node.id;
      const { slaStatus, markerMeta, activeReq } = node;

      // Color and icon determination
      let bgHex = '#38bdf8'; // Blue for normal
      let pulseRing = '';

      if (slaStatus === 'COLLECTED') {
        bgHex = '#10b981'; // Green
      } else if (slaStatus === 'WARNING') {
        bgHex = '#f59e0b'; // Amber
      } else if (slaStatus === 'CRITICAL') {
        bgHex = '#f97316'; // Orange
        pulseRing = 'marker-pulse-red';
      } else if (slaStatus === 'BREACH') {
        bgHex = '#ef4444'; // Red
        pulseRing = 'marker-pulse-red';
      } else if (slaStatus === 'FAILED') {
        bgHex = '#a855f7'; // Purple
      } else if (slaStatus === 'NO_REQUEST') {
        bgHex = '#64748b'; // Slate
      }

      const wasteIconEmoji =
        activeReq?.wasteType === 'ORGANIC'
          ? '🥬'
          : activeReq?.wasteType === 'RECYCLABLE'
          ? '📦'
          : activeReq?.wasteType === 'RESIDUE'
          ? '🗑️'
          : '🏠';

      const markerHtml = `
        <div class="relative flex items-center justify-center cursor-pointer transition-transform duration-200 ${
          isSelected ? 'scale-125' : 'hover:scale-115'
        }">
          <div class="w-7 h-7 rounded-full flex items-center justify-center text-xs shadow-md border-2 ${
            isSelected ? 'border-white ring-4 ring-emerald-400' : 'border-slate-900'
          } ${pulseRing}" style="background-color: ${bgHex};">
            <span class="text-[11px] select-none">${wasteIconEmoji}</span>
          </div>
          ${
            slaStatus === 'BREACH' || slaStatus === 'CRITICAL'
              ? `<span class="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-600 border border-white animate-ping"></span>`
              : ''
          }
        </div>
      `;

      const customIcon = L.divIcon({
        html: markerHtml,
        className: 'household-node-marker',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([node.lat, node.lng], { icon: customIcon }).addTo(markersGroup);

      // Popup Content with details and instant actions
      const popupHtml = `
        <div class="p-3 bg-slate-900 text-white rounded-xl min-w-[210px] space-y-2">
          <div class="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
              ${node.code}
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background-color: ${bgHex}22; color: ${bgHex}; border: 1px solid ${bgHex}66;">
              ${markerMeta.label}
            </span>
          </div>

          <div>
            <h4 class="font-extrabold text-sm text-white">${node.headName}</h4>
            <p class="text-[11px] text-slate-400">${node.address}</p>
          </div>

          <div class="bg-slate-950/70 p-2 rounded-lg space-y-1 text-[11px] text-slate-300 border border-slate-800/80">
            <div class="flex justify-between">
              <span>Jenis Jemputan:</span>
              <strong class="text-white">
                ${activeReq?.wasteType === 'ORGANIC' ? '🥬 Organik' : activeReq?.wasteType === 'RECYCLABLE' ? '📦 Anorganik' : activeReq?.wasteType === 'RESIDUE' ? '🗑️ Residu' : 'Tidak Ada'}
              </strong>
            </div>
            ${
              activeReq
                ? `<div class="flex justify-between"><span>Volume / Kantong:</span> <strong class="text-emerald-400">${activeReq.bagCount} Kantong (~${activeReq.estVolumeLiters}L)</strong></div>
                   <div class="flex justify-between"><span>Status Alur:</span> <strong class="text-white">${activeReq.status}</strong></div>`
                : ''
            }
            <div class="flex justify-between"><span>Tabungan / Poin:</span> <strong class="text-amber-400">Rp ${node.bankBalance.toLocaleString('id-ID')} (${node.greenPoints} Poin)</strong></div>
          </div>

          <button id="btn-select-hh-${node.id}" class="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer text-center shadow-md">
            Pilih & Disposisi Detail
          </button>
        </div>
      `;

      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        onSelectHousehold(node);
      });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`btn-select-hh-${node.id}`);
        if (btn) {
          btn.onclick = () => onSelectHousehold(node);
        }
      });

      // 5. Heatmap Circle Overlay (when enabled)
      if (showHeatmap && activeReq) {
        let heatRadius = 35;
        let heatColor = '#10b981';

        if (slaStatus === 'BREACH') {
          heatRadius = 75;
          heatColor = '#ef4444';
        } else if (slaStatus === 'CRITICAL') {
          heatRadius = 60;
          heatColor = '#f97316';
        } else if (slaStatus === 'WARNING') {
          heatRadius = 45;
          heatColor = '#f59e0b';
        }

        L.circle([node.lat, node.lng], {
          radius: heatRadius,
          color: heatColor,
          fillColor: heatColor,
          fillOpacity: 0.28,
          weight: 1,
        }).addTo(heatmapGroup);
      }
    });

    // Auto-center on selectedHousehold if set
    if (selectedHousehold) {
      map.panTo([selectedHousehold.lat, selectedHousehold.lng], { animate: true });
    }
  }, [nodes, selectedHousehold, showHeatmap, onSelectHousehold, onNavigateToCollector]);

  // Recenter Map Helper
  const handleRecenter = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.setView(TPS_CENTER, 15, { animate: true });
  };

  // Zoom Helpers
  const handleZoomIn = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.zoomOut();
  };

  // Fit Bounds to all nodes
  const handleFitBounds = () => {
    if (!mapInstanceRef.current || nodes.length === 0) return;
    const bounds = L.latLngBounds(nodes.map((n) => [n.lat, n.lng]));
    bounds.extend(TPS_CENTER);
    mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], animate: true });
  };

  return (
    <div className={`relative isolate z-0 overflow-hidden rounded-2xl border border-slate-700/80 shadow-xl ${className}`}>
      {/* Map DOM Container */}
      <div ref={mapContainerRef} className="w-full h-full min-h-[440px] z-0" />

      {/* Floating Tactical Map Controls Toolbar */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        {/* Layer Switcher Dropdown */}
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 text-white rounded-xl shadow-lg p-1 flex flex-col gap-1 text-[11px]">
          <button
            onClick={() => handleTileChange('osm')}
            className={`px-2.5 py-1 rounded-lg text-left font-medium transition cursor-pointer flex items-center justify-between gap-1.5 ${
              activeTileKey === 'osm' ? 'bg-emerald-500 text-slate-950 font-bold' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <span>OpenStreetMap</span>
            {activeTileKey === 'osm' && <span className="w-1.5 h-1.5 rounded-full bg-slate-950"></span>}
          </button>
          <button
            onClick={() => handleTileChange('cartoVoyager')}
            className={`px-2.5 py-1 rounded-lg text-left font-medium transition cursor-pointer flex items-center justify-between gap-1.5 ${
              activeTileKey === 'cartoVoyager' ? 'bg-emerald-500 text-slate-950 font-bold' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <span>Carto Voyager</span>
            {activeTileKey === 'cartoVoyager' && <span className="w-1.5 h-1.5 rounded-full bg-slate-950"></span>}
          </button>
          <button
            onClick={() => handleTileChange('cartoDark')}
            className={`px-2.5 py-1 rounded-lg text-left font-medium transition cursor-pointer flex items-center justify-between gap-1.5 ${
              activeTileKey === 'cartoDark' ? 'bg-emerald-500 text-slate-950 font-bold' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <span>Dark Tactical</span>
            {activeTileKey === 'cartoDark' && <span className="w-1.5 h-1.5 rounded-full bg-slate-950"></span>}
          </button>
        </div>

        {/* Action Buttons: Zoom & Recenter */}
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 text-white rounded-xl shadow-lg p-1 flex flex-col gap-1 items-center">
          <button
            onClick={handleZoomIn}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
            title="Perbesar Peta"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
            title="Perkecil Peta"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <div className="w-full h-px bg-slate-800 my-0.5" />
          <button
            onClick={handleRecenter}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-emerald-400 hover:text-emerald-300 transition cursor-pointer"
            title="Pusatkan ke TPS 3R"
            aria-label="Pusatkan TPS"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={handleFitBounds}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-teal-400 hover:text-teal-300 transition cursor-pointer"
            title="Lihat Semua Rumah"
            aria-label="Fit Bounds"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Badge Indicator in Top-Left */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 px-2.5 py-1 rounded-xl shadow-md flex items-center gap-2 text-xs text-white">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="font-bold">Real Map (Tanpa Kuota API)</span>
          <span className="text-[10px] text-slate-400 hidden sm:inline">• Desa Sukamaju</span>
        </div>

        {showHeatmap && (
          <div className="bg-amber-950/90 border border-amber-600/70 text-amber-300 px-2.5 py-1 rounded-xl shadow-md flex items-center gap-1.5 text-xs font-bold animate-fadeIn">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>Layer Heatmap Aktif</span>
          </div>
        )}
      </div>

      {/* Tactical Bottom Legend Bar */}
      <div className="absolute bottom-3 left-3 right-3 z-10 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 text-white rounded-xl px-3 py-2 shadow-lg flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px]">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="font-extrabold text-slate-400 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            LEGENDA:
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>Diambil</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400"></span>
            <span>Normal (&lt;24j)</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
            <span>Warning (24-48j)</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
            <span>Kritis (48-72j)</span>
          </span>
          <span className="flex items-center gap-1 font-bold text-rose-400">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
            <span>Breach (&ge;72j)</span>
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 font-mono text-[10px]">
          <span>Zoom: {mapZoom}x</span>
          <span>•</span>
          <span>{nodes.length} Titik Warga</span>
        </div>
      </div>
    </div>
  );
};
