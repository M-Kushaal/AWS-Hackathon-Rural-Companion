import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useT } from '../lib/i18n.js';

// A Leaflet map that behaves like a laptop trackpad expects:
// pinch (ctrl + wheel) zooms around the pointer, two-finger swipe pans. Touch screens keep
// Leaflet's own pinch and drag. Points: { id, lat, lon, color, fill, radius, label }.
// `frame` (optional) is the subset of points the first view should fit; defaults to all points.
export default function MapView({ points, frame, focus, height = 420, label = 'Map' }) {
  const t = useT();
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const framed = useRef(false);
  const [tilesFailed, setTilesFailed] = useState(false);

  useEffect(() => {
    const el = elRef.current;
    const map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, zoomDelta: 0.5 }); // SVG markers: callers cap the count
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors',
    }).on('tileerror', () => setTilesFailed(true)).addTo(map);
    const retryTiles = () => { setTilesFailed(false); tiles.redraw(); };
    window.addEventListener('online', retryTiles);

    const onWheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey) {
        // Trackpad pinch arrives as ctrl + wheel. Small deltas, so scale them.
        const point = map.mouseEventToContainerPoint(e);
        map.setZoomAround(point, map.getZoom() - e.deltaY * 0.01, { animate: false });
      } else {
        map.panBy([e.deltaX, e.deltaY], { animate: false });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    mapRef.current = map;

    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('online', retryTiles);
      map.remove();
      mapRef.current = null;
      framed.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !points.length) return;
    const layers = points.map((p) => {
      const tooltip = document.createElement('span');
      tooltip.textContent = p.label;
      return L.circleMarker([p.lat, p.lon], {
        radius: p.radius || 7,
        color: p.color || '#2e6b40',
        fillColor: p.fill || p.color || '#2e6b40',
        fillOpacity: p.fill ? 1 : 0.85,
        weight: 2,
      })
        .bindTooltip(tooltip)
        .addTo(map);
    });
    if (!framed.current) {
      const fit = frame && frame.length ? frame : points;
      map.fitBounds(L.latLngBounds(fit.map((p) => [p.lat, p.lon])), { padding: [40, 40], maxZoom: 12 });
      framed.current = true;
    }
    // The map may already be gone when the screen closes; removing markers from it would throw.
    return () => { if (mapRef.current) layers.forEach((l) => l.remove()); };
  }, [points]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the chosen place changes, re-fit to the new frame (or pan to the new focus).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !framed.current) return;
    if (frame && frame.length) {
      map.fitBounds(L.latLngBounds(frame.map((p) => [p.lat, p.lon])), { padding: [40, 40], maxZoom: 12 });
    } else if (focus) {
      map.panTo([focus.lat, focus.lon]);
    }
  }, [focus?.lat, focus?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div ref={elRef} className="map" style={{ height }} role="region" aria-label={label} />
      {tilesFailed && <p className="notice" role="status" style={{ marginTop: 8 }}>{t('map.unavailable')}</p>}
      <p className="small muted" style={{ marginTop: 8 }}>
        {t('map.instructions')}
      </p>
    </div>
  );
}
