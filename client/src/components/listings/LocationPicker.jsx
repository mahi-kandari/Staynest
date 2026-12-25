import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, LocateFixed, MapPin, Search } from 'lucide-react';
import {
  isValidCoordinatePair,
  nominatimReverseUrl,
  nominatimSearchUrl,
  placeFromNominatim,
  roundCoordinate,
} from '../../utils/locationPicker';

// Blinkit-style location pinning: search an address, use current
// location, or click/drag the pin. Leaflet is loaded from CDN on
// demand so no new npm dependency is needed; if the CDN is
// unreachable the search + manual coordinate inputs still work.

const LEAFLET_VERSION = '1.9.4';
let leafletPromise = null;

const loadLeaflet = () => {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletPromise) {
    leafletPromise = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
      document.head.appendChild(css);
      const script = document.createElement('script');
      script.src = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
      script.async = true;
      script.onload = () => (window.L ? resolve(window.L) : reject(new Error('Leaflet failed to load')));
      script.onerror = () => reject(new Error('Leaflet failed to load'));
      document.head.appendChild(script);
    }).catch((error) => {
      leafletPromise = null;
      throw error;
    });
  }
  return leafletPromise;
};

const INDIA_CENTRE = [20.5937, 78.9629];

const LocationPicker = ({ latitude, longitude, onPin }) => {
  const mapElementRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onPinRef = useRef(onPin);
  onPinRef.current = onPin;
  const lastEmittedRef = useRef(null);
  const [mapError, setMapError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [locating, setLocating] = useState(false);
  const [pinLabel, setPinLabel] = useState('');

  const hasPin = isValidCoordinatePair(latitude, longitude);

  const reverseGeocode = useCallback(async (lat, lng) => {
    try {
      const response = await fetch(nominatimReverseUrl(lat, lng), {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return;
      const place = placeFromNominatim(await response.json());
      if (!place) return;
      setPinLabel(place.label);
      onPinRef.current({
        latitude: lat,
        longitude: lng,
        ...(place.address ? { address: place.address } : {}),
        ...(place.city ? { city: place.city } : {}),
        ...(place.state ? { state: place.state } : {}),
        ...(place.country ? { country: place.country } : {}),
      });
    } catch {
      // Pin is already saved; address fields stay editable by hand.
    }
  }, []);

  const emitPin = useCallback((lat, lng, { reverse = true } = {}) => {
    const next = { latitude: roundCoordinate(lat), longitude: roundCoordinate(lng) };
    lastEmittedRef.current = next;
    onPinRef.current(next);
    if (reverse) reverseGeocode(next.latitude, next.longitude);
  }, [reverseGeocode]);

  // Initialise the map once the component mounts (location step /
  // edit page). Cleanup removes it so wizard step changes are clean.
  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapElementRef.current || mapRef.current) return;
        // Custom rose pin: Leaflet's default marker images 404 when
        // loaded from CDN, so draw the pin as inline SVG instead.
        const pinIcon = L.divIcon({
          className: 'staynest-map-pin',
          html: '<svg width="36" height="44" viewBox="0 0 36 44" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M18 43C18 43 3 28.6 3 16.5 3 8.1 9.7 1.5 18 1.5S33 8.1 33 16.5C33 28.6 18 43 18 43Z" fill="#f43f5e" stroke="#ffffff" stroke-width="2.5"/><circle cx="18" cy="16.5" r="6" fill="#ffffff"/></svg>',
          iconSize: [36, 44],
          iconAnchor: [18, 43],
        });
        const start = isValidCoordinatePair(latitude, longitude)
          ? [Number(latitude), Number(longitude)]
          : INDIA_CENTRE;
        const map = L.map(mapElementRef.current).setView(start, start === INDIA_CENTRE ? 5 : 15);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        const marker = L.marker(start, { draggable: true, icon: pinIcon }).addTo(map);
        marker.on('dragend', () => {
          const { lat, lng } = marker.getLatLng();
          emitPin(lat, lng);
        });
        map.on('click', (event) => {
          marker.setLatLng(event.latlng);
          emitPin(event.latlng.lat, event.latlng.lng);
        });
        mapRef.current = map;
        markerRef.current = marker;
        // The wizard animates steps in; make sure tiles fill the box.
        setTimeout(() => map.invalidateSize(), 50);
      })
      .catch(() => {
        if (!cancelled) setMapError('Map could not load — search your address or enter coordinates below.');
      });
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // Initial centre only; external changes sync in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emitPin]);

  // Keep the pin in sync when coordinates change from search,
  // geolocation, draft restore or manual inputs.
  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !hasPin) return;
    const lat = Number(latitude);
    const lng = Number(longitude);
    const current = markerRef.current.getLatLng();
    if (Math.abs(current.lat - lat) > 1e-6 || Math.abs(current.lng - lng) > 1e-6) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 14));
    }
  }, [latitude, longitude, hasPin]);

  // Debounced address search (Nominatim).
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const response = await fetch(nominatimSearchUrl(trimmed), {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('search failed');
        const data = await response.json();
        setResults((Array.isArray(data) ? data : []).map(placeFromNominatim).filter(Boolean));
      } catch (error) {
        if (error.name !== 'AbortError') {
          setResults([]);
          setSearchError('Address search is unavailable right now — drop the pin on the map instead.');
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const choosePlace = (place) => {
    setResults([]);
    setQuery('');
    setPinLabel(place.label);
    lastEmittedRef.current = { latitude: place.latitude, longitude: place.longitude };
    onPinRef.current({
      latitude: place.latitude,
      longitude: place.longitude,
      ...(place.address ? { address: place.address } : {}),
      ...(place.city ? { city: place.city } : {}),
      ...(place.state ? { state: place.state } : {}),
      ...(place.country ? { country: place.country } : {}),
    });
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setSearchError('Location is not available in this browser — search or drop the pin instead.');
      return;
    }
    setLocating(true);
    setSearchError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        emitPin(position.coords.latitude, position.coords.longitude);
      },
      () => {
        setLocating(false);
        setSearchError('Could not get your location — search your address or drop the pin instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search your address, area or landmark…"
          aria-label="Search your address"
          className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
        />
        {(results.length > 0 || searching) && (
          <ul className="absolute inset-x-0 top-full z-[500] mt-2 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
            {searching && results.length === 0 && (
              <li className="flex items-center gap-2 px-3 py-2.5 text-sm text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin" /> Searching…
              </li>
            )}
            {results.map((place) => (
              <li key={`${place.latitude}-${place.longitude}-${place.label}`}>
                <button
                  type="button"
                  onClick={() => choosePlace(place)}
                  className="flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-rose-50"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{place.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative mt-3 overflow-hidden rounded-2xl border border-slate-200">
        <div ref={mapElementRef} className="z-0 h-72 w-full bg-slate-100" aria-label="Map — click or drag the pin to your exact location" />
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          className="absolute bottom-3 left-3 z-[500] inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-md transition hover:bg-rose-50 disabled:opacity-60"
        >
          {locating
            ? <LoaderCircle className="h-4 w-4 animate-spin" />
            : <LocateFixed className="h-4 w-4 text-rose-500" />}
          {locating ? 'Locating…' : 'Use my current location'}
        </button>
      </div>

      <p className={`mt-2 flex items-center gap-1.5 text-sm ${hasPin ? 'font-medium text-emerald-700' : 'text-slate-500'}`}>
        <MapPin className="h-4 w-4 shrink-0" />
        {hasPin
          ? `Pinned at ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}${pinLabel ? ` — ${pinLabel}` : ''}. Drag the pin to adjust. Guests only see the approximate area.`
          : 'Pin your place on the map — search, use your location, or click the map. Guests only see the approximate area.'}
      </p>
      {searchError && <p className="mt-1 text-sm text-rose-600">{searchError}</p>}
      {mapError && (
        <div className="mt-3">
          <p className="text-sm text-rose-600">{mapError}</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Latitude
              <input
                type="number"
                step="any"
                value={latitude ?? ''}
                onChange={(event) => onPinRef.current({ latitude: event.target.value, longitude })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-rose-500"
                placeholder="29.2183"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Longitude
              <input
                type="number"
                step="any"
                value={longitude ?? ''}
                onChange={(event) => onPinRef.current({ latitude, longitude: event.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-rose-500"
                placeholder="79.5130"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocationPicker;
