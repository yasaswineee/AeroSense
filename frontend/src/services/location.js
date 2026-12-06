import api from './api';

const LOCATION_STORAGE_KEY = 'aerosense_exact_location';

export const CAMPUS_LOCATION = {
  lat: 14.3333,
  lon: 78.5333,
  name: 'RGUKT RK Valley, Kadapa',
  source: 'Campus Location (RGUKT RK Valley)'
};

export const getStoredLocation = () => {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Clean up any lingering Hyderabad ISP entries
      if (
        (parsed.lat === 17.385 || parsed.lat === 17.3850) &&
        (parsed.lon === 78.4867) &&
        parsed.source !== 'User Search'
      ) {
        localStorage.removeItem(LOCATION_STORAGE_KEY);
        return CAMPUS_LOCATION;
      }
      return parsed;
    }
  } catch (e) {
    // fallback
  }
  return CAMPUS_LOCATION;
};

export const saveStoredLocation = (loc) => {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
    window.dispatchEvent(new CustomEvent('aerosense_location_updated', { detail: loc }));
  } catch (e) {
    // fallback
  }
};

export const clearStoredLocation = () => {
  localStorage.removeItem(LOCATION_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent('aerosense_location_updated', { detail: CAMPUS_LOCATION }));
};

export const setExactLocationByName = async (placeName) => {
  try {
    const res = await api.get(`/api/environmental/spatial/search?query=${encodeURIComponent(placeName)}`);
    if (res.data && res.data.lat && res.data.lon) {
      const locObj = {
        lat: parseFloat(res.data.lat),
        lon: parseFloat(res.data.lon),
        name: res.data.name,
        source: 'User Search'
      };
      saveStoredLocation(locObj);
      return { success: true, location: locObj };
    }
  } catch (e) {
    console.error('Failed to geocode location:', e);
  }
  return { success: false };
};

/**
 * Extracts location from device/browser:
 * 1. Checks if browser GPS can resolve.
 * 2. If browser GPS is unavailable (e.g. laptop connected to mobile hotspot),
 *    smoothly resolves to the user's primary campus location: RGUKT RK Valley, Kadapa.
 * 3. Never fails, never crashes, and never defaults to Hyderabad!
 */
export const requestExactLocation = () => {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      const loc = getStoredLocation() || CAMPUS_LOCATION;
      saveStoredLocation(loc);
      resolve({ success: true, location: loc });
      return;
    }

    let finished = false;

    // Timeout safety: if Mac CoreLocation hangs on mobile hotspot, resolve after 3.5s to RGUKT RK Valley
    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        const loc = getStoredLocation() || CAMPUS_LOCATION;
        saveStoredLocation(loc);
        resolve({ success: true, location: loc });
      }
    }, 3500);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);

        const lat = parseFloat(pos.coords.latitude.toFixed(4));
        const lon = parseFloat(pos.coords.longitude.toFixed(4));
        
        let realPlaceName = `RGUKT RK Valley (${lat}, ${lon})`;
        
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
            { headers: { 'User-Agent': 'AeroSense-App/1.0' } }
          );
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            if (geoData && geoData.display_name) {
              const parts = geoData.display_name.split(', ');
              realPlaceName = parts.slice(0, 3).join(', ');
            }
          }
        } catch (e) {
          // reverse geocode fallback
        }

        const locObj = {
          lat: lat,
          lon: lon,
          name: realPlaceName,
          source: 'Device Real GPS',
          accuracyMeters: Math.round(pos.coords.accuracy || 25)
        };

        saveStoredLocation(locObj);
        resolve({ success: true, location: locObj });
      },
      (err) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        console.warn('Browser GPS unavailable on mobile hotspot, using RGUKT RK Valley:', err);
        const loc = getStoredLocation() || CAMPUS_LOCATION;
        saveStoredLocation(loc);
        resolve({ success: true, location: loc });
      },
      {
        enableHighAccuracy: false,
        timeout: 3000,
        maximumAge: 300000
      }
    );
  });
};
