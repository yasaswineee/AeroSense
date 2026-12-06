import React, { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import api from '../services/api';
import { getStoredLocation } from '../services/location';
import {
  Bell,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Settings as SettingsIcon,
  RefreshCw,
  Sliders,
  HeartPulse,
  Activity,
  XCircle,
  History
} from 'lucide-react';

export default function Alerts() {
  const { user } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [evalData, setEvalData] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      // Determine preferred location coordinates
      const currentLoc = getStoredLocation();
      const targetLat = user?.latitude ?? currentLoc.lat ?? 14.3333;
      const targetLon = user?.longitude ?? currentLoc.lon ?? 78.5333;
      const targetName = user?.preferred_location_name || currentLoc.name || 'RGUKT RK Valley, Kadapa';

      const res = await api.get(
        `/api/alerts/evaluate?lat=${targetLat}&lon=${targetLon}&location_name=${encodeURIComponent(targetName)}`
      );
      setEvalData(res.data);
    } catch (err) {
      console.error('Failed to evaluate alerts:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await api.get('/api/alerts/history');
      setHistoryList(res.data?.alerts || []);
    } catch (err) {
      console.error('Failed to load alert history:', err);
    }
  };

  useEffect(() => {
    fetchAlerts();
    fetchHistory();
  }, [user]);

  const handleDismiss = async (alertId) => {
    try {
      await api.put(`/api/alerts/${alertId}/dismiss`);
      setActionMsg('Alert dismissed.');
      setTimeout(() => setActionMsg(''), 3000);
      fetchAlerts();
      fetchHistory();
    } catch (err) {
      console.error(err);
      alert('Failed to dismiss alert.');
    }
  };

  const getSensitivityLabel = (sens) => {
    switch (sens) {
      case 'asthma_respiratory':
        return 'Respiratory / Asthma Patient';
      case 'sensitive':
        return 'Sensitive Group (Elderly / Children)';
      default:
        return 'Normal Outdoor Activity';
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="border-b border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-100 tracking-tight flex items-center space-x-2">
            <Bell className="w-5 h-5 text-emerald-500" />
            <span>Personalized Pollution Alert Center</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Automated threshold evaluations powered by 24-Hour LSTM deep learning forecasts
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => fetchAlerts()}
            disabled={loading}
            className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-xs rounded flex items-center space-x-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : 'text-slate-400'}`} />
            <span>Re-evaluate</span>
          </button>
          <Link
            to="/settings"
            className="px-3 py-1.5 bg-emerald-950/80 border border-emerald-800 hover:border-emerald-700 text-emerald-300 text-xs rounded flex items-center space-x-1.5 transition-colors"
          >
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            <span>Edit Preferences</span>
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 bg-emerald-950/70 border border-emerald-800 text-emerald-300 text-xs rounded flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* User Threshold Profile Banner */}
      <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block text-[10px] uppercase font-mono mb-1">Monitored Base Location</span>
          <div className="flex items-center space-x-1 text-slate-200 font-semibold">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{evalData?.location_name || user?.preferred_location_name || 'RGUKT RK Valley, Kadapa'}</span>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {evalData?.latitude ? `${evalData.latitude.toFixed(4)}°N, ${evalData.longitude.toFixed(4)}°E` : '14.3333°N, 78.5333°E'}
          </span>
        </div>

        <div>
          <span className="text-slate-500 block text-[10px] uppercase font-mono mb-1">Health Vulnerability</span>
          <div className="flex items-center space-x-1.5 text-slate-200 font-semibold">
            <HeartPulse className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>{getSensitivityLabel(evalData?.sensitivity || user?.sensitivity)}</span>
          </div>
          <span className="text-[10px] text-slate-500">Customized Clinical Guidance</span>
        </div>

        <div>
          <span className="text-slate-500 block text-[10px] uppercase font-mono mb-1">Trigger Threshold</span>
          <div className="text-slate-200 font-semibold text-sm">
            <span className="font-mono text-emerald-400">{evalData?.alert_threshold ?? user?.alert_threshold ?? 100}</span>
            <span className="text-xs text-slate-400 font-normal ml-1">AQI Limit</span>
          </div>
          <span className="text-[10px] text-slate-500">Exceedance triggers immediate notification</span>
        </div>

        <div>
          <span className="text-slate-500 block text-[10px] uppercase font-mono mb-1">24h Forecast Peak</span>
          <div className="text-slate-200 font-semibold text-sm">
            <span className={`font-mono ${
              (evalData?.forecast_summary?.max_aqi || 0) > (evalData?.alert_threshold || 100)
                ? 'text-rose-400'
                : 'text-emerald-400'
            }`}>
              {evalData?.forecast_summary?.max_aqi ?? '--'} AQI
            </span>
            <span className="text-xs text-slate-400 font-normal ml-1">
              ({evalData?.forecast_summary?.peak_time || 'Next 24h'})
            </span>
          </div>
          <span className="text-[10px] text-slate-500">
            {evalData?.forecast_summary?.hours_above_threshold || 0} hours projected above threshold
          </span>
        </div>
      </div>

      {/* Main Alert State */}
      {loading ? (
        <div className="p-12 text-center bg-slate-950 border border-slate-800 rounded-lg space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-500 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Running LSTM model against your personalized threshold...</p>
        </div>
      ) : evalData?.active_alerts && evalData.active_alerts.length > 0 ? (
        /* Active Alert Cards */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center space-x-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              <span>Active Threshold Breaches ({evalData.active_alerts.length})</span>
            </h2>
            <span className="text-[11px] text-slate-500 font-mono">
              MongoDB Atlas Synced · Action Required
            </span>
          </div>

          {evalData.active_alerts.map((alert) => {
            const isCritical = alert.severity === 'Critical';
            const isWarning = alert.severity === 'Warning';

            return (
              <div
                key={alert.alert_id}
                className={`p-5 bg-slate-950 border rounded-lg space-y-3 transition-colors ${
                  isCritical
                    ? 'border-rose-900/80 bg-rose-950/10'
                    : isWarning
                    ? 'border-amber-900/80 bg-amber-950/10'
                    : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start space-x-3">
                    <div className={`p-2 rounded mt-0.5 ${
                      isCritical ? 'bg-rose-950 border border-rose-800 text-rose-400' : 'bg-amber-950 border border-amber-800 text-amber-400'
                    }`}>
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${
                          isCritical
                            ? 'bg-rose-900/60 text-rose-300 border border-rose-700'
                            : 'bg-amber-900/60 text-amber-300 border border-amber-700'
                        }`}>
                          {alert.severity} Severity
                        </span>
                        <h3 className="text-sm font-bold text-slate-100">
                          Elevated Pollution Forecast Breach
                        </h3>
                      </div>
                      <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                        {alert.advisory}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDismiss(alert.alert_id)}
                    className="shrink-0 px-2.5 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded transition-colors"
                  >
                    Dismiss
                  </button>
                </div>

                {/* Key Metrics Strip */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-3">
                  <div className="flex items-center space-x-4">
                    <span>
                      Predicted Peak: <strong className="text-rose-400 font-mono font-bold">{alert.predicted_aqi} AQI</strong>
                    </span>
                    <span>
                      Your Limit: <strong className="text-slate-200 font-mono">{alert.threshold_breached} AQI</strong>
                    </span>
                    <span>
                      Breach Magnitude: <strong className="text-amber-400 font-mono">+{alert.breach_magnitude} AQI</strong>
                    </span>
                  </div>

                  <div className="flex items-center space-x-3 text-[11px]">
                    <span className="flex items-center space-x-1 text-slate-400">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Peak at: <strong>{alert.peak_hour}</strong></span>
                    </span>
                    <span className="flex items-center space-x-1 text-slate-400">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{alert.location}</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* All Clear State */
        <div className="p-8 bg-slate-950 border border-emerald-900/50 rounded-lg space-y-4 text-center">
          <div className="w-12 h-12 bg-emerald-950 border border-emerald-800 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100">Air Quality Within Safe Threshold</h2>
            <p className="text-xs text-slate-300 max-w-xl mx-auto mt-1 leading-relaxed">
              {evalData?.all_clear_message ||
                `Air quality at ${evalData?.location_name || 'your base location'} is projected to remain comfortably below your limit of ${
                  evalData?.alert_threshold || 100
                } AQI over the next 24 hours.`}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-900 flex justify-center items-center space-x-8 text-xs text-slate-400">
            <div>
              <span className="text-slate-500 block text-[10px]">Projected 24h Peak</span>
              <span className="font-mono text-emerald-400 font-bold text-sm">
                {evalData?.forecast_summary?.max_aqi || '--'} AQI
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">Projected 24h Low</span>
              <span className="font-mono text-emerald-400 font-bold text-sm">
                {evalData?.forecast_summary?.min_aqi || '--'} AQI
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">Outdoor Guidance</span>
              <span className="text-slate-300 font-medium">Safe for outdoor workouts</span>
            </div>
          </div>
        </div>
      )}

      {/* History Toggle */}
      <div className="pt-2">
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1.5 transition-colors"
        >
          <History className="w-4 h-4 text-emerald-500" />
          <span>{showHistory ? 'Hide Alert History' : `View Alert History (${historyList.length})`}</span>
        </button>

        {showHistory && (
          <div className="mt-3 bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-300 border-b border-slate-800 pb-2">
              Recent Alert History (MongoDB Atlas)
            </h4>
            {historyList.length === 0 ? (
              <p className="text-xs text-slate-500">No previous alerts logged.</p>
            ) : (
              <div className="space-y-2">
                {historyList.map((item) => (
                  <div
                    key={item.alert_id || item._id}
                    className="p-2.5 bg-slate-900/60 rounded border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className={`font-mono text-[10px] px-1.5 py-0.2 rounded uppercase ${
                          item.status === 'active' ? 'bg-rose-950 text-rose-400 border border-rose-800' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {item.status}
                        </span>
                        <span className="font-semibold text-slate-200">{item.location}</span>
                        <span className="text-slate-500 font-mono text-[11px]">
                          Peak AQI: <strong className="text-rose-400">{item.predicted_aqi}</strong> (Threshold: {item.threshold_breached})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{item.advisory}</p>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-4">
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
