/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { RouteStop } from '../types';

interface CollectorRouteMapProps {
  currentStop?: RouteStop;
  className?: string;
}

const TPS_CENTER: [number, number] = [-6.9175, 107.6191];

export const CollectorRouteMap: React.FC<CollectorRouteMapProps> = ({
  currentStop,
  className = '',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: TPS_CENTER,
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    });

    // OpenStreetMap standard tile (Zero token, reliable)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;

    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update stop and route line
  useEffect(() => {
    const map = mapRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();
    if (lineRef.current) {
      map.removeLayer(lineRef.current);
    }

    const vehiclePos: [number, number] = [TPS_CENTER[0] + 0.0018, TPS_CENTER[1] - 0.0012];

    // Vehicle Marker
    const vehicleIcon = L.divIcon({
      html: `
        <div class="relative flex items-center justify-center">
          <span class="animate-ping absolute inline-flex h-7 w-7 rounded-full bg-amber-400 opacity-50"></span>
          <div class="w-7 h-7 rounded-full bg-amber-500 border-2 border-white shadow flex items-center justify-center text-xs font-bold text-slate-950">
            🛵
          </div>
        </div>
      `,
      className: 'collector-gps-marker',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker(vehiclePos, { icon: vehicleIcon }).addTo(markersGroup);

    if (currentStop) {
      const stopPos: [number, number] = [currentStop.lat, currentStop.lng];

      const stopIcon = L.divIcon({
        html: `
          <div class="relative flex items-center justify-center">
            <span class="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-emerald-400 opacity-60"></span>
            <div class="w-8 h-8 rounded-full bg-emerald-500 border-2 border-white shadow flex items-center justify-center text-xs font-bold text-white">
              📍
            </div>
          </div>
        `,
        className: 'stop-gps-marker',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      L.marker(stopPos, { icon: stopIcon })
        .bindPopup(`<strong>${currentStop.headName}</strong><br/>${currentStop.address}`)
        .addTo(markersGroup);

      // Polyline between vehicle and stop
      const polyline = L.polyline([vehiclePos, stopPos], {
        color: '#10b981',
        weight: 3.5,
        dashArray: '5, 5',
      }).addTo(map);

      lineRef.current = polyline;

      // Fit bounds
      const bounds = L.latLngBounds([vehiclePos, stopPos]);
      map.fitBounds(bounds, { padding: [30, 30], animate: true });
    }
  }, [currentStop]);

  return (
    <div className={`relative isolate z-0 rounded-xl overflow-hidden border border-slate-700 shadow-md ${className}`}>
      <div ref={mapContainerRef} className="w-full h-full min-h-[170px]" />
      <div className="absolute top-2 left-2 z-10 bg-slate-900/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg border border-slate-700 flex items-center gap-1.5 shadow">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
        <span>GPS Rute Jemputan (Real OpenStreetMap)</span>
      </div>
    </div>
  );
};
