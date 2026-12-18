'use client';

import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';

function MapAutoCenter({ reps }: { reps: any[] }) {
  const map = useMap();
  useEffect(() => {
    const valid = (reps || []).filter((r) => typeof r.lat === 'number' && typeof r.lng === 'number');
    if (valid.length === 1) {
      map.setView([valid[0].lat, valid[0].lng], 14, { animate: true });
    } else if (valid.length > 1) {
      const bounds = L.latLngBounds(valid.map((r) => [r.lat, r.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    }
  }, [reps, map]);
  return null;
}

export default function LiveMap({ selectedRep, onSelectRep, reps = [] }: any) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Fix default marker icon asset paths in Next.js
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
      iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
      shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
    });
  }, []);

  if (!mounted) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500 font-medium">
        Loading OpenStreetMap Live Radar...
      </div>
    );
  }

  return (
    <div className="w-full h-full relative isolate z-0 overflow-hidden">
      <MapContainer
        center={[13.0500, 80.2300]}
        zoom={12}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        {/* OpenStreetMap Vector/Raster Tiles ($0.00 Cost / Completely Free) */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapAutoCenter reps={reps} />

        {(reps || []).map((rep: any) => (
          <Marker 
            key={rep.id} 
            position={[rep.lat, rep.lng]}
            eventHandlers={{
              click: () => onSelectRep && onSelectRep(rep)
            }}
          >
            <Popup>
              <div className="p-1 text-xs">
                <p className="font-bold text-slate-900">{rep.name}</p>
                <p className="text-slate-600">Speed: {rep.speed}</p>
                <p className="text-emerald-700 font-mono text-[10px]">
                  GPS: {Number(rep.lat).toFixed(5)}, {Number(rep.lng).toFixed(5)}
                </p>
                {rep.lastPingAt && (
                  <p className="text-slate-500 text-[10px]">
                    Updated: {new Date(rep.lastPingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </p>
                )}
                <p className="text-blue-600 font-semibold">{rep.vehicle}</p>
                {rep.isAlert && (
                  <p className="text-red-600 font-bold mt-1">⚠️ STATIONARY DWELL ALERT (&gt;2H)</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
