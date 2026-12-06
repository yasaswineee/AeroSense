import React, { useState, useEffect } from 'react';
import { 
  MapContainer, 
  TileLayer, 
  CircleMarker, 
  Rectangle, 
  Popup, 
  Tooltip, 
  useMap, 
  useMapEvents 
} from 'react-leaflet';
import { 
  Map as MapIcon, 
  Search, 
  Layers, 
  Compass, 
  LocateFixed, 
  Crosshair, 
  Sparkles, 
  AlertCircle, 
  Activity, 
  Info, 
  ChevronRight,
  Sliders,
  CheckCircle2
} from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import { getStoredLocation, saveStoredLocation, requestExactLocation } from '../services/location';

// Fast Indian Hub Shortcuts
const QUICK_HUBS = [
  { label: 'RGUKT / Kadapa', query: 'RGUKT RK Valley, Kadapa', lat: 14.3333, lon: 78.5333 },
  { label: 'Hyderabad', query: 'Hyderabad', lat: 17.3850, lon: 78.4867 },
  { label: 'Delhi NCR', query: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  { label: 'Bengaluru', query: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { label: 'Mumbai', query: 'Mumbai', lat: 19.0760, lon: 72.8777 }
];

// Map Event Listener for Click-to-Interpolate
function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    }
  });
  return null;
}

// Controller to smoothly pan/zoom map when location changes
function MapViewUpdater({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && center.length === 2) {
      map.flyTo(center, zoom || 11, { duration: 1.2 });
    }
  }, [center, zoom, map]);
  return null;
}

export default function PollutionMap() {
  const storedLoc = getStoredLocation();
  const [searchQuery, setSearchQuery] = useState(storedLoc ? storedLoc.name : 'RGUKT RK Valley, Kadapa');
  const [currentCityName, setCurrentCityName] = useState(storedLoc ? storedLoc.name : 'RGUKT RK Valley, Kadapa');
  const [mapCenter, setMapCenter] = useState(storedLoc ? [storedLoc.lat, storedLoc.lon] : [14.3333, 78.5333]);
  const [mapZoom, setMapZoom] = useState(11);
  
  const [loading, setLoading] = useState(false);
  const [interpolating, setInterpolating] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [error, setError] = useState(null);

  const [stations, setStations] = useState([]);
  const [surfaceGrid, setSurfaceGrid] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [idwPower, setIdwPower] = useState(2.0);

  // Clicked Point IDW Result
  const [clickedCoord, setClickedCoord] = useState(null);
  const [idwResult, setIdwResult] = useState(null);

  // Initial Load
  useEffect(() => {
    loadSpatialData(mapCenter[0], mapCenter[1], currentCityName);

    const handleGlobalLocationChange = (e) => {
      const loc = e.detail;
      if (loc) {
        setSearchQuery(loc.name);
        setCurrentCityName(loc.name);
        setMapCenter([loc.lat, loc.lon]);
        setMapZoom(12);
        setClickedCoord(null);
        setIdwResult(null);
        loadSpatialData(loc.lat, loc.lon, loc.name);
      }
    };
    window.addEventListener('aerosense_location_updated', handleGlobalLocationChange);
    return () => window.removeEventListener('aerosense_location_updated', handleGlobalLocationChange);
  }, []);

  const loadSpatialData = async (lat, lon, name) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/environmental/spatial/stations?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&include_surface=true`);
      if (res.data) {
        setStations(res.data.stations || []);
        setSurfaceGrid(res.data.surface_grid || []);
        
        // Auto-run IDW interpolation near the center as initial demo point
        runInterpolation(lat + 0.015, lon - 0.015, name, res.data.stations);
      }
    } catch (err) {
      console.error('Failed to load spatial data:', err);
      setError('Could not load monitoring stations for this area. Please check connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/environmental/spatial/search?query=${encodeURIComponent(searchQuery.trim())}`);
      if (res.data && res.data.lat && res.data.lon) {
        const { lat, lon, name } = res.data;
        setCurrentCityName(name);
        setMapCenter([lat, lon]);
        setMapZoom(11);
        setClickedCoord(null);
        setIdwResult(null);
        await loadSpatialData(lat, lon, name);
      } else {
        setError(`Could not find coordinates for "${searchQuery}". Try a major city or district name.`);
      }
    } catch (err) {
      console.error('Search error:', err);
      setError('Search service unavailable. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectQuickHub = (hub) => {
    setSearchQuery(hub.query);
    setCurrentCityName(hub.query);
    setMapCenter([hub.lat, hub.lon]);
    setMapZoom(11);
    setClickedCoord(null);
    setIdwResult(null);
    loadSpatialData(hub.lat, hub.lon, hub.query);
  };

  const handleUseMyLocation = async () => {
    setLocatingUser(true);
    const res = await requestExactLocation();
    setLocatingUser(false);
    if (res.success && res.location) {
      const loc = res.location;
      setSearchQuery(loc.name);
      setCurrentCityName(loc.name);
      setMapCenter([loc.lat, loc.lon]);
      setMapZoom(12);
      setClickedCoord(null);
      setIdwResult(null);
      await loadSpatialData(loc.lat, loc.lon, loc.name);
    } else {
      setError(res.error || 'Could not acquire exact location from device.');
    }
  };

  const runInterpolation = async (lat, lon, locName = currentCityName, existingStations = null) => {
    setClickedCoord([lat, lon]);
    setInterpolating(true);
    try {
      const res = await api.post('/api/environmental/spatial/interpolate', {
        target_lat: lat,
        target_lon: lon,
        location_name: locName,
        power: idwPower
      });
      if (res.data) {
        setIdwResult(res.data);
      }
    } catch (err) {
      console.error('Interpolation error:', err);
    } finally {
      setInterpolating(false);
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

  const getCategoryBadge = (category) => {
    switch (category?.toLowerCase()) {
      case 'good':
        return 'bg-emerald-950 text-emerald-400 border-emerald-800';
      case 'satisfactory':
        return 'bg-teal-950 text-teal-400 border-teal-800';
      case 'moderate':
        return 'bg-amber-950 text-amber-400 border-amber-800';
      case 'poor':
        return 'bg-orange-950 text-orange-400 border-orange-800';
      case 'very poor':
        return 'bg-rose-950 text-rose-400 border-rose-800';
      default:
        return 'bg-purple-950 text-purple-400 border-purple-800';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="border-b border-slate-800 pb-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-100 tracking-tight flex items-center space-x-2">
            <MapIcon className="w-5 h-5 text-emerald-500" />
            <span>Spatial Air Quality Analysis (Inverse Distance Weighting - IDW)</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Interpolates continuous air quality patterns between sparse physical monitoring stations
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <button
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`px-3 py-1.5 rounded border flex items-center space-x-1.5 transition-colors ${
              showHeatmap
                ? 'bg-emerald-950 text-emerald-400 border-emerald-700/80'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showHeatmap ? 'IDW Heatmap Active' : 'Heatmap Hidden'}</span>
          </button>
        </div>
      </div>

      {/* Search Bar Across Any Part of India */}
      <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3 shadow-md">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any Indian city, district, or town (e.g. Hyderabad, Kadapa, RGUKT, Mumbai, Delhi)..."
              className="w-full bg-slate-900 border border-slate-800 rounded pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 placeholder-slate-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white text-xs font-semibold rounded flex items-center space-x-1.5 transition-colors shrink-0 shadow-md"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? 'Searching...' : 'Explore City'}</span>
            </button>

            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locatingUser}
              className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-medium rounded flex items-center space-x-1.5 transition-colors shrink-0"
              title="Use Current Device GPS"
            >
              <LocateFixed className="w-3.5 h-3.5 text-emerald-400" />
              <span>{locatingUser ? 'Locating...' : 'My Location'}</span>
            </button>
          </div>
        </form>

        {/* Quick Regional Hub Shortcuts */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mr-1">Quick Cities:</span>
          {QUICK_HUBS.map((hub, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectQuickHub(hub)}
              className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                currentCityName.toLowerCase().includes(hub.query.toLowerCase())
                  ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800 font-bold'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
              }`}
            >
              {hub.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/60 border border-rose-800 rounded text-xs text-rose-300 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Interactive Map & Spatial Analysis View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Leaflet Map (Left Column: 8 Cols) */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex flex-col space-y-2">
          <div className="flex items-center justify-between px-2 pt-1 text-xs">
            <div className="flex items-center space-x-2">
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-bold text-slate-200">
                Region: <span className="text-emerald-400">{currentCityName.split(',')[0]}</span>
              </span>
              <span className="text-slate-500 text-[11px]">({stations.length} active stations)</span>
            </div>
            <span className="text-[11px] text-amber-400 font-mono hidden sm:inline">
              🖱️ Click anywhere on map to calculate IDW interpolation
            </span>
          </div>

          <div className="relative h-[480px] rounded-lg overflow-hidden border border-slate-800">
            <MapContainer 
              center={mapCenter} 
              zoom={mapZoom} 
              style={{ height: '100%', width: '100%', backgroundColor: '#0f172a' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <MapViewUpdater center={mapCenter} zoom={mapZoom} />
              <MapClickHandler onMapClick={runInterpolation} />

              {/* IDW Continuous Spatial Surface Grid Layer */}
              {showHeatmap && surfaceGrid.map((cell, idx) => (
                <Rectangle
                  key={`cell_${idx}`}
                  bounds={cell.bounds}
                  pathOptions={{
                    fillColor: cell.color,
                    fillOpacity: 0.28,
                    stroke: false
                  }}
                >
                  <Tooltip sticky>
                    <div className="text-[11px] p-0.5">
                      <strong>IDW Surface Estimate:</strong> {cell.aqi} ({cell.category})
                    </div>
                  </Tooltip>
                </Rectangle>
              ))}

              {/* Physical Monitoring Stations Layer */}
              {stations.map((st) => (
                <CircleMarker
                  key={st.id}
                  center={[st.lat, st.lon]}
                  radius={11}
                  pathOptions={{
                    fillColor: getAQIColor(st.base_aqi),
                    fillOpacity: 0.95,
                    color: '#ffffff',
                    weight: 2
                  }}
                >
                  <Popup>
                    <div className="p-1 text-slate-900 text-xs">
                      <strong className="block font-bold text-sm text-slate-900">{st.name}</strong>
                      <span className="inline-block mt-1 font-semibold">
                        AQI: <strong style={{ color: getAQIColor(st.base_aqi) }}>{st.base_aqi}</strong>
                      </span>
                      <div className="mt-1 text-[11px] space-y-0.5 text-slate-700">
                        <div>PM2.5: <strong>{st.pm25} µg/m³</strong></div>
                        <div>PM10: <strong>{st.pm10} µg/m³</strong></div>
                        <div>NO2: <strong>{st.no2} µg/m³</strong></div>
                      </div>
                    </div>
                  </Popup>
                  <Tooltip permanent direction="bottom" offset={[0, 10]}>
                    <span className="text-[10px] font-bold">{st.base_aqi}</span>
                  </Tooltip>
                </CircleMarker>
              ))}

              {/* User Clicked Arbitrary Interpolation Target Pin */}
              {clickedCoord && (
                <CircleMarker
                  center={clickedCoord}
                  radius={10}
                  pathOptions={{
                    fillColor: '#ffffff',
                    fillOpacity: 1.0,
                    color: '#059669',
                    weight: 3
                  }}
                >
                  <Popup>
                    <div className="p-1 text-slate-900 text-xs">
                      <strong>Target Inspection Point</strong><br />
                      Lat: {clickedCoord[0].toFixed(4)}<br />
                      Lon: {clickedCoord[1].toFixed(4)}
                    </div>
                  </Popup>
                </CircleMarker>
              )}
            </MapContainer>

            {/* Map Scale Legend */}
            <div className="absolute bottom-4 right-4 bg-slate-950/90 backdrop-blur border border-slate-800 rounded p-2.5 text-[10px] text-slate-300 z-[1000] shadow-xl space-y-1">
              <span className="font-bold text-slate-200 block mb-1">CPCB AQI Scale</span>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span><span>0-50 Good</span></span>
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-teal-500"></span><span>51-100 Satisfactory</span></span>
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span><span>101-200 Moderate</span></span>
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span><span>201-300 Poor</span></span>
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span><span>301-400 Very Poor</span></span>
                <span className="flex items-center space-x-1.5"><span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span><span>400+ Severe</span></span>
              </div>
            </div>
          </div>
        </div>

        {/* IDW Spatial Calculation Inspection Panel (Right Column: 4 Cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
              <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>IDW Interpolation Engine</span>
              </h2>
              {interpolating ? (
                <span className="text-[10px] text-emerald-400 animate-pulse font-mono">Computing...</span>
              ) : (
                <span className="text-[10px] text-slate-500 font-mono">Live GIS Math</span>
              )}
            </div>

            {idwResult ? (
              <div className="space-y-3.5">
                {/* Result Hero Card */}
                <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Estimated AQI at Click</span>
                    <div className="flex items-baseline space-x-2 mt-0.5">
                      <span className="text-2xl font-black" style={{ color: idwResult.color }}>
                        {idwResult.estimated_aqi}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getCategoryBadge(idwResult.category)}`}>
                        {idwResult.category}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono block mt-1">
                      {clickedCoord?.[0].toFixed(4)}, {clickedCoord?.[1].toFixed(4)}
                    </span>
                  </div>

                  <div className="text-right text-[11px] text-slate-400 space-y-0.5 pl-2 border-l border-slate-800">
                    <div>PM2.5: <strong className="text-slate-200">{idwResult.interpolated_pollutants.pm25} µg/m³</strong></div>
                    <div>PM10: <strong className="text-slate-200">{idwResult.interpolated_pollutants.pm10} µg/m³</strong></div>
                    <div>NO2: <strong className="text-slate-200">{idwResult.interpolated_pollutants.no2} µg/m³</strong></div>
                  </div>
                </div>

                {/* Mathematical Weight Contribution Breakdown */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-slate-300 block flex items-center justify-between">
                    <span>Contributing Sensor Weights:</span>
                    <span className="text-[10px] text-slate-500 font-normal">w_i = 1 / d_i²</span>
                  </span>

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {idwResult.contributions.map((st, i) => (
                      <div key={i} className="p-2 rounded bg-slate-900/70 border border-slate-800/80 text-xs space-y-1">
                        <div className="flex items-center justify-between font-semibold">
                          <span className="text-slate-200 truncate max-w-[160px]">{st.station_name}</span>
                          <span className="text-emerald-400 font-mono text-[11px] font-bold">{st.weight_pct}%</span>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                          <div 
                            className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" 
                            style={{ width: `${st.weight_pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>Dist: {st.distance_km} km</span>
                          <span>Recorded AQI: <strong className="text-amber-400">{st.station_aqi}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Power parameter adjust */}
                <div className="pt-2 border-t border-slate-800 text-[11px] flex items-center justify-between text-slate-400">
                  <span>Power Parameter (p):</span>
                  <span className="font-mono text-emerald-400 font-bold">p = 2.0 (Inverse Square)</span>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <Crosshair className="w-6 h-6 mx-auto text-slate-600 animate-pulse" />
                <p>Click anywhere on the map to run the IDW mathematical estimation for that coordinate.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
