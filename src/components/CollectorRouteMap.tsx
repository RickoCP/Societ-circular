/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import { RouteStop } from '../types';
import { Crosshair } from 'lucide-react';

interface CollectorRouteMapProps {
  currentStop?: RouteStop;
  simulateNearGps?: boolean;
  className?: string;
}

const TPS_CENTER: [number, number] = [-6.9175, 107.6191];

function getSimulatedVehiclePosition(
  stop?: RouteStop,
  simulateNearGps: boolean = true
): [number, number] {
  if (!stop) {
    return [TPS_CENTER[0] + 0.0018, TPS_CENTER[1] - 0.0012];
  }
  if (simulateNearGps && (stop.status === 'ARRIVED' || stop.status === 'COMPLETED')) {
    // Position collector vehicle slightly along the street east of the stop for clear visual separation
    return [stop.lat + 0.00005, stop.lng + 0.0018];
  }
  return [stop.lat - 0.00055, stop.lng + 0.0024];
}

export const CollectorRouteMap: React.FC<CollectorRouteMapProps> = ({
  currentStop,
  simulateNearGps = true,
  className = '',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (boundsRef.current) {
      map.fitBounds(boundsRef.current, { padding: [44, 44], maxZoom: 17, animate: true });
    } else {
      map.setView(TPS_CENTER, 16, { animate: true });
    }
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: TPS_CENTER,
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    });

    // Keyless OpenStreetMap basemap with automatic Esri World Street Map fallback
    let fallbackAttached = false;
    let errorCount = 0;
    const primaryTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    primaryTiles.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3 && !fallbackAttached && mapRef.current) {
        fallbackAttached = true;
        mapRef.current.removeLayer(primaryTiles);
        L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
          {
            maxZoom: 19,
            attribution: '&copy; Esri',
          }
        ).addTo(mapRef.current);
      }
    });

    primaryTiles.addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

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
      mapRef.current = null;
    };
  }, []);

  // Update vehicle marker, stop marker, and dashed route line
  useEffect(() => {
    const map = mapRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();
    if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
    }

    const vehiclePos = getSimulatedVehiclePosition(currentStop, simulateNearGps);

    // Amber circular truck marker (clean SVG, no emoji)
    const vehicleIcon = L.divIcon({
      html: `
        <div style="width:36px;height:36px;border-radius:9999px;background:#F59E0B;border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.22);display:flex;align-items:center;justify-content:center;">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1c1917" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
            <path d="M15 18H9"/>
            <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
            <circle cx="17" cy="18" r="2"/>
            <circle cx="7" cy="18" r="2"/>
          </svg>
        </div>
      `,
      className: 'collector-gps-marker',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    L.marker(vehiclePos, { icon: vehicleIcon, zIndexOffset: 20 })
      .bindPopup(
        `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;color:#0f172a;">
          <strong style="display:block;font-weight:700;">Armada Pengangkut</strong>
          <span style="color:#475569;">Posisi GPS simulasi aktif</span>
        </div>`
      )
      .addTo(markersGroup);

    if (currentStop) {
      const stopPos: [number, number] = [currentStop.lat, currentStop.lng];

      // Emerald teardrop destination pin with soft translucent geofence halo
      const stopIcon = L.divIcon({
        html: `
          <div style="position:relative;width:54px;height:54px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(0,223,130,0.22);border:1px solid rgba(0,196,118,0.25);"></div>
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="38" viewBox="0 0 32 38" style="position:relative;filter:drop-shadow(0 3px 6px rgba(2,128,86,0.32));transform:translateY(-3px);">
              <path d="M16 2C8.82 2 3 7.82 3 15c0 9.15 11.45 20.1 12.16 20.77a1.25 1.25 0 0 0 1.68 0C17.55 35.1 29 24.15 29 15 29 7.82 23.18 2 16 2z" fill="#00B86B" stroke="#ffffff" stroke-width="2.5"/>
              <circle cx="16" cy="14.5" r="5" fill="#ffffff"/>
            </svg>
          </div>
        `,
        className: 'stop-gps-marker',
        iconSize: [54, 54],
        iconAnchor: [27, 27],
      });

      L.marker(stopPos, { icon: stopIcon, zIndexOffset: 30 })
        .bindPopup(
          `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;color:#0f172a;">
            <strong style="display:block;font-weight:700;">Stop #${currentStop.sequence} • ${currentStop.headName}</strong>
            <span style="color:#475569;">${currentStop.address}</span>
          </div>`
        )
        .addTo(markersGroup);

      // Emerald dashed route line between vehicle and stop
      const polyline = L.polyline([stopPos, vehiclePos], {
        color: '#00C476',
        weight: 4,
        dashArray: '7, 8',
        lineCap: 'round',
        opacity: 0.95,
      }).addTo(map);

      lineRef.current = polyline;

      const bounds = L.latLngBounds([vehiclePos, stopPos]);
      boundsRef.current = bounds;
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 17, animate: true });
    }
  }, [currentStop, simulateNearGps]);

  return (
    <div
      className={`relative isolate z-0 rounded-2xl overflow-hidden border border-slate-200/80 bg-[#e8ecef] ${className}`}
    >
      <div ref={mapContainerRef} className="w-full h-full min-h-[150px] sm:min-h-[180px]" />

      {/* Clean White Floating Recenter Control */}
      <button
        type="button"
        onClick={handleRecenter}
        title="Pusatkan Peta Rute"
        aria-label="Pusatkan Peta Rute"
        className="absolute bottom-3 right-3 z-10 w-10 h-10 rounded-xl bg-white hover:bg-slate-50 active:scale-95 border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.14)] flex items-center justify-center text-slate-800 transition cursor-pointer"
      >
        <Crosshair className="w-5 h-5 stroke-[2]" />
      </button>
    </div>
  );
};
