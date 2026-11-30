'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export type GlobeEvent = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  severity: number;
  country?: string | null;
  detailHref: string;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
}

function severityColor(severity: number): string {
  if (severity >= 8) return '#ff5c8a';
  if (severity >= 6) return '#ffc24b';
  if (severity >= 4) return '#6d7cff';
  return '#2ef2a6';
}

/**
 * Interactive 3D globe of verified events (globe.gl + three.js, loaded only
 * when this view is opened). No map tiles or external images are fetched:
 * country shapes come from the bundled world-atlas data.
 */
export default function GlobeView({ events }: { events: GlobeEvent[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<any>(null);
  const router = useRouter();

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      const [{ default: Globe }, { feature }, topology] = await Promise.all([
        import('globe.gl'),
        import('topojson-client'),
        import('world-atlas/countries-110m.json'),
      ]);
      if (disposed || !containerRef.current) return;

      const countries = (feature(topology as any, (topology as any).objects.countries) as any).features;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const globe = new (Globe as any)(container, { animateIn: !reduceMotion })
        .backgroundColor('rgba(0,0,0,0)')
        .showAtmosphere(true)
        .atmosphereColor('#22d3ee')
        .atmosphereAltitude(0.18)
        .polygonsData(countries)
        .polygonCapColor(() => 'rgba(109,124,255,0.14)')
        .polygonSideColor(() => 'rgba(34,211,238,0.05)')
        .polygonStrokeColor(() => 'rgba(140,160,255,0.45)')
        .polygonAltitude(0.006)
        .pointLat('lat')
        .pointLng('lng')
        .pointColor((d: GlobeEvent) => severityColor(d.severity))
        .pointAltitude((d: GlobeEvent) => 0.02 + d.severity * 0.012)
        .pointRadius(0.45)
        .pointLabel((d: GlobeEvent) =>
          `<div style="padding:6px 9px;border-radius:9px;background:rgba(8,12,30,0.92);border:1px solid rgba(140,160,255,0.4);color:#e8ebf7;font:12px 'Segoe UI',sans-serif;max-width:260px">` +
          `<strong>${escapeHtml(d.title)}</strong><br><span style="color:#9aa3c7">${escapeHtml(d.country || '')} · severity ${d.severity}/10</span></div>`,
        )
        .onPointClick((d: GlobeEvent) => router.push(d.detailHref))
        .ringLat('lat')
        .ringLng('lng')
        .ringColor((d: GlobeEvent) => (t: number) => `${severityColor(d.severity)}${Math.round((1 - t) * 200).toString(16).padStart(2, '0')}`)
        .ringMaxRadius(3.2)
        .ringPropagationSpeed(1.6)
        .ringRepeatPeriod(1400);

      const material = globe.globeMaterial();
      if (material?.color) material.color.set('#0a1130');
      if (material) {
        material.emissive?.set?.('#060a1f');
        material.shininess = 6;
      }
      const controls = globe.controls();
      controls.autoRotate = !reduceMotion;
      controls.autoRotateSpeed = 0.45;
      controls.enableDamping = true;
      globe.pointOfView({ lat: 20, lng: 78, altitude: 2.3 }, 0);

      const size = () => {
        if (!containerRef.current) return;
        globe.width(containerRef.current.clientWidth).height(containerRef.current.clientHeight);
      };
      size();
      observer = new ResizeObserver(size);
      observer.observe(container);
      globeRef.current = globe;
      globe.pointsData(events).ringsData(events.filter((e) => e.severity >= 7));
    })().catch(() => undefined);

    return () => {
      disposed = true;
      observer?.disconnect();
      const globe = globeRef.current;
      globeRef.current = null;
      try {
        globe?._destructor?.();
        globe?.renderer?.().dispose?.();
      } catch {
        // already torn down
      }
      if (container) container.innerHTML = '';
    };
    // The globe is created once; data updates are applied in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    globeRef.current?.pointsData(events).ringsData(events.filter((e) => e.severity >= 7));
  }, [events]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} aria-label="3D globe of verified events" role="img" />;
}
