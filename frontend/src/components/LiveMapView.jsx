import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card } from './ui';

// Fix default Leaflet marker icon paths in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function MapResizer() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

function distSq(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

export default function LiveMapView({ role, agentName, agents, borrowers, onSelectCase }) {
  const isAgent = role === 'Agent' || role === 'Field Agent';
  const [cityFilter, setCityFilter] = useState('All');
  const [bandFilter, setBandFilter] = useState('All');
  const [tick, setTick] = useState(0);
  const [myPos, setMyPos] = useState(null);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isAgent && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setMyPos([pos.coords.latitude, pos.coords.longitude]),
        () => setMyPos(null)
      );
    }
  }, [isAgent]);

  const filteredBorrowers = useMemo(() => {
    return borrowers.filter((b) => {
      if (cityFilter !== 'All' && b.city !== cityFilter) return false;
      if (bandFilter !== 'All' && b.risk_band !== bandFilter) return false;
      return true;
    });
  }, [borrowers, cityFilter, bandFilter]);

  const currentAgent = agents.find((a) => a.name === agentName) || agents[0];
  const agentOrigin = myPos || (currentAgent ? [currentAgent.lat, currentAgent.lng] : [19.076, 72.8777]);

  // Nearest-first straight-line route for Field Agent
  const suggestedRoute = useMemo(() => {
    if (!isAgent || filteredBorrowers.length === 0) return [];
    const remaining = [...filteredBorrowers.filter((b) => b.status !== 'paid')];
    const path = [agentOrigin];
    let cur = agentOrigin;
    while (remaining.length > 0 && path.length < 10) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = distSq(cur, [remaining[i].lat, remaining[i].lng]);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      const next = remaining.splice(bestIdx, 1)[0];
      cur = [next.lat, next.lng];
      path.push(cur);
    }
    return path;
  }, [isAgent, filteredBorrowers, agentOrigin]);

  const center = isAgent
    ? agentOrigin
    : cityFilter === 'Pune'
      ? [18.5204, 73.8567]
      : [19.076, 72.8777];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            {isAgent ? 'My Field Route (Suggested Nearest-First Straight Lines)' : 'Live Operations Map'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {isAgent
              ? `Showing ${filteredBorrowers.length} assigned cases`
              : `Showing ${filteredBorrowers.length} borrower cases & ${agents.length} live agents`}
          </p>
        </div>

        {!isAgent && (
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="px-3 py-1.5 rounded-[8px] border border-[#E5E7EB] bg-white"
            >
              <option value="All">All Cities</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Pune">Pune</option>
            </select>
            <select
              value={bandFilter}
              onChange={(e) => setBandFilter(e.target.value)}
              className="px-3 py-1.5 rounded-[8px] border border-[#E5E7EB] bg-white"
            >
              <option value="All">All Risk Bands</option>
              <option value="Field visit">Field visit (70+)</option>
              <option value="Call">Call (40-69)</option>
              <option value="Digital">Digital (&lt;40)</option>
            </select>
          </div>
        )}
      </div>

      <Card className="overflow-hidden relative z-0 isolate">
        <div className="h-[520px] w-full relative z-0">
          <MapContainer center={center} zoom={11} className="h-full w-full">
            <MapResizer />
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Borrower Markers colored by risk */}
            {filteredBorrowers.map((b) => {
              const color = b.risk_score >= 70 ? '#DC2626' : b.risk_score >= 40 ? '#D97706' : '#059669';
              return (
                <CircleMarker
                  key={b.id}
                  center={[b.lat, b.lng]}
                  radius={7}
                  pathOptions={{ color, fillColor: color, fillOpacity: 0.85, weight: 2 }}
                >
                  <Popup>
                    <div className="space-y-1.5 text-xs min-w-[160px]">
                      <p className="font-bold text-[#0F172A]">{b.name} ({b.account_number})</p>
                      <p className="text-[#64748B]">{formatINR(b.overdue_amount)} · {b.days_past_due} DPD</p>
                      <div className="flex items-center justify-between pt-1">
                        <Badge variant={b.risk_score >= 70 ? 'danger' : b.risk_score >= 40 ? 'warning' : 'success'}>
                          Risk {b.risk_score}
                        </Badge>
                        <Button size="sm" onClick={() => onSelectCase(b.id)}>Open Case</Button>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}

            {/* Agent Markers */}
            {isAgent ? (
              <>
                <Marker position={agentOrigin}>
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold">{agentName} (You)</p>
                      <p className="text-[#64748B]">{myPos ? 'Browser GPS' : 'Sample location'}</p>
                    </div>
                  </Popup>
                </Marker>
                {suggestedRoute.length > 1 && (
                  <Polyline positions={suggestedRoute} pathOptions={{ color: '#4F46E5', dashArray: '6 6', weight: 3 }} />
                )}
              </>
            ) : (
              agents.map((a) => {
                const route = a.route && a.route.length > 0 ? a.route : [[a.lat, a.lng]];
                const pos = route[tick % route.length];
                return (
                  <Marker key={a.id} position={pos}>
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold">{a.name}</p>
                        <p className="text-[#64748B]">{a.city} · {a.workload} active cases</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })
            )}
          </MapContainer>
        </div>
      </Card>
    </div>
  );
}
