import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet'; // agrega L.maplibreGL (mapa vectorial dentro de Leaflet)
import { MapPinned, Wifi, WifiOff, Crosshair } from 'lucide-react';
import PageHeader from 'components/Shared/Headers/PageHeader';
import imgAsesorHombre from 'assets/img/asesor-moto-hombre.png';
import imgAsesorMujer from 'assets/img/asesor-moto-mujer.png';
import { useSeguimientoEnVivo, estadoAsesor } from 'hooks/Seguimiento/useSeguimientoEnVivo';

const CENTRO_TALARA = [-4.5772, -81.2719];

const ESTILO = {
    EN_VIVO:     { color: '#16a34a', label: 'En vivo',              badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30' },
    SIN_SENAL:   { color: '#94a3b8', label: 'Sin señal reciente',   badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-dark-surface-alt dark:text-dark-text-muted dark:border-dark-border' },
    DESACTIVADA: { color: '#dc2626', label: 'Ubicación desactivada', badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30' },
};

/** Escapa texto para meterlo en el HTML del marcador/popup de Leaflet. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const iniciales = (nombre = '') =>
    nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

const haceCuanto = (fecha, ahora) => {
    const s = Math.max(0, Math.round((ahora - fecha.getTime()) / 1000));
    if (s < 60) return `hace ${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
};

/**
 * Imagen del asesor en moto según su sexo (PNG transparente 192×192, en
 * src/assets/img). MASCULINO o sin dato → hombre; FEMENINO → mujer.
 * Si la imagen no cargara, el marcador muestra las iniciales (fallback).
 */
const imagenAsesor = (sexo) =>
    String(sexo || '').toUpperCase() === 'FEMENINO' ? imgAsesorMujer : imgAsesorHombre;

/** Precisión peor que esto = ubicación aproximada (PC / wifi / sin GPS). */
const PRECISION_APROX_M = 1000;
const esAproximada = (a) => a.precision != null && a.precision > PRECISION_APROX_M;

const primerNombre = (nombre = '') => nombre.split(/\s+/).filter(Boolean)[0] || '';

const icono = (a, estado) => {
    const color   = ESTILO[estado].color;
    const apagado = estado !== 'EN_VIVO';
    const filtro  = `filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))${apagado ? ' grayscale(1)' : ''};${apagado ? 'opacity:.55;' : ''}`;
    return L.divIcon({
        className: '',
        iconSize: [64, 80],
        iconAnchor: [32, 64],
        popupAnchor: [0, -60],
        html: `
            <div style="position:relative;width:64px;display:flex;flex-direction:column;align-items:center">
                <img src="${imagenAsesor(a.sexo)}" alt=""
                     style="width:64px;height:64px;object-fit:contain;${filtro}"
                     onerror="this.style.display='none';this.nextElementSibling.style.display='block'"/>
                <div style="display:none;width:40px;height:40px;margin:12px 0;border-radius:9999px;background:#111;
                            color:#fff;font:900 13px/40px system-ui,sans-serif;text-align:center;
                            border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)">${esc(iniciales(a.nombre))}</div>
                <div style="margin-top:-6px;display:flex;align-items:center;gap:4px;padding:2px 7px;border-radius:9999px;
                            background:#111;color:#fff;font:800 10px/14px system-ui,sans-serif;white-space:nowrap;
                            box-shadow:0 1px 3px rgba(0,0,0,.3)">
                    <span style="width:7px;height:7px;border-radius:9999px;background:${color}"></span>${esc(primerNombre(a.nombre))}
                </div>
            </div>`,
    });
};

const popup = (a, estado, ahora) => `
    <div style="font:12px system-ui,sans-serif;min-width:170px">
        <b style="font-size:13px">${esc(a.nombre)}</b><br/>
        <span style="color:#64748b">${esc(a.usuario)}</span><br/>
        <span style="color:${ESTILO[estado].color};font-weight:700">${ESTILO[estado].label}</span>
        · ${haceCuanto(a.recibido, ahora)}<br/>
        ${a.precision ? `Precisión: ±${Math.round(a.precision)} m<br/>` : ''}
        ${esAproximada(a) ? `<span style="color:#b45309;font-weight:700">⚠ Ubicación aproximada (sin GPS: PC o wifi)</span><br/>` : ''}
        ${a.velocidad ? `Velocidad: ${Math.round(a.velocidad * 3.6)} km/h<br/>` : ''}
        <a href="https://www.google.com/maps?q=${Number(a.lat)},${Number(a.lng)}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps</a>
    </div>`;

/**
 * Mapa base tipo Google Maps: agua azul, parques verdes, calles blancas/amarillas
 * y nombres e íconos de locales. OpenFreeMap (estilo "liberty"): gratis, sin
 * API key, uso comercial permitido. Es vectorial (MapLibre); si el navegador
 * no soporta WebGL se usa como respaldo OpenStreetMap estándar.
 * (Otros estilos de OpenFreeMap: 'positron' = gris claro, 'bright' = más colorido.)
 */
const ESTILO_MAPA = 'https://tiles.openfreemap.org/styles/liberty';

const soportaWebGL = () => {
    try {
        const c = document.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch { return false; }
};

/** Si el mapa vectorial no termina de cargar en este tiempo, se usa el respaldo. */
const ESPERA_MAPA_MS = 10000;

const agregarRespaldo = (mapa) => {
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
    }).addTo(mapa);
};

/** Devuelve una función de limpieza (cancela el vigilante). */
const agregarMapaBase = (mapa) => {
    if (!soportaWebGL() || typeof L.maplibreGL !== 'function') {
        agregarRespaldo(mapa);
        return () => {};
    }

    let capa;
    try {
        capa = L.maplibreGL({
            style: ESTILO_MAPA,
            attribution: '&copy; OpenFreeMap &copy; OpenStreetMap',
        }).addTo(mapa);
    } catch {
        agregarRespaldo(mapa);
        return () => {};
    }

    // Vigilante: si el estilo/vectoriales fallan (red, navegador), cambiar al respaldo
    let cargado = false;
    const gl = capa.getMaplibreMap?.();
    gl?.once('load', () => { cargado = true; });
    const vigilante = setTimeout(() => {
        if (cargado || !mapa.getContainer()) return;
        try { mapa.removeLayer(capa); } catch { /* ya no está */ }
        agregarRespaldo(mapa);
    }, ESPERA_MAPA_MS);

    return () => clearTimeout(vigilante);
};

const EnVivo = () => {
    const { asesores, conectado, ahora } = useSeguimientoEnVivo();

    const contenedorRef = useRef(null);
    const mapaRef       = useRef(null);
    const marcadoresRef = useRef({});
    const centradoRef   = useRef(false);

    // ── Crear el mapa una sola vez ──────────────────────────────────────────
    useEffect(() => {
        const mapa = L.map(contenedorRef.current, { zoomControl: true }).setView(CENTRO_TALARA, 13);
        const cancelarVigilante = agregarMapaBase(mapa);
        mapaRef.current = mapa;

        // El contenedor puede cambiar de tamaño (sidebar colapsable)
        const ro = new ResizeObserver(() => mapa.invalidateSize());
        ro.observe(contenedorRef.current);

        return () => { cancelarVigilante(); ro.disconnect(); mapa.remove(); mapaRef.current = null; marcadoresRef.current = {}; };
    }, []);

    const lista = useMemo(
        () => Object.values(asesores)
            .map(a => ({ ...a, estado: estadoAsesor(a, ahora) }))
            .sort((x, y) => x.nombre.localeCompare(y.nombre)),
        [asesores, ahora]
    );

    // ── Sincronizar marcadores con lo recibido ──────────────────────────────
    useEffect(() => {
        const mapa = mapaRef.current;
        if (!mapa) return;

        lista.forEach(a => {
            if (a.lat == null || a.lng == null) return;
            let m = marcadoresRef.current[a.asesor_id];
            if (!m) {
                m = L.marker([a.lat, a.lng]).addTo(mapa);
                marcadoresRef.current[a.asesor_id] = m;
            } else {
                m.setLatLng([a.lat, a.lng]);
            }
            m.setIcon(icono(a, a.estado));
            m.bindPopup(popup(a, a.estado, ahora));
        });

        // Al llegar la primera ubicación, encuadrar el mapa
        const conPos = lista.filter(a => a.lat != null);
        if (!centradoRef.current && conPos.length > 0) {
            centradoRef.current = true;
            mapa.fitBounds(L.latLngBounds(conPos.map(a => [a.lat, a.lng])), { padding: [60, 60], maxZoom: 16 });
        }
    }, [lista, ahora]);

    const enfocar = (a) => {
        if (a.lat == null) return;
        mapaRef.current?.flyTo([a.lat, a.lng], 17, { duration: 0.8 });
        marcadoresRef.current[a.asesor_id]?.openPopup();
    };

    const verTodos = () => {
        const conPos = lista.filter(a => a.lat != null);
        if (conPos.length) mapaRef.current?.fitBounds(L.latLngBounds(conPos.map(a => [a.lat, a.lng])), { padding: [60, 60], maxZoom: 16 });
    };

    const enVivo = lista.filter(a => a.estado === 'EN_VIVO').length;

    return (
        <div className="container mx-auto p-6 transition-colors">
            <PageHeader title="Seguimiento en vivo" subtitle="Ubicación en tiempo real de los asesores" icon={MapPinned} />

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                {/* ── Lista ───────────────────────────────────────────────── */}
                <aside className="lg:col-span-1 bg-white dark:bg-dark-surface rounded-2xl border border-slate-100 dark:border-dark-border shadow-sm flex flex-col max-h-[70vh] lg:max-h-[calc(100vh-220px)]">
                    <div className="p-4 border-b border-slate-100 dark:border-dark-border space-y-2">
                        <div className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider ${conectado ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-dark-text-muted'}`}>
                            {conectado ? <Wifi size={14} /> : <WifiOff size={14} />}
                            {conectado ? 'Conectado' : 'Conectando…'}
                        </div>
                        <p className="text-sm font-black text-slate-800 dark:text-dark-text">
                            {enVivo} en vivo <span className="text-slate-400 dark:text-dark-text-muted font-bold">/ {lista.length} vistos</span>
                        </p>
                        {lista.length > 0 && (
                            <button onClick={verTodos} className="flex items-center gap-1.5 text-[11px] font-black uppercase text-brand-red dark:text-brand-gold hover:underline">
                                <Crosshair size={13} /> Ver a todos
                            </button>
                        )}
                    </div>

                    <ul className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-dark-border">
                        {lista.length === 0 && (
                            <li className="p-6 text-center text-xs text-slate-400 dark:text-dark-text-muted">
                                Esperando ubicaciones… Los asesores aparecen cuando tienen el sistema abierto (envían su posición cada ~20 s).
                            </li>
                        )}
                        {lista.map(a => (
                            <li key={a.asesor_id}>
                                <button onClick={() => enfocar(a)} disabled={a.lat == null}
                                    className="w-full text-left p-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-dark-surface-alt disabled:cursor-default transition-colors">
                                    <span className="shrink-0 w-9 h-9 rounded-full text-white text-xs font-black flex items-center justify-center"
                                        style={{ background: ESTILO[a.estado].color }}>
                                        {iniciales(a.nombre)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-bold text-slate-800 dark:text-dark-text truncate">{a.nombre}</span>
                                        <span className="block text-[11px] text-slate-400 dark:text-dark-text-muted">
                                            {haceCuanto(a.recibido, ahora)}
                                            {esAproximada(a) && <span className="ml-1 font-bold text-amber-600 dark:text-amber-400">· aproximada</span>}
                                        </span>
                                    </span>
                                    <span className={`shrink-0 px-2 py-0.5 rounded-md border text-[9px] font-black uppercase ${ESTILO[a.estado].badge}`}>
                                        {ESTILO[a.estado].label}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </aside>

                {/* ── Mapa ────────────────────────────────────────────────── */}
                <div className="lg:col-span-3 rounded-2xl overflow-hidden border border-slate-100 dark:border-dark-border shadow-sm">
                    {/* Controles de Leaflet minimalistas */}
                    <style>{`
                        .seguimiento-mapa .leaflet-control-zoom { border: none; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
                        .seguimiento-mapa .leaflet-control-zoom a { color: #111; border-color: #eee; }
                        .seguimiento-mapa .leaflet-control-attribution { background: rgba(255,255,255,.7); font-size: 9px; }
                        .seguimiento-mapa { background: #f2f3f4; }
                    `}</style>
                    <div ref={contenedorRef} className="seguimiento-mapa w-full h-[60vh] lg:h-[calc(100vh-220px)] z-0" />
                </div>
            </div>

            <p className="mt-3 text-[11px] text-slate-400 dark:text-dark-text-muted">
                No se guarda ningún historial: solo se ve la posición mientras el asesor tiene el sistema abierto.
                Punto verde = en vivo · Gris = sin señal hace más de 2 min (cerró la app o perdió conexión) · Rojo = desactivó su ubicación.
                "Aproximada" = sin GPS (PC o wifi): puede marcar otra ciudad; en el celular con GPS la ubicación es exacta.
            </p>
        </div>
    );
};

export default EnVivo;
