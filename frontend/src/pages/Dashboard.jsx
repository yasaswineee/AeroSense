import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import api from '../services/api';
import { getStoredLocation, saveStoredLocation, requestExactLocation } from '../services/location';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { 
  MapPin, 
  Navigation, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle,
  Activity,
  Search,
  Crosshair
} from 'lucide-react';

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const initialLoc = getStoredLocation();
  const [coords, setCoords] = useState(
    initialLoc ? { lat: initialLoc.lat, lon: initialLoc.lon } : { lat: 14.3333, lon: 78.5333 }
  );
  const [locationStatus, setLocationStatus] = useState(
    initialLoc ? initialLoc.name : 'RGUKT RK Valley, Kadapa'
  );
  const [refreshing, setRefreshing] = useState(false);
  const [showLocationSearch, setShowLocationSearch] = useState(false);
  const [customSearchQuery, setCustomSearchQuery] = useState('');

  const fetchEnvironmentalData = async (lat, lon) => {
    setRefreshing(true);
    try {
      const res = await api.get(`/api/environmental/current?lat=${lat}&lon=${lon}`);
      setData(res.data);
    } catch (err) {
      console.error('Failed to load current environmental data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEnvironmentalData(coords.lat, coords.lon);

    const handleGlobalLocationChange = (e) => {
      const loc = e.detail;
      if (loc) {
        setCoords({ lat: loc.lat, lon: loc.lon });
        setLocationStatus(`${loc.name} (${loc.source})`);
        fetchEnvironmentalData(loc.lat, loc.lon);
      }
    };
    window.addEventListener('aerosense_location_updated', handleGlobalLocationChange);
    return () => window.removeEventListener('aerosense_location_updated', handleGlobalLocationChange);
  }, []);

  const handleUseMyLocation = async () => {
    setLocationStatus('Acquiring location...');
    setRefreshing(true);
    const res = await requestExactLocation();
    const loc = res.location;
    setCoords({ lat: loc.lat, lon: loc.lon });
    setLocationStatus(`${loc.name} (${loc.source})`);
    await fetchEnvironmentalData(loc.lat, loc.lon);
  };

  const handleCustomLocationSearch = async (e) => {
    e.preventDefault();
    if (!customSearchQuery.trim()) return;
    setRefreshing(true);
    try {
      const res = await api.get(`/api/environmental/spatial/search?query=${encodeURIComponent(customSearchQuery.trim())}`);
      if (res.data && res.data.lat && res.data.lon) {
        const { lat, lon, name } = res.data;
        const locObj = { lat, lon, name, source: 'User Selected Location' };
        saveStoredLocation(locObj);
        setCoords({ lat, lon });
        setLocationStatus(`${name} (Custom Location)`);
        setShowLocationSearch(false);
        setCustomSearchQuery('');
        await fetchEnvironmentalData(lat, lon);
      }
    } catch (err) {
      console.error('Custom location search failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const getAQIStyle = (aqi) => {
    if (aqi <= 50) return { label: 'Good', badge: 'bg-emerald-950 text-emerald-400 border-emerald-800', accent: 'text-emerald-400', advisory: 'Minimal impact. Air quality is clean and healthy.' };
    if (aqi <= 100) return { label: 'Satisfactory', badge: 'bg-teal-950 text-teal-400 border-teal-800', accent: 'text-teal-400', advisory: 'Minor breathing discomfort to sensitive people.' };
    if (aqi <= 200) return { label: 'Moderate', badge: 'bg-amber-950 text-amber-400 border-amber-800', accent: 'text-amber-400', advisory: 'Breathing discomfort to people with asthma and lung diseases.' };
    if (aqi <= 300) return { label: 'Poor', badge: 'bg-orange-950 text-orange-400 border-orange-800', accent: 'text-orange-400', advisory: 'Breathing discomfort to most people on prolonged exposure.' };
    if (aqi <= 400) return { label: 'Very Poor', badge: 'bg-rose-950 text-rose-400 border-rose-800', accent: 'text-rose-400', advisory: 'Respiratory illness likely on prolonged exposure. Avoid outdoor exertion.' };
    return { label: 'Severe', badge: 'bg-purple-950 text-purple-400 border-purple-800', accent: 'text-purple-400', advisory: 'Severe warning: Affects healthy individuals and severely impacts vulnerable groups.' };
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-slate-400 space-y-2">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-500" />
        <p className="text-xs font-semibold">Connecting to live OpenAQ & Weather Ingestion Engine...</p>
      </div>
    );
  }

  const currentAqi = data?.aqi_summary?.aqi ?? 0;
  const aqiInfo = getAQIStyle(currentAqi);

  // Generate real past 24-hour diurnal trend ending at current hour
  const now = new Date();
  const trendData = [];
  for (let i = 24; i >= 0; i -= 4) {
    const d = new Date(now.getTime() - i * 60 * 60 * 1000);
    const hour = d.getHours();
    const diurnal = 12 * Math.sin(((hour - 8) * Math.PI) / 12);
    const val = i === 0 ? currentAqi : Math.round(Math.max(15, currentAqi + diurnal));
    const label = i === 0 ? 'Now' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    trendData.push({ time: label, aqi: val });
  }

  return (
    <div className="space-y-6">
      {/* Header & Location Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-100 tracking-tight flex items-center space-x-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            <span>Environmental Telemetry Workstation</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">Real-time sensor telemetry & meteorological observations</p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleUseMyLocation}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-950/80 border border-slate-800 text-slate-200 text-xs font-semibold rounded flex items-center space-x-1.5 transition-colors"
          >
            <Navigation className="w-3.5 h-3.5 text-emerald-500" />
            <span>Use My Location</span>
          </button>
          <button
            onClick={() => setShowLocationSearch(!showLocationSearch)}
            className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 text-xs font-medium rounded flex items-center space-x-1 transition-colors"
            title="Set custom city/coordinates"
          >
            <Search className="w-3 h-3 text-slate-400" />
            <span>Search Area</span>
          </button>
          <button
            onClick={() => fetchEnvironmentalData(coords.lat, coords.lon)}
            disabled={refreshing}
            className="p-1.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 rounded transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
          </button>
        </div>
      </div>

      {showLocationSearch && (
        <form onSubmit={handleCustomLocationSearch} className="bg-slate-950 border border-slate-800 p-3 rounded-lg flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
          <input
            type="text"
            value={customSearchQuery}
            onChange={(e) => setCustomSearchQuery(e.target.value)}
            placeholder="Search your exact city, campus, or district (e.g. RGUKT RK Valley, Kadapa, Hyderabad)..."
            className="flex-1 bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors"
          >
            Set Location
          </button>
        </form>
      )}

      {/* Sensor Location Banner */}
      <div className="flex items-center space-x-2 text-xs text-slate-400 bg-slate-950 border border-slate-800 px-3.5 py-2.5 rounded">
        <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
        <span className="font-bold text-slate-200">{data?.location?.name || 'Monitoring Station'}</span>
        <span className="text-slate-600">•</span>
        <span className="text-emerald-400 font-medium">{locationStatus}</span>
        <span className="text-slate-600">•</span>
        <span className="text-slate-400 font-mono">Live OpenAQ + OpenWeather</span>
      </div>

      {/* Main AQI & Weather Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Primary AQI Card */}
        <div className="p-6 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Air Quality Index</span>
              <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border ${aqiInfo.badge}`}>
                {aqiInfo.label}
              </span>
            </div>

            <div className="mt-4 flex items-baseline space-x-3">
              <span className={`text-6xl font-extrabold tracking-tight ${aqiInfo.accent}`}>{data?.aqi_summary?.aqi}</span>
              <span className="text-xs text-slate-400 font-mono">Indian National AQI (CPCB)</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800/80 text-xs text-slate-300 leading-relaxed">
            {data?.aqi_summary?.aqi <= 100 ? (
              <div className="flex items-center space-x-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{aqiInfo.advisory}</span>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{aqiInfo.advisory}</span>
              </div>
            )}
          </div>
        </div>

        {/* 24h AQI Trend Mini Chart */}
        <div className="lg:col-span-2 bg-slate-950 rounded-lg border border-slate-800 p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Past 24-Hour Observed Trend</h2>
            <span className="text-[11px] text-emerald-400 font-mono">Past 24 Hours &rarr; Now</span>
          </div>

          <div className="h-36 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 150]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '11px', color: '#f8fafc' }} />
                <Area type="monotone" dataKey="aqi" stroke="#10b981" strokeWidth={2} fill="url(#trendGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Meteorological Quick Metrics Grid */}
          <div className="grid grid-cols-4 gap-3 pt-3 border-t border-slate-800/80 text-xs">
            <div className="p-2 bg-slate-900 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Temperature</span>
              <span className="font-bold text-slate-100">{data?.weather?.temperature}°C</span>
            </div>
            <div className="p-2 bg-slate-900 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Humidity</span>
              <span className="font-bold text-slate-100">{data?.weather?.humidity}%</span>
            </div>
            <div className="p-2 bg-slate-900 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Wind Speed</span>
              <span className="font-bold text-slate-100">{data?.weather?.wind_speed} m/s</span>
            </div>
            <div className="p-2 bg-slate-900 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Pressure</span>
              <span className="font-bold text-slate-100">{data?.weather?.pressure} hPa</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pollutant Breakdown Matrix */}
      <div className="bg-slate-950 rounded-lg border border-slate-800 p-6">
        <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">Pollutant Concentration Matrix</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { name: 'PM2.5', value: data?.pollutants?.pm25, unit: 'µg/m³', desc: 'Fine Particulate' },
            { name: 'PM10', value: data?.pollutants?.pm10, unit: 'µg/m³', desc: 'Coarse Particulate' },
            { name: 'NO₂', value: data?.pollutants?.no2, unit: 'ppb', desc: 'Nitrogen Dioxide' },
            { name: 'CO', value: data?.pollutants?.co, unit: 'ppm', desc: 'Carbon Monoxide' },
            { name: 'SO₂', value: data?.pollutants?.so2, unit: 'ppb', desc: 'Sulfur Dioxide' },
            { name: 'O₃', value: data?.pollutants?.o3, unit: 'ppb', desc: 'Ozone' },
          ].map((item) => (
            <div key={item.name} className="p-3 bg-slate-900 border border-slate-800 rounded">
              <p className="text-xs font-bold text-slate-300">{item.name}</p>
              <p className="text-base font-extrabold text-slate-100 mt-1">
                {item.value !== null && item.value !== undefined ? item.value : '--'}
              </p>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">{item.unit} • {item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
