/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Household, PickupRequest, SlaStatus } from '../types';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  LocateFixed,
  Maximize2,
  Minus,
  Plus,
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

type TileProviderKey = 'osm' | 'esriStreet' | 'esriSatellite';

const TILE_PROVIDERS: Record<
  TileProviderKey,
  { name: string; url: string; attribution: string; maxZoom: number }
> = {
  osm: {
    name: 'Peta Jalan (OSM)',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  esriStreet: {
    name: 'Peta Cerah (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxZoom: 19,
  },
  esriSatellite: {
    name: 'Satelit (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Imagery',
    maxZoom: 19,
  },
};

function createPinSvg(color: string, innerType: 'dot' | 'cross' = 'dot', isSelected = false): string {
  const stroke = isSelected ? '#047857' : '#ffffff';
  const strokeWidth = isSelected ? '2.5' : '1.8';
  const inner =
    innerType === 'cross'
      ? `<path d="M10.5 10.5L15.5 15.5M15.5 10.5L10.5 15.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>`
      : `<circle cx="13" cy="13" r="4.2" fill="#ffffff"/>`;

  return `
    <svg width="26" height="34" viewBox="0 0 26 34" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(15,23,42,0.28));">
      <path d="M13 1C6.373 1 1 6.373 1 13C1 21.25 13 33 13 33C13 33 25 21.25 25 13C25 6.373 19.627 1 13 1Z" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      ${inner}
    </svg>
  `;
}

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
  const fallbackUsedRef = useRef<boolean>(false);

  const [activeTileKey, setActiveTileKey] = useState<TileProviderKey>('osm');
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [legendExpanded, setLegendExpanded] = useState(false);
  const [mapZoom, setMapZoom] = useState<number>(15);

  const attachTileLayer = (map: L.Map, key: TileProviderKey, allowFallback = false) => {
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const provider = TILE_PROVIDERS[key];
    let errorCount = 0;

    const layer = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
    });

    if (allowFallback) {
      layer.on('tileerror', () => {
        errorCount += 1;
        if (errorCount >= 3 && !fallbackUsedRef.current && mapInstanceRef.current) {
          fallbackUsedRef.current = true;
          const fallbackKey: TileProviderKey = key === 'osm' ? 'esriStreet' : 'osm';
          setActiveTileKey(fallbackKey);
          attachTileLayer(mapInstanceRef.current, fallbackKey, false);
        }
      });
    }

    layer.addTo(map);
    tileLayerRef.current = layer;
  };

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: TPS_CENTER,
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    attachTileLayer(map, 'osm', true);

    markersLayerRef.current = L.layerGroup().addTo(map);
    heatmapLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 200);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(mapContainerRef.current);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      observer?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      heatmapLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  const handleTileChange = (key: TileProviderKey) => {
    if (!mapInstanceRef.current) return;
    fallbackUsedRef.current = false;
    setActiveTileKey(key);
    setLayerMenuOpen(false);
    attachTileLayer(mapInstanceRef.current, key, true);
  };

  // Re-render markers & overlays whenever nodes, selectedHousehold, or showHeatmap changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersLayerRef.current;
    const heatmapGroup = heatmapLayerRef.current;
    if (!map || !markersGroup || !heatmapGroup) return;

    markersGroup.clearLayers();
    heatmapGroup.clearLayers();

    const validNodes = nodes.filter(
      (n) => Number.isFinite(n.lat) && Number.isFinite(n.lng) && !(n.lat === 0 && n.lng === 0)
    );

    // 1. Central TPS 3R Hub Marker (Clean Emerald Circle + White Label Card)
    const tpsHtml = `
      <div style="width:148px;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="width:40px;height:40px;border-radius:9999px;background:#047857;border:3px solid #ffffff;box-shadow:0 6px 14px rgba(15,23,42,0.24);display:flex;align-items:center;justify-content:center;color:#ffffff;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 10.5L12 3l9 7.5" />
            <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
            <path d="M9 21v-6h6v6" />
          </svg>
        </div>
        <div style="margin-top:4px;background:rgba(255,255,255,0.96);color:#0f172a;padding:4px 10px;border-radius:12px;box-shadow:0 4px 10px rgba(15,23,42,0.14);border:1px solid rgba(226,232,240,0.95);text-align:center;white-space:nowrap;line-height:1.15;">
          <div style="font-size:11px;font-weight:800;color:#0f172a;">TPS 3R</div>
          <div style="font-size:10px;font-weight:500;color:#475569;">Sukamaju Mandiri</div>
        </div>
      </div>
    `;

    const tpsIcon = L.divIcon({
      html: tpsHtml,
      className: 'tps-facility-marker',
      iconSize: [148, 78],
      iconAnchor: [74, 20],
    });

    const tpsMarker = L.marker(TPS_CENTER, { icon: tpsIcon, zIndexOffset: 1000 }).addTo(markersGroup);
    tpsMarker.bindPopup(`
      <div class="p-3.5 bg-white text-slate-900 min-w-[220px]">
        <div class="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100">
          <span class="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center">TPS</span>
          <div>
            <h4 class="font-extrabold text-sm text-slate-900">TPS 3R Sukamaju Mandiri</h4>
            <p class="text-[11px] text-slate-500">Pusat Pengolahan & Komposting</p>
          </div>
        </div>
        <div class="space-y-1 text-xs text-slate-600">
          <div class="flex justify-between"><span>Kapasitas Harian:</span> <strong class="text-slate-900">5.0 Ton / Hari</strong></div>
          <div class="flex justify-between"><span>Titik Terpantau:</span> <strong class="text-emerald-700">${validNodes.length} Lokasi</strong></div>
        </div>
      </div>
    `);

    // 2. Route Polyline Connecting TPS -> Scheduled / In-Progress Stops
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
    }

    const routeWaypoints: [number, number][] = [
      TPS_CENTER,
      ...validNodes
        .filter((n) => n.activeReq && ['SCHEDULED', 'ASSIGNED', 'ON_ROUTE'].includes(n.activeReq.status))
        .map((n) => [n.lat, n.lng] as [number, number]),
    ];

    if (routeWaypoints.length > 1) {
      const routeLine = L.polyline(routeWaypoints, {
        color: '#059669',
        weight: 3,
        opacity: 0.7,
        dashArray: '6, 6',
      }).addTo(map);
      routeLayerRef.current = routeLine;
    }

    // 3. Render All Household Nodes
    validNodes.forEach((node) => {
      const isSelected = selectedHousehold?.id === node.id;
      const { slaStatus, markerMeta, activeReq } = node;

      let customIcon: L.DivIcon;
      let statusHex = '#94a3b8';

      if (slaStatus === 'BREACH') {
        statusHex = '#ef4444';
        customIcon = L.divIcon({
          html: `<div class="transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110'}">${createPinSvg('#ef4444', 'dot', isSelected)}</div>`,
          className: 'household-pin-marker',
          iconSize: [26, 34],
          iconAnchor: [13, 33],
        });
      } else if (slaStatus === 'CRITICAL') {
        statusHex = '#f97316';
        customIcon = L.divIcon({
          html: `<div class="transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110'}">${createPinSvg('#f97316', 'dot', isSelected)}</div>`,
          className: 'household-pin-marker',
          iconSize: [26, 34],
          iconAnchor: [13, 33],
        });
      } else if (slaStatus === 'WARNING') {
        statusHex = '#f59e0b';
        customIcon = L.divIcon({
          html: `<div class="transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110'}">${createPinSvg('#f59e0b', 'dot', isSelected)}</div>`,
          className: 'household-pin-marker',
          iconSize: [26, 34],
          iconAnchor: [13, 33],
        });
      } else if (slaStatus === 'FAILED') {
        statusHex = '#a855f7';
        customIcon = L.divIcon({
          html: `<div class="transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110'}">${createPinSvg('#a855f7', 'cross', isSelected)}</div>`,
          className: 'household-pin-marker',
          iconSize: [26, 34],
          iconAnchor: [13, 33],
        });
      } else if (slaStatus === 'COLLECTED') {
        statusHex = '#22c55e';
        customIcon = L.divIcon({
          html: `
            <div class="w-6 h-6 rounded-full bg-[#22c55e] border-[2.5px] border-white shadow-md flex items-center justify-center transition-transform ${
              isSelected ? 'scale-125 ring-4 ring-emerald-300' : 'hover:scale-110'
            }">
              <div class="w-2.5 h-2.5 rounded-full bg-white"></div>
            </div>
          `,
          className: 'household-dot-marker',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
      } else if (slaStatus === 'NORMAL') {
        statusHex = '#3b82f6';
        customIcon = L.divIcon({
          html: `
            <div class="w-5 h-5 rounded-full bg-[#3b82f6] border-2 border-white shadow-md flex items-center justify-center transition-transform ${
              isSelected ? 'scale-125 ring-4 ring-blue-300' : 'hover:scale-110'
            }">
              <div class="w-2 h-2 rounded-full bg-white"></div>
            </div>
          `,
          className: 'household-dot-marker',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
      } else {
        statusHex = '#94a3b8';
        customIcon = L.divIcon({
          html: `
            <div class="w-3.5 h-3.5 rounded-full bg-slate-400/85 border-2 border-white shadow-xs transition-transform ${
              isSelected ? 'scale-150 bg-emerald-600 ring-4 ring-emerald-200' : 'hover:scale-125'
            }"></div>
          `,
          className: 'household-dot-marker',
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
      }

      const zOffset =
        slaStatus === 'BREACH'
          ? 600
          : slaStatus === 'CRITICAL'
          ? 500
          : slaStatus === 'FAILED'
          ? 450
          : slaStatus === 'COLLECTED'
          ? 300
          : slaStatus === 'NORMAL'
          ? 200
          : 50;

      const marker = L.marker([node.lat, node.lng], { icon: customIcon, zIndexOffset: zOffset }).addTo(markersGroup);

      const popupHtml = `
        <div class="p-3.5 bg-white text-slate-900 min-w-[220px] space-y-2">
          <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
            <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              ${node.code}
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background-color: ${statusHex}18; color: ${statusHex};">
              ${markerMeta.label}
            </span>
          </div>

          <div>
            <h4 class="font-bold text-sm text-slate-900">${node.headName}</h4>
            <p class="text-[11px] text-slate-500">${node.address}</p>
          </div>

          <div class="bg-slate-50 p-2 rounded-xl space-y-1 text-[11px] text-slate-600 border border-slate-100">
            <div class="flex justify-between">
              <span>Jenis Sampah:</span>
              <strong class="text-slate-900">${activeReq ? activeReq.wasteType : 'Tidak Ada Request'}</strong>
            </div>
            ${
              activeReq
                ? `<div class="flex justify-between"><span>Volume:</span> <strong class="text-emerald-700">${activeReq.bagCount} Kantong (~${activeReq.estVolumeLiters}L)</strong></div>`
                : ''
            }
            <div class="flex justify-between">
              <span>Saldo Bank:</span>
              <strong class="text-slate-900">Rp ${node.bankBalance.toLocaleString('id-ID')}</strong>
            </div>
          </div>

          <button id="btn-select-hh-${node.id}" class="w-full py-2 px-3 rounded-xl bg-[#028056] hover:bg-[#026b48] text-white font-bold text-xs transition cursor-pointer text-center">
            Lihat Detail & Aksi
          </button>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => onSelectHousehold(node));
      marker.on('popupopen', () => {
        const btn = document.getElementById(`btn-select-hh-${node.id}`);
        if (btn) btn.onclick = () => onSelectHousehold(node);
      });

      // Heatmap overlay circles when Heatmap mode is active
      if (showHeatmap && activeReq) {
        let heatRadius = 40;
        let heatColor = '#10b981';

        if (slaStatus === 'BREACH') {
          heatRadius = 85;
          heatColor = '#ef4444';
        } else if (slaStatus === 'CRITICAL') {
          heatRadius = 68;
          heatColor = '#f97316';
        } else if (slaStatus === 'WARNING') {
          heatRadius = 52;
          heatColor = '#f59e0b';
        } else if (slaStatus === 'FAILED') {
          heatRadius = 58;
          heatColor = '#a855f7';
        }

        L.circle([node.lat, node.lng], {
          radius: heatRadius,
          color: heatColor,
          fillColor: heatColor,
          fillOpacity: 0.25,
          weight: 1,
        }).addTo(heatmapGroup);
      }
    });

    if (
      selectedHousehold &&
      Number.isFinite(selectedHousehold.lat) &&
      Number.isFinite(selectedHousehold.lng)
    ) {
      map.panTo([selectedHousehold.lat, selectedHousehold.lng], { animate: true });
    }
  }, [nodes, selectedHousehold, showHeatmap, onSelectHousehold, onNavigateToCollector]);

  const handleRecenter = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.setView(TPS_CENTER, 15, { animate: true });
  };

  const handleZoomIn = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.zoomOut();
  };

  const handleFitBounds = () => {
    if (!mapInstanceRef.current) return;
    const valid = nodes.filter(
      (n) => Number.isFinite(n.lat) && Number.isFinite(n.lng) && !(n.lat === 0 && n.lng === 0)
    );
    if (valid.length === 0) {
      mapInstanceRef.current.setView(TPS_CENTER, 15, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(valid.map((n) => [n.lat, n.lng] as [number, number]));
    bounds.extend(TPS_CENTER);
    mapInstanceRef.current.fitBounds(bounds, { padding: [32, 32], animate: true });
  };

  return (
    <div className="flex flex-col">
      {/* Map Viewport */}
      <div className={`relative isolate z-0 overflow-hidden bg-[#e8ecef] ${className}`}>
        <div ref={mapContainerRef} className="w-full h-full min-h-[220px] sm:min-h-[290px] z-0" />

        {/* Right Floating Map Controls Stack (Clean Light Buttons) */}
        <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
          {/* Layer Switcher Button + Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((prev) => !prev)}
              className={`w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border shadow-md flex items-center justify-center transition cursor-pointer ${
                layerMenuOpen
                  ? 'border-emerald-500 text-emerald-700 ring-2 ring-emerald-500/20'
                  : 'border-slate-200/90 text-slate-700 hover:bg-slate-50'
              }`}
              title="Ganti Jenis Peta"
              aria-label="Ganti Jenis Peta"
            >
              <Layers className="w-4 h-4" />
            </button>

            {layerMenuOpen && (
              <div className="absolute right-12 top-0 bg-white rounded-xl border border-slate-200 shadow-xl p-1.5 w-44 text-xs space-y-1 animate-fadeIn">
                {(['osm', 'esriStreet', 'esriSatellite'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleTileChange(key)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left font-semibold transition cursor-pointer flex items-center justify-between ${
                      activeTileKey === key
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{TILE_PROVIDERS[key].name}</span>
                    {activeTileKey === key && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recenter to TPS Button */}
          <button
            type="button"
            onClick={handleRecenter}
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200/90 text-slate-700 hover:bg-slate-50 shadow-md flex items-center justify-center transition cursor-pointer"
            title="Pusatkan ke TPS 3R"
            aria-label="Pusatkan ke TPS 3R"
          >
            <LocateFixed className="w-4 h-4" />
          </button>

          {/* Stacked Zoom In / Zoom Out */}
          <div className="rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-md overflow-hidden flex flex-col">
            <button
              type="button"
              onClick={handleZoomIn}
              className="w-10 h-9 text-slate-700 hover:bg-slate-50 flex items-center justify-center transition cursor-pointer"
              title="Perbesar Peta"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="h-px bg-slate-200/80 w-full" />
            <button
              type="button"
              onClick={handleZoomOut}
              className="w-10 h-9 text-slate-700 hover:bg-slate-50 flex items-center justify-center transition cursor-pointer"
              title="Perkecil Peta"
              aria-label="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Clean White Bottom Legend Bar */}
      <div className="bg-white border-t border-slate-100 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] shrink-0" />
              <span>Diambil</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
              <span>Normal</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] shrink-0" />
              <span>Breach</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#a855f7] shrink-0" />
              <span>Lainnya</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLegendExpanded((prev) => !prev)}
            className="p-1.5 -mr-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer shrink-0"
            aria-label={legendExpanded ? 'Sembunyikan detail legenda' : 'Tampilkan detail legenda'}
            aria-expanded={legendExpanded}
          >
            {legendExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {legendExpanded && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 animate-fadeIn">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6]" />
                <span>Baru (&lt;24j)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                <span>Warning (24-48j)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f97316]" />
                <span>Kritis (48-72j)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#a855f7]" />
                <span>Pickup Gagal</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-slate-400">Zoom {mapZoom}x</span>
              <button
                type="button"
                onClick={handleFitBounds}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Lihat Semua</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
