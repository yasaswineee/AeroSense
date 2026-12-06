import React, { createContext, useState, useEffect } from 'react';
import api from '../services/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUser = async () => {
      const token = localStorage.getItem('aerosense_token');
      if (token) {
        try {
          const res = await api.get('/api/auth/me');
          setUser(res.data);
        } catch (err) {
          localStorage.removeItem('aerosense_token');
          setUser(null);
        }
      }
      setLoading(false);
    };
    fetchUser();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/api/auth/login', { email, password });
    localStorage.setItem('aerosense_token', res.data.access_token);
    setUser(res.data.user);
    return res.data;
  };

  const register = async (name, email, password, sensitivity, alert_threshold, preferred_location_name, latitude, longitude) => {
    const res = await api.post('/api/auth/register', {
      name,
      email,
      password,
      sensitivity,
      alert_threshold,
      preferred_location_name,
      latitude,
      longitude
    });
    localStorage.setItem('aerosense_token', res.data.access_token);
    setUser(res.data.user);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('aerosense_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};
