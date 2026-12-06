import React, { useState, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { ArrowRight, AlertCircle } from 'lucide-react';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sensitivity, setSensitivity] = useState('normal');
  const [alertThreshold, setAlertThreshold] = useState(100);
  const [selectedLocKey, setSelectedLocKey] = useState('rk_valley');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const LOCATION_PRESETS = {
    rk_valley: { name: 'RGUKT RK Valley, Kadapa', lat: 14.3333, lon: 78.5333 },
    kadapa: { name: 'Kadapa City, AP', lat: 14.4673, lon: 78.8242 },
    tirupati: { name: 'Tirupati, AP', lat: 13.6288, lon: 79.4192 },
    hyderabad: { name: 'Hyderabad, Telangana', lat: 17.3850, lon: 78.4867 },
    bengaluru: { name: 'Bengaluru, Karnataka', lat: 12.9716, lon: 77.5946 },
    chennai: { name: 'Chennai, Tamil Nadu', lat: 13.0827, lon: 80.2707 },
    delhi: { name: 'New Delhi, NCR', lat: 28.6139, lon: 77.2090 }
  };

  const { register } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const chosen = LOCATION_PRESETS[selectedLocKey] || LOCATION_PRESETS.rk_valley;

    try {
      await register(
        name,
        email,
        password,
        sensitivity,
        parseInt(alertThreshold),
        chosen.name,
        chosen.lat,
        chosen.lon
      );
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg border border-slate-200 shadow-sm p-8">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-9 h-9 rounded bg-emerald-700 text-white flex items-center justify-center font-bold text-base">
            AS
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">AeroSense</h1>
            <p className="text-xs text-slate-500">Environmental Intelligence Platform</p>
          </div>
        </div>

        <h2 className="text-lg font-medium text-slate-800 mb-1">Create an account</h2>
        <p className="text-xs text-slate-500 mb-6">Set up your profile and custom air quality alert thresholds.</p>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-50 border border-red-200 text-xs text-red-700 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Doe"
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sensitivity Profile</label>
              <select
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="normal">Normal</option>
                <option value="sensitive">Sensitive Group</option>
                <option value="asthma_respiratory">Respiratory / Asthma</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alert Threshold (AQI)</label>
              <input
                type="number"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
                min="30"
                max="300"
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Base Location</label>
            <select
              value={selectedLocKey}
              onChange={(e) => setSelectedLocKey(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="rk_valley">RGUKT RK Valley, Kadapa (Default Campus)</option>
              <option value="kadapa">Kadapa City, AP</option>
              <option value="tirupati">Tirupati, AP</option>
              <option value="hyderabad">Hyderabad, Telangana</option>
              <option value="bengaluru">Bengaluru, Karnataka</option>
              <option value="chennai">Chennai, Tamil Nadu</option>
              <option value="delhi">New Delhi, NCR</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Used for your 24/7 automated pollution alert evaluations.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <span>{loading ? 'Creating Account...' : 'Register Account'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
