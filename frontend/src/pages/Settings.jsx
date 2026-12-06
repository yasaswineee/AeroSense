import React, { useContext, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import api from '../services/api';
import { getStoredLocation, saveStoredLocation, CAMPUS_LOCATION } from '../services/location';
import { User, Settings as SettingsIcon, Bell, CheckCircle2, MapPin, Compass, Crosshair } from 'lucide-react';

const PRESET_LOCATIONS = [
  { name: 'RGUKT RK Valley, Kadapa', lat: 14.3333, lon: 78.5333, tag: 'Campus Base' },
  { name: 'Kadapa City, AP', lat: 14.4673, lon: 78.8242, tag: 'Regional' },
  { name: 'Tirupati, AP', lat: 13.6288, lon: 79.4192, tag: 'Regional' },
  { name: 'Hyderabad, Telangana', lat: 17.3850, lon: 78.4867, tag: 'Metro' },
  { name: 'Bengaluru, Karnataka', lat: 12.9716, lon: 77.5946, tag: 'Metro' },
  { name: 'Chennai, Tamil Nadu', lat: 13.0827, lon: 80.2707, tag: 'Metro' },
  { name: 'New Delhi, NCR', lat: 28.6139, lon: 77.2090, tag: 'National' }
];

export default function Settings() {
  const { user, setUser } = useContext(AuthContext);
  const [sensitivity, setSensitivity] = useState(user?.sensitivity || 'normal');
  const [threshold, setThreshold] = useState(user?.alert_threshold || 100);
  const [locName, setLocName] = useState(user?.preferred_location_name || 'RGUKT RK Valley, Kadapa');
  const [lat, setLat] = useState(user?.latitude ?? 14.3333);
  const [lon, setLon] = useState(user?.longitude ?? 78.5333);
  const [msg, setMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const handleUseCurrentSession = () => {
    const current = getStoredLocation();
    setLocName(current.name || 'Custom Location');
    setLat(current.lat);
    setLon(current.lon);
    setMsg(`Loaded active location: ${current.name}`);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleSelectPreset = (preset) => {
    setLocName(preset.name);
    setLat(preset.lat);
    setLon(preset.lon);
  };

  const handleSearchLocation = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await api.get(`/api/environmental/spatial/search?query=${encodeURIComponent(searchQuery)}`);
      if (res.data?.success && res.data?.locations?.length > 0) {
        const first = res.data.locations[0];
        setLocName(first.display_name.split(',').slice(0, 3).join(', '));
        setLat(first.latitude);
        setLon(first.longitude);
        setMsg(`Selected: ${first.display_name.split(',')[0]}`);
        setSearchQuery('');
        setTimeout(() => setMsg(''), 3000);
      } else {
        alert('Location not found. Try entering city name or coordinates.');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to search location.');
    } finally {
      setSearching(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.put('/api/auth/preferences', {
        sensitivity,
        alert_threshold: parseInt(threshold),
        preferred_location_name: locName,
        latitude: parseFloat(lat),
        longitude: parseFloat(lon)
      });

      const updatedUser = {
        ...user,
        sensitivity,
        alert_threshold: parseInt(threshold),
        preferred_location_name: locName,
        latitude: parseFloat(lat),
        longitude: parseFloat(lon)
      };

      setUser(updatedUser);

      // Also sync active local storage session location
      saveStoredLocation({
        lat: parseFloat(lat),
        lon: parseFloat(lon),
        name: locName,
        source: 'User Preferences'
      });

      setMsg('User preferences and preferred monitoring location updated successfully in database.');
      setTimeout(() => setMsg(''), 4500);
    } catch (err) {
      console.error(err);
      alert('Failed to save preferences.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-slate-800 pb-3">
        <h1 className="text-lg font-bold text-slate-100 tracking-tight flex items-center space-x-2">
          <SettingsIcon className="w-5 h-5 text-emerald-500" />
          <span>User Preferences & Monitoring Configuration</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure your personal health profile, notification thresholds, and preferred base monitoring location
        </p>
      </div>

      {msg && (
        <div className="p-3 bg-emerald-950 border border-emerald-800 text-emerald-300 text-xs rounded flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Account Info Card */}
      <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-200 border-b border-slate-800 pb-2">
          <User className="w-4 h-4 text-emerald-500" />
          <span>User Identity</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <span className="text-slate-500 block mb-1">Full Name</span>
            <p className="font-semibold text-slate-200">{user?.name || 'Authorized User'}</p>
          </div>
          <div>
            <span className="text-slate-500 block mb-1">Email Address</span>
            <p className="font-semibold text-slate-200">{user?.email}</p>
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      <form onSubmit={handleSave} className="space-y-6">
        {/* Preferred Location Card */}
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-200">
              <MapPin className="w-4 h-4 text-emerald-500" />
              <span>Preferred Monitoring Location (Primary Base)</span>
            </div>
            <button
              type="button"
              onClick={handleUseCurrentSession}
              className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center space-x-1 font-medium bg-emerald-950/60 border border-emerald-800/80 px-2.5 py-1 rounded transition-colors"
            >
              <Crosshair className="w-3 h-3" />
              <span>Use Current Active Session</span>
            </button>
          </div>

          <p className="text-xs text-slate-400">
            This location is permanently tied to your profile. The automated 24/7 predictive alerts engine evaluates 
            hourly LSTM air quality forecasts specifically for this location.
          </p>

          {/* Quick presets */}
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">Quick Location Presets</span>
            <div className="flex flex-wrap gap-2">
              {PRESET_LOCATIONS.map((preset) => {
                const isSelected = locName === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-2.5 py-1 rounded text-xs transition-colors flex items-center space-x-1.5 border ${
                      isSelected
                        ? 'bg-emerald-950 border-emerald-500 text-emerald-200 font-medium'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span>{preset.name}</span>
                    <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                      {preset.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Location Name & Coordinates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">Base Location Name</label>
              <input
                type="text"
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                required
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(parseFloat(e.target.value) || 0)}
                required
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                value={lon}
                onChange={(e) => setLon(parseFloat(e.target.value) || 0)}
                required
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* City Search Bar */}
          <div className="pt-2 border-t border-slate-900">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1">Or Search Any Indian City / Campus</span>
            <div className="flex space-x-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Pune, Tirupati, RK Valley..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleSearchLocation}
                disabled={searching}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded transition-colors disabled:opacity-50"
              >
                {searching ? 'Searching...' : 'Search & Set'}
              </button>
            </div>
          </div>
        </div>

        {/* Sensitivity & Threshold Card */}
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-200 border-b border-slate-800 pb-2">
            <Bell className="w-4 h-4 text-emerald-500" />
            <span>Health Sensitivity & Alert Limits</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Health Vulnerability Profile</label>
              <select
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="normal">Normal Outdoor Activity</option>
                <option value="sensitive">Sensitive Group / Elderly / Children</option>
                <option value="asthma_respiratory">Respiratory / Asthma Patient</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Customizes clinical guidance messages when alerts trigger.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Alert Trigger Threshold (AQI)</label>
              <input
                type="number"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                min="30"
                max="300"
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Notifications activate whenever 24h LSTM forecast exceeds this number.
              </p>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded transition-colors shadow-sm"
        >
          Save Configuration & Sync Base Location
        </button>
      </form>
    </div>
  );
}
