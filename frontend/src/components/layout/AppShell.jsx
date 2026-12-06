import React, { useContext, useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { getStoredLocation, saveStoredLocation, setExactLocationByName, requestExactLocation } from '../../services/location';
import { 
  Wind, 
  TrendingUp, 
  Map, 
  Navigation, 
  Bell, 
  Settings as SettingsIcon, 
  ShieldCheck, 
  LogOut, 
  Activity,
  Layers,
  Cpu,
  MapPin,
  LocateFixed,
  Search,
  X,
  CheckCircle2
} from 'lucide-react';

const QUICK_CAMPUS_PRESETS = [
  { label: 'RGUKT RK Valley (Campus)', query: 'RGUKT RK Valley', lat: 14.3333, lon: 78.5333 },
  { label: 'Kadapa City', query: 'Kadapa', lat: 14.4673, lon: 78.8242 },
  { label: 'Tirupati', query: 'Tirupati', lat: 13.6288, lon: 79.4192 },
  { label: 'Vijayawada', query: 'Vijayawada', lat: 16.5062, lon: 80.6480 },
  { label: 'Hyderabad', query: 'Hyderabad', lat: 17.3850, lon: 78.4867 },
  { label: 'New Delhi', query: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  { label: 'Bengaluru', query: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
];

export default function AppShell() {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const [currentLocation, setCurrentLocation] = useState(getStoredLocation());
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [searchCity, setSearchCity] = useState('');
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const handleLocationChange = (e) => {
      setCurrentLocation(e.detail);
    };
    window.addEventListener('aerosense_location_updated', handleLocationChange);
    return () => window.removeEventListener('aerosense_location_updated', handleLocationChange);
  }, []);

  const handleDetectGPS = async () => {
    setLocating(true);
    setErrorMsg('');
    const res = await requestExactLocation();
    setLocating(false);
    if (res.success) {
      setCurrentLocation(res.location);
      setShowLocationModal(false);
    } else {
      setErrorMsg(res.error || 'GPS signal unavailable. Please select your city below.');
    }
  };

  const handleSelectPreset = (p) => {
    const locObj = {
      lat: p.lat,
      lon: p.lon,
      name: p.label,
      source: 'User Explicit Selection'
    };
    saveStoredLocation(locObj);
    setCurrentLocation(locObj);
    setShowLocationModal(false);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchCity.trim()) return;
    setLocating(true);
    setErrorMsg('');
    const res = await setExactLocationByName(searchCity.trim());
    setLocating(false);
    if (res.success) {
      setCurrentLocation(res.location);
      setShowLocationModal(false);
      setSearchCity('');
    } else {
      setErrorMsg(`Could not find "${searchCity}". Please try a major town or district name.`);
    }
  };

  const navItems = [
    { label: 'Live Overview', icon: Wind, path: '/' },
    { label: 'AQI Predictions', icon: TrendingUp, path: '/predictions' },
    { label: 'Route Analysis', icon: Navigation, path: '/routes' },
    { label: 'Pollution Map', icon: Map, path: '/map' },
    { label: 'Alerts', icon: Bell, path: '/alerts' },
    { label: 'About the Model', icon: Cpu, path: '/model' },
    { label: 'Preferences', icon: SettingsIcon, path: '/settings' },
  ];

  if (user?.role === 'admin') {
    navItems.push({ label: 'Admin Portal', icon: ShieldCheck, path: '/admin' });
  }

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-900 text-slate-100 antialiased font-sans">
      {/* High-density Dark Slate Sidebar */}
      <aside className="w-64 bg-slate-950 border-r border-slate-800 flex flex-col justify-between shrink-0 select-none">
        <div>
          {/* Brand Header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded bg-emerald-600 text-white flex items-center justify-center font-bold text-sm tracking-wider shadow-sm">
                AS
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-100 tracking-tight flex items-center space-x-1">
                  <span>AeroSense</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                </h1>
                <p className="text-[11px] text-slate-400 font-medium">Environmental Intelligence</p>
              </div>
            </div>
          </div>

          {/* Navigation Section */}
          <div className="p-3">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 mb-2">Workstation</p>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    className={({ isActive }) =>
                      `flex items-center space-x-3 px-3 py-2 rounded-md text-xs font-semibold transition-all ${
                        isActive
                          ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>

        {/* User Profile & System Status */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/80">
          <div className="p-2.5 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2.5 truncate">
              <div className="w-7 h-7 rounded bg-emerald-700/30 text-emerald-400 border border-emerald-600/40 flex items-center justify-center text-xs font-bold">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-slate-200 truncate">{user?.name || 'User'}</p>
                <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-900 overflow-y-auto">
        {/* Top Operational Bar */}
        <header className="h-12 bg-slate-950/80 border-b border-slate-800 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2 text-xs text-slate-400">
            <Activity className="w-3.5 h-3.5 text-emerald-500" />
            <span className="hidden sm:inline">LSTM Engine: <strong className="text-slate-200">Online</strong></span>
          </div>

          {/* Active Global Location Indicator / Selector */}
          <div className="flex items-center space-x-3 text-xs">
            <button
              onClick={() => setShowLocationModal(true)}
              className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors shadow-sm"
              title="Click to set or change your exact location"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="max-w-[170px] truncate font-semibold text-xs">
                {currentLocation ? currentLocation.name.split(',')[0] : 'Set Location'}
              </span>
              <span className="text-[10px] text-emerald-400 font-mono">(Change)</span>
            </button>
          </div>
        </header>

        {/* Page View Container */}
        <div className="p-6 max-w-7xl w-full mx-auto space-y-6">
          <Outlet />
        </div>
      </main>

      {/* Global Location Selection Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 max-w-lg w-full space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <MapPin className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100">Set Exact Location</h3>
              </div>
              <button
                onClick={() => setShowLocationModal(false)}
                className="text-slate-400 hover:text-slate-200 p-1 rounded hover:bg-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Select your campus or city below, or search any location in India to instantly update all telemetry, forecasts, and spatial maps.
            </p>

            {/* GPS Auto-detect Button */}
            <button
              onClick={handleDetectGPS}
              disabled={locating}
              className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center space-x-2 transition-colors shadow-md"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{locating ? 'Acquiring High-Accuracy GPS...' : 'Detect Device GPS Automatically'}</span>
            </button>

            {/* Custom Search Form */}
            <form onSubmit={handleSearchSubmit} className="flex gap-2 pt-1">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchCity}
                  onChange={(e) => setSearchCity(e.target.value)}
                  placeholder="Type any campus, town or city (e.g. RGUKT RK Valley, Kadapa)..."
                  className="w-full bg-slate-900 border border-slate-800 rounded pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={locating}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded transition-colors"
              >
                Set
              </button>
            </form>

            {errorMsg && (
              <p className="text-[11px] text-amber-400 bg-amber-950/40 p-2 rounded border border-amber-900/60">
                {errorMsg}
              </p>
            )}

            {/* Quick Regional Presets */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Quick Regional Hubs & Colleges:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_CAMPUS_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className="p-2 text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 rounded text-xs text-slate-300 hover:text-emerald-400 transition-colors flex items-center justify-between"
                  >
                    <span className="truncate">{p.label}</span>
                    <CheckCircle2 className="w-3 h-3 text-slate-600 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

