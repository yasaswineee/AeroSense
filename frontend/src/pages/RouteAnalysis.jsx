import React, { useState, useEffect } from 'react';
import { 
  Navigation, 
  ArrowRight, 
  ShieldCheck, 
  MapPin, 
  Clock, 
  AlertTriangle, 
  Sparkles, 
  RotateCcw, 
  LocateFixed, 
  CheckCircle2, 
  TrendingDown, 
  Layers, 
  Route as RouteIcon,
  ChevronDown,
  ChevronUp,
  History,
  Activity
} from 'lucide-react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import { requestExactLocation } from '../services/location';

// Helper component to auto-fit map view to route coordinates
function MapBoundsUpdater({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length >= 2) {
      try {
        map.fitBounds(bounds, { padding: [40, 40] });
      } catch (e) {
        // bounds fit fallback
      }
    }
  }, [bounds, map]);
  return null;
}

const PRESET_ROUTES = [
  { label: 'RGUKT: RK Valley → Kadapa', src: 'RGUKT RK Valley', dst: 'Kadapa' },
  { label: 'Hyderabad: Hitec City → Secunderabad', src: 'Hitec City, Hyderabad', dst: 'Secunderabad' },
  { label: 'Delhi: CP → Gurugram', src: 'Connaught Place, New Delhi', dst: 'Gurugram Cyber City' },
  { label: 'Bengaluru: MG Road → Whitefield', src: 'MG Road, Bengaluru', dst: 'Whitefield, Bengaluru' }
];

export default function RouteAnalysis() {
  const [source, setSource] = useState('RGUKT RK Valley');
  const [destination, setDestination] = useState('Kadapa');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const [routeResult, setRouteResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [showSegmentTable, setShowSegmentTable] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [locatingUser, setLocatingUser] = useState(false);

  // Fetch initial route on mount
  useEffect(() => {
    handleCalculateRoute();
    fetchRouteHistory();
  }, []);

  const fetchRouteHistory = async () => {
    try {
      const res = await api.get('/api/routes/history?limit=5');
      if (res.data && res.data.routes) {
        setHistoryList(res.data.routes);
      }
    } catch (e) {
      // History fetch silent fallback
    }
  };

  const handleCalculateRoute = async (srcOverride = null, dstOverride = null) => {
    const src = srcOverride || source;
    const dst = dstOverride || destination;
    if (!src.trim() || !dst.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await api.post('/api/routes/optimize', {
        source: src,
        destination: dst,
        save: true
      });

      if (res.data && res.data.routes && res.data.routes.length > 0) {
        setRouteResult(res.data);
        // Default select the recommended route
        const rec = res.data.routes.find(r => r.is_recommended) || res.data.routes[0];
        setSelectedRouteId(rec.route_id);
        fetchRouteHistory();
      } else {
        setError('No navigable routes found between these locations.');
      }
    } catch (err) {
      console.error('Route calculation error:', err);
      setError(err.response?.data?.detail || 'Unable to calculate routes. Please check connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleUseMyLocation = async () => {
    setLocatingUser(true);
    const res = await requestExactLocation();
    setLocatingUser(false);
    if (res.success && res.location) {
      const loc = res.location;
      setSource(loc.name);
    } else {
      setError(res.error || 'Could not acquire exact location from device.');
    }
  };

  const handleSwapLocations = () => {
    const temp = source;
    setSource(destination);
    setDestination(temp);
  };

  // Get AQI category styling
  const getCategoryBadge = (category) => {
    switch (category?.toLowerCase()) {
      case 'good':
        return 'bg-emerald-950/80 text-emerald-400 border-emerald-800';
      case 'satisfactory':
        return 'bg-teal-950/80 text-teal-400 border-teal-800';
      case 'moderate':
        return 'bg-amber-950/80 text-amber-400 border-amber-800';
      case 'poor':
        return 'bg-orange-950/80 text-orange-400 border-orange-800';
      case 'very poor':
        return 'bg-rose-950/80 text-rose-400 border-rose-800';
      default:
        return 'bg-purple-950/80 text-purple-400 border-purple-800';
    }
  };

  const getAQIColor = (aqi) => {
    if (aqi <= 50) return '#10b981';
    if (aqi <= 100) return '#14b8a6';
    if (aqi <= 200) return '#f59e0b';
    if (aqi <= 300) return '#f97316';
    if (aqi <= 400) return '#ef4444';
    return '#8b5cf6';
  };

  // Calculate map center and bounds
  const mapCenter = routeResult?.source_coords || [28.6139, 77.2090];
  const allCoordinates = routeResult?.routes?.flatMap(r => r.coordinates) || [];
  const mapBounds = allCoordinates.length > 0 
    ? [routeResult.source_coords, routeResult.dest_coords, ...allCoordinates]
    : [mapCenter];

  const activeRoute = routeResult?.routes?.find(r => r.route_id === selectedRouteId) || routeResult?.routes?.[0];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="border-b border-slate-800 pb-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-100 tracking-tight flex items-center space-x-2">
            <Navigation className="w-5 h-5 text-emerald-500" />
            <span>Pollution-Aware Route Optimization & Exposure Analysis</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Dynamic road routing with OpenStreetMap (OSRM) and segment-level Pollution Exposure Scoring
          </p>
        </div>

        {historyList.length > 0 && (
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="text-xs px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 flex items-center space-x-1.5 self-start md:self-auto transition-colors"
          >
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span>{showHistory ? 'Hide Saved Routes' : `Saved Routes (${historyList.length})`}</span>
          </button>
        )}
      </div>

      {/* Route History Drawer (if open) */}
      {showHistory && historyList.length > 0 && (
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-200 flex items-center space-x-2">
              <History className="w-3.5 h-3.5 text-emerald-500" />
              <span>Recently Evaluated Routes (MongoDB Atlas)</span>
            </h3>
            <span className="text-[10px] text-slate-500">Auto-saved in `routes` collection</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {historyList.map((h, i) => (
              <div 
                key={i}
                onClick={() => {
                  setSource(h.source);
                  setDestination(h.destination);
                  handleCalculateRoute(h.source, h.destination);
                  setShowHistory(false);
                }}
                className="p-2.5 bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 rounded cursor-pointer transition-colors text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span className="truncate max-w-[140px]">{h.source}</span>
                  <ArrowRight className="w-3 h-3 text-slate-500 mx-1 shrink-0" />
                  <span className="truncate max-w-[140px] text-emerald-400">{h.destination}</span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/60">
                  <span>Dist: {h.distance}</span>
                  <span>Avg AQI: <strong className="text-amber-400">{h.avg_aqi}</strong></span>
                  <span className="text-emerald-400 font-bold">{h.exposure_score} pts</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Route Query Inputs Card */}
      <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 sm:p-5 shadow-lg shadow-black/30">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Origin */}
          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                <span>Origin / Source</span>
              </label>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locatingUser}
                className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center space-x-1 transition-colors disabled:opacity-50"
              >
                <LocateFixed className="w-3 h-3" />
                <span>{locatingUser ? 'Locating...' : 'Use My GPS'}</span>
              </button>
            </div>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g. Connaught Place, New Delhi"
              className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 placeholder-slate-600"
            />
          </div>

          {/* Swap Button */}
          <div className="md:col-span-1 flex justify-center pb-1">
            <button
              type="button"
              onClick={handleSwapLocations}
              title="Swap Origin and Destination"
              className="p-2 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Destination */}
          <div className="md:col-span-4 space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              <span>Destination</span>
            </label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Gurugram Cyber City"
              className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 placeholder-slate-600"
            />
          </div>

          {/* Submit Button */}
          <div className="md:col-span-2">
            <button
              onClick={() => handleCalculateRoute()}
              disabled={loading}
              className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800/50 text-white text-xs font-semibold rounded transition-colors flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-950/40"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Routing...</span>
                </>
              ) : (
                <>
                  <span>Optimize Route</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Preset Route Shortcuts */}
        <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Quick Presets:</span>
          {PRESET_ROUTES.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSource(p.src);
                setDestination(p.dst);
                handleCalculateRoute(p.src, p.dst);
              }}
              className="text-[11px] px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-emerald-400 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 p-2.5 bg-rose-950/50 border border-rose-800/80 rounded text-xs text-rose-300 flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Optimization Recommendation Banner */}
      {routeResult && (
        <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-emerald-900/60 border border-emerald-700/60 rounded-lg text-emerald-400 shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-emerald-200">
                  Optimal Pollution-Minimized Route Identified
                </h3>
                {routeResult.exposure_reduction_pct > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500 text-slate-950">
                    -{routeResult.exposure_reduction_pct}% Inhalation
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-300/80 mt-1 leading-relaxed">
                {routeResult.summary}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 bg-slate-900/80 border border-emerald-900/80 px-3 py-2 rounded">
            <span className="text-[10px] text-slate-400 block">Reduction in Exposure</span>
            <span className="text-base font-extrabold text-emerald-400 flex items-center justify-end space-x-1">
              <TrendingDown className="w-4 h-4" />
              <span>{routeResult.exposure_reduction_pct}%</span>
            </span>
          </div>
        </div>
      )}

      {/* Main Interactive Map & Alternative Route Cards */}
      {routeResult && routeResult.routes && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Leaflet Map (Left Column: 7 Cols) */}
          <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex flex-col space-y-2">
            <div className="flex items-center justify-between px-2 pt-1">
              <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
                <RouteIcon className="w-3.5 h-3.5 text-emerald-500" />
                <span>Dynamic Spatial Route Paths</span>
              </span>
              <div className="flex items-center space-x-3 text-[11px] text-slate-400">
                <span className="flex items-center space-x-1">
                  <span className="w-3 h-1 bg-emerald-500 rounded inline-block"></span>
                  <span className="text-emerald-400 font-semibold">Recommended</span>
                </span>
                <span className="flex items-center space-x-1">
                  <span className="w-3 h-1 bg-rose-500 rounded inline-block"></span>
                  <span className="text-rose-400 font-semibold">Alternative</span>
                </span>
              </div>
            </div>

            <div className="relative h-[440px] rounded-lg overflow-hidden border border-slate-800">
              <MapContainer 
                center={mapCenter} 
                zoom={11} 
                style={{ height: '100%', width: '100%', backgroundColor: '#0f172a' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <MapBoundsUpdater bounds={mapBounds} />

                {/* Origin Marker */}
                {routeResult.source_coords && (
                  <CircleMarker
                    center={routeResult.source_coords}
                    radius={9}
                    pathOptions={{ fillColor: '#10b981', fillOpacity: 0.95, color: '#ffffff', weight: 2 }}
                  >
                    <Popup>
                      <div className="p-1 text-slate-900 text-xs">
                        <strong className="block font-bold">Origin</strong>
                        {routeResult.source}
                      </div>
                    </Popup>
                    <Tooltip permanent direction="top" offset={[0, -10]}>
                      Origin: {routeResult.source.split(',')[0]}
                    </Tooltip>
                  </CircleMarker>
                )}

                {/* Destination Marker */}
                {routeResult.dest_coords && (
                  <CircleMarker
                    center={routeResult.dest_coords}
                    radius={9}
                    pathOptions={{ fillColor: '#ef4444', fillOpacity: 0.95, color: '#ffffff', weight: 2 }}
                  >
                    <Popup>
                      <div className="p-1 text-slate-900 text-xs">
                        <strong className="block font-bold">Destination</strong>
                        {routeResult.destination}
                      </div>
                    </Popup>
                    <Tooltip permanent direction="top" offset={[0, -10]}>
                      Destination: {routeResult.destination.split(',')[0]}
                    </Tooltip>
                  </CircleMarker>
                )}

                {/* Draw Route Polylines */}
                {routeResult.routes.map((r) => {
                  const isSelected = r.route_id === selectedRouteId;
                  const isRec = r.is_recommended;
                  const color = isRec ? '#10b981' : '#f43f5e';
                  const weight = isSelected ? 6 : 4;
                  const opacity = isSelected ? 0.95 : 0.6;

                  return (
                    <React.Fragment key={r.route_id}>
                      <Polyline
                        positions={r.coordinates}
                        pathOptions={{
                          color: color,
                          weight: weight,
                          opacity: opacity,
                          dashArray: isRec ? null : '6, 6'
                        }}
                        eventHandlers={{
                          click: () => setSelectedRouteId(r.route_id)
                        }}
                      >
                        <Tooltip sticky>
                          <div className="text-xs p-1">
                            <strong>{r.name}</strong><br />
                            Dist: {r.distance_km} km | Time: {r.duration_min} min<br />
                            Exposure Score: {r.exposure_score}
                          </div>
                        </Tooltip>
                      </Polyline>

                      {/* Waypoint segment markers along selected route */}
                      {isSelected && r.segments.map((seg) => (
                        <CircleMarker
                          key={seg.segment_order}
                          center={[seg.mid_lat, seg.mid_lon]}
                          radius={6}
                          pathOptions={{
                            fillColor: getAQIColor(seg.predicted_aqi),
                            fillOpacity: 0.9,
                            color: '#ffffff',
                            weight: 1.5
                          }}
                        >
                          <Popup>
                            <div className="text-xs p-1 text-slate-900">
                              <strong className="block font-bold">{seg.name}</strong>
                              <span>Distance: {seg.distance_km} km ({seg.duration_min} mins)</span><br />
                              <span>Predicted AQI: <strong>{seg.predicted_aqi} ({seg.aqi_category})</strong></span><br />
                              <span>Segment Exposure: <strong>{seg.exposure_score}</strong></span>
                            </div>
                          </Popup>
                        </CircleMarker>
                      ))}
                    </React.Fragment>
                  );
                })}
              </MapContainer>
            </div>
            <p className="text-[11px] text-slate-500 italic px-2">
              Tip: Click on any route line or segment node on the map to inspect localized air quality exposure.
            </p>
          </div>

          {/* Comparative Route Cards (Right Column: 5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span>Alternative Paths Evaluated</span>
              <span className="text-[11px] font-normal text-slate-500">{routeResult.routes.length} options</span>
            </h2>

            <div className="space-y-3">
              {routeResult.routes.map((route) => {
                const isSelected = route.route_id === selectedRouteId;
                const isRec = route.is_recommended;

                return (
                  <div
                    key={route.route_id}
                    onClick={() => setSelectedRouteId(route.route_id)}
                    className={`p-4 rounded-lg border cursor-pointer transition-all ${
                      isSelected
                        ? isRec 
                          ? 'bg-slate-950 border-emerald-500/80 shadow-lg shadow-emerald-950/40 ring-1 ring-emerald-500/30' 
                          : 'bg-slate-950 border-rose-500/80 shadow-lg shadow-rose-950/40 ring-1 ring-rose-500/30'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-sm font-bold text-slate-100">{route.name}</h3>
                          {isSelected && (
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                          )}
                        </div>
                        <span className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isRec 
                            ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800' 
                            : 'bg-rose-950/80 text-rose-400 border-rose-800'
                        }`}>
                          {route.badge_label}
                        </span>
                      </div>

                      {isRec && (
                        <div className="p-1.5 bg-emerald-950 rounded border border-emerald-800 text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      )}
                    </div>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-3 gap-2.5 my-3.5">
                      <div className="p-2 bg-slate-900 rounded border border-slate-800/80">
                        <span className="text-[10px] text-slate-400 block mb-0.5 flex items-center space-x-1">
                          <RouteIcon className="w-2.5 h-2.5 text-slate-500" />
                          <span>Distance</span>
                        </span>
                        <span className="text-xs font-bold text-slate-100">{route.distance_km} km</span>
                      </div>

                      <div className="p-2 bg-slate-900 rounded border border-slate-800/80">
                        <span className="text-[10px] text-slate-400 block mb-0.5 flex items-center space-x-1">
                          <Clock className="w-2.5 h-2.5 text-slate-500" />
                          <span>Duration</span>
                        </span>
                        <span className="text-xs font-bold text-slate-100">{route.duration_min} min</span>
                      </div>

                      <div className="p-2 bg-slate-900 rounded border border-slate-800/80">
                        <span className="text-[10px] text-slate-400 block mb-0.5 flex items-center space-x-1">
                          <Activity className="w-2.5 h-2.5 text-slate-500" />
                          <span>Avg AQI</span>
                        </span>
                        <span className="text-xs font-bold" style={{ color: getAQIColor(route.avg_aqi) }}>
                          {route.avg_aqi}
                        </span>
                      </div>
                    </div>

                    {/* Exposure Score Bar */}
                    <div className="pt-2.5 border-t border-slate-800/70 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Pollution Exposure Score</span>
                        <span className="text-sm font-extrabold text-slate-100">
                          {route.exposure_score} <span className="text-[10px] font-normal text-slate-400">pts</span>
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Exposure Index</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getCategoryBadge(route.aqi_category)}`}>
                          {route.normalized_index} / 100 ({route.aqi_category})
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Segment Breakdown Table (Page 6 ER Diagram: ROUTE_SEGMENTS) */}
      {activeRoute && (
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <Layers className="w-4 h-4 text-emerald-500" />
                <span>Segment-Level Exposure Breakdown: {activeRoute.name}</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Displays segment-by-segment distance, duration, localized predicted AQI, and cumulative inhalation score
              </p>
            </div>

            <button
              onClick={() => setShowSegmentTable(!showSegmentTable)}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1"
            >
              <span>{showSegmentTable ? 'Collapse Table' : 'Expand Table'}</span>
              {showSegmentTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showSegmentTable && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                    <th className="pb-2.5">#</th>
                    <th className="pb-2.5">Segment / Road Waypoint</th>
                    <th className="pb-2.5">Distance</th>
                    <th className="pb-2.5">Travel Time</th>
                    <th className="pb-2.5">Segment AQI</th>
                    <th className="pb-2.5">CPCB Category</th>
                    <th className="pb-2.5 text-right">Segment Exposure Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {activeRoute.segments.map((seg) => (
                    <tr key={seg.segment_order} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-2.5 font-bold text-slate-400">{seg.segment_order}</td>
                      <td className="py-2.5 font-medium text-slate-200">{seg.name}</td>
                      <td className="py-2.5">{seg.distance_km} km</td>
                      <td className="py-2.5">{seg.duration_min} min</td>
                      <td className="py-2.5 font-bold" style={{ color: getAQIColor(seg.predicted_aqi) }}>
                        {seg.predicted_aqi}
                      </td>
                      <td className="py-2.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${getCategoryBadge(seg.aqi_category)}`}>
                          {seg.aqi_category}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-bold text-emerald-400">
                        {seg.exposure_score}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-800 font-bold text-slate-100 text-xs">
                    <td colSpan="2" className="pt-3">Total Route Accumulation</td>
                    <td className="pt-3">{activeRoute.distance_km} km</td>
                    <td className="pt-3">{activeRoute.duration_min} mins</td>
                    <td className="pt-3" style={{ color: getAQIColor(activeRoute.avg_aqi) }}>
                      {activeRoute.avg_aqi} (avg)
                    </td>
                    <td className="pt-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] border ${getCategoryBadge(activeRoute.aqi_category)}`}>
                        {activeRoute.aqi_category}
                      </span>
                    </td>
                    <td className="pt-3 text-right text-emerald-400 text-sm">
                      {activeRoute.exposure_score} pts
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
