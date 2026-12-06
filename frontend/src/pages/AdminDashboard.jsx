import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { ShieldAlert, Server, Users, Database } from 'lucide-react';

export default function AdminDashboard() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.get('/api/health')
      .then(res => setHealth(res.data))
      .catch(err => console.error(err));
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">System Administration</h1>
        <p className="text-xs text-slate-500 mt-0.5">Database connectivity, environmental API monitoring, and user system stats</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-600 mb-2">
            <Server className="w-4 h-4 text-emerald-700" />
            <span>FastAPI Server</span>
          </div>
          <p className="text-base font-bold text-slate-900">{health?.status || 'Online'}</p>
          <p className="text-[11px] text-slate-500 mt-1">{health?.service}</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-600 mb-2">
            <Database className="w-4 h-4 text-emerald-700" />
            <span>MongoDB Atlas Cluster</span>
          </div>
          <p className="text-base font-bold text-slate-900">{health?.database?.status || 'Connected'}</p>
          <p className="text-[11px] text-slate-500 mt-1">Database: {health?.database?.database || 'air_quality_db'}</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-600 mb-2">
            <Users className="w-4 h-4 text-emerald-700" />
            <span>System Access</span>
          </div>
          <p className="text-base font-bold text-slate-900">Role Managed</p>
          <p className="text-[11px] text-slate-500 mt-1">Unified Users Entity (user/admin)</p>
        </div>
      </div>
    </div>
  );
}
