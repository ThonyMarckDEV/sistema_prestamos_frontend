import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPinned, Search, Maximize2, ChevronDown, Info, Radio } from 'lucide-react';
import imgAsesorHombre from 'assets/img/asesor-moto-hombre.png';
import imgAsesorMujer from 'assets/img/asesor-moto-mujer.png';
import { useSeguimientoEnVivo, estadoAsesor } from 'hooks/Seguimiento/useSeguimientoEnVivo';

const CENTRO_TALARA = [-4.5772, -81.2719];

const ESTILO = {
    EN_VIVO:     { color: '#16a34a', label: 'En vivo' },
    SIN_SENAL:   { color: '#94a3b8', label: 'Sin señal' },
    DESACTIVADA: { color: '#dc2626', label: 'Desactivada' },
};

const FILTROS = [
    { id: 'TODOS',       label: 'Todos' },
    { id: 'EN_VIVO',     label: 'En vivo' },
    { id: 'SIN_SENAL',   label: 'Sin señal' },
    { id: 'DESACTIVADA', label: 'Apagada' },
];

/** Escapa texto para meterlo en el HTML del marcador/popup de Leaflet. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const iniciales = (nombre = '') =>
    nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

const haceCuanto = (fecha, ahora) => {
    const s = Math.max(0, Math.round((ahora - fecha.getTime()) / 1000));
    if (s < 60) return `${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${Math.round(m / 60)} h`;
};

/** MASCULINO o sin dato → hombre; FEMENINO → mujer. Si no carga, iniciales. */
const imagenAsesor = (sexo) =>
    String(sexo || '').toUpperCase() === 'FEMENINO' ? imgAsesorMujer : imgAsesorHombre;

/** Precisión peor que esto = ubicación aproximada (PC / wifi / sin GPS). */
const PRECISION_APROX_M = 1000;
const esAproximada = (a) => a.precision != null && a.precision > PRECISION_APROX_M;

const primerNombre = (nombre = '') => nombre.split(/\s+/).filter(Boolean)[0] || '';

const icono = (a, estado, seleccionado) => {
    const color   = ESTILO[estado].color;
    const apagado = estado !== 'EN_VIVO';
    const filtro  = `filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))${apagado ? ' grayscale(1)' : ''};${apagado ? 'opacity:.55;' : ''}`;
    const anillo  = seleccionado ? `outline:2px solid ${color};outline-offset:1px;` : '';
    return L.divIcon({
        className: '',
        iconSize: [40, 54],
        iconAnchor: [20, 40],
        popupAnchor: [0, -38],
        html: `
            <div style="position:relative;width:40px;display:flex;flex-direction:column;align-items:center">
                <img src="${imagenAsesor(a.sexo)}" alt=""
                     style="width:38px;height:38px;object-fit:contain;${filtro}"
                     onerror="this.style.display='none';this.nextElementSibling.style.display='block'"/>
                <div style="display:none;width:26px;height:26px;margin:6px 0;border-radius:9999px;background:#0f172a;
                            color:#fff;font:800 10px/26px system-ui,sans-serif;text-align:center;
                            border:2px solid #fff">${esc(iniciales(a.nombre))}</div>
                <div style="margin-top:-3px;display:flex;align-items:center;gap:4px;padding:1px 6px;border-radius:9999px;
                            background:#fff;color:#0f172a;font:700 9.5px/13px system-ui,sans-serif;white-space:nowrap;
                            box-shadow:0 1px 3px rgba(0,0,0,.25);${anillo}">
                    <span style="width:6px;height:6px;border-radius:9999px;background:${color}"></span>${esc(primerNombre(a.nombre))}
                </div>
            </div>`,
    });
};

const popup = (a, estado, ahora) => `
    <div style="font:12px/1.45 system-ui,sans-serif;min-width:180px;color:#0f172a">
        <div style="font-weight:700;font-size:13px">${esc(a.nombre)}</div>
        <div style="color:#64748b;margin-bottom:6px">${esc(a.usuario)}</div>
        <div style="display:flex;align-items:center;gap:6px">
            <span style="width:7px;height:7px;border-radius:9999px;background:${ESTILO[estado].color}"></span>
            <span style="font-weight:600">${ESTILO[estado].label}</span>
            <span style="color:#94a3b8">· hace ${haceCuanto(a.recibido, ahora)}</span>
        </div>
        ${a.precision ? `<div style="color:#64748b">Precisión ±${Math.round(a.precision)} m</div>` : ''}
        ${a.velocidad ? `<div style="color:#64748b">${Math.round(a.velocidad * 3.6)} km/h</div>` : ''}
        ${esAproximada(a) ? `<div style="color:#b45309;margin-top:2px">Ubicación aproximada (sin GPS)</div>` : ''}
        <a href="https://www.google.com/maps?q=${Number(a.lat)},${Number(a.lng)}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;margin-top:8px;font-weight:600">Abrir en Google Maps →</a>
    </div>`;

const Punto = ({ estado, className = '' }) => (
    <span className={`relative inline-flex w-2 h-2 shrink-0 ${className}`}>
        {estado === 'EN_VIVO' && <span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ background: ESTILO[estado].color }} />}
        <span className="relative w-2 h-2 rounded-full" style={{ background: ESTILO[estado].color }} />
    </span>
);

const EnVivo = () => {
    const { asesores, conectado, ahora } = useSeguimientoEnVivo();

    const contenedorRef = useRef(null);
    const mapaRef       = useRef(null);
    const marcadoresRef = useRef({});
    const centradoRef   = useRef(false);

    const [busqueda, setBusqueda]         = useState('');
    const [filtro, setFiltro]             = useState('TODOS');
    const [seleccionado, setSeleccionado] = useState(null);
    const [panelAbierto, setPanelAbierto] = useState(true);
    const [verAyuda, setVerAyuda]         = useState(false);

    // ── Crear el mapa una sola vez ──────────────────────────────────────────
    useEffect(() => {
        const mapa = L.map(contenedorRef.current, { zoomControl: false, attributionControl: true })
            .setView(CENTRO_TALARA, 13);
        L.control.zoom({ position: 'bottomright' }).addTo(mapa);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap',
        }).addTo(mapa);
        mapaRef.current = mapa;

        // El contenedor puede cambiar de tamaño (sidebar colapsable)
        const ro = new ResizeObserver(() => mapa.invalidateSize());
        ro.observe(contenedorRef.current);

        return () => { ro.disconnect(); mapa.remove(); mapaRef.current = null; marcadoresRef.current = {}; };
    }, []);

    const lista = useMemo(
        () => Object.values(asesores)
            .map(a => ({ ...a, estado: estadoAsesor(a, ahora) }))
            .sort((x, y) => x.nombre.localeCompare(y.nombre)),
        [asesores, ahora]
    );

    const conteo = useMemo(() => {
        const c = { TODOS: lista.length, EN_VIVO: 0, SIN_SENAL: 0, DESACTIVADA: 0 };
        lista.forEach(a => { c[a.estado] += 1; });
        return c;
    }, [lista]);

    const visibles = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        return lista.filter(a =>
            (filtro === 'TODOS' || a.estado === filtro) &&
            (!q || a.nombre.toLowerCase().includes(q) || String(a.usuario || '').toLowerCase().includes(q))
        );
    }, [lista, filtro, busqueda]);

    // ── Sincronizar marcadores con lo recibido ──────────────────────────────
    useEffect(() => {
        const mapa = mapaRef.current;
        if (!mapa) return;

        lista.forEach(a => {
            if (a.lat == null || a.lng == null) return;
            let m = marcadoresRef.current[a.asesor_id];
            if (!m) {
                m = L.marker([a.lat, a.lng]).addTo(mapa);
                m.on('click', () => setSeleccionado(a.asesor_id));
                marcadoresRef.current[a.asesor_id] = m;
            } else {
                m.setLatLng([a.lat, a.lng]);
            }
            m.setIcon(icono(a, a.estado, seleccionado === a.asesor_id));
            m.setZIndexOffset(seleccionado === a.asesor_id ? 1000 : 0);
            // Actualizar el contenido sin cerrar el popup si está abierto
            if (m.getPopup()) m.setPopupContent(popup(a, a.estado, ahora));
            else m.bindPopup(popup(a, a.estado, ahora), { closeButton: false });
        });

        // Al llegar la primera ubicación, encuadrar el mapa
        const conPos = lista.filter(a => a.lat != null);
        if (!centradoRef.current && conPos.length > 0) {
            centradoRef.current = true;
            mapa.fitBounds(L.latLngBounds(conPos.map(a => [a.lat, a.lng])), { padding: [60, 60], maxZoom: 16 });
        }
    }, [lista, ahora, seleccionado]);

    const enfocar = (a) => {
        if (a.lat == null) return;
        setSeleccionado(a.asesor_id);
        mapaRef.current?.flyTo([a.lat, a.lng], 17, { duration: 0.8 });
        marcadoresRef.current[a.asesor_id]?.openPopup();
        // En el celular, cerrar el panel para ver el mapa
        if (window.matchMedia('(max-width: 1023px)').matches) setPanelAbierto(false);
    };

    const verTodos = () => {
        const conPos = lista.filter(a => a.lat != null);
        setSeleccionado(null);
        mapaRef.current?.closePopup();
        if (conPos.length) mapaRef.current?.fitBounds(L.latLngBounds(conPos.map(a => [a.lat, a.lng])), { padding: [60, 60], maxZoom: 16 });
    };

    return (
        <div className="p-3 sm:p-6 transition-colors">
            {/* ── Encabezado ──────────────────────────────────────────────── */}
            <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-dark-surface-alt text-slate-700 dark:text-dark-text">
                        <MapPinned size={20} />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-lg font-bold text-slate-900 dark:text-dark-text leading-tight">Seguimiento en vivo</h1>
                        <p className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-dark-text-muted">
                            <Punto estado={conectado ? 'EN_VIVO' : 'SIN_SENAL'} />
                            {conectado ? 'Conectado' : 'Conectando…'}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── Mapa a pantalla completa con panel flotante ─────────────── */}
            <div className="seg-mapa relative h-[calc(100vh-170px)] min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-dark-border bg-slate-100 dark:bg-dark-surface">
                {/* En el celular el panel va abajo: subir zoom/atribución para que no queden tapados */}
                <style>{`
                    @media (max-width: 1023px) { .seg-mapa .leaflet-bottom.leaflet-right { margin-bottom: 72px; } }
                    .seg-mapa .leaflet-popup-content-wrapper { border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,.15); }
                `}</style>
                <div ref={contenedorRef} className="absolute inset-0 z-0" />

                {/* Panel de asesores */}
                <aside className={`absolute z-[500] left-3 right-3 bottom-3 lg:right-auto lg:bottom-auto lg:top-3 lg:w-80
                    flex flex-col rounded-xl bg-white/95 dark:bg-dark-surface/95 backdrop-blur border border-slate-200 dark:border-dark-border shadow-lg
                    ${panelAbierto ? 'max-h-[55%] lg:max-h-[calc(100%-24px)]' : ''}`}>

                    <button
                        onClick={() => setPanelAbierto(v => !v)}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                        <span className="flex items-baseline gap-1.5">
                            <span className="text-2xl font-bold text-slate-900 dark:text-dark-text tabular-nums">{conteo.EN_VIVO}</span>
                            <span className="text-sm text-slate-500 dark:text-dark-text-muted">en vivo de {conteo.TODOS}</span>
                        </span>
                        <ChevronDown size={18} className={`text-slate-400 transition-transform ${panelAbierto ? 'rotate-180' : ''}`} />
                    </button>

                    {panelAbierto && (
                        <>
                            <div className="px-3 pb-3 space-y-2">
                                <div className="relative">
                                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        value={busqueda}
                                        onChange={e => setBusqueda(e.target.value)}
                                        placeholder="Buscar asesor"
                                        className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-dark-surface-alt text-slate-800 dark:text-dark-text placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-dark-border"
                                    />
                                </div>
                                {/* Control segmentado: 4 partes iguales, sin scroll */}
                                <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-dark-surface-alt">
                                    {FILTROS.map(f => (
                                        <button
                                            key={f.id}
                                            onClick={() => setFiltro(f.id)}
                                            className={`min-w-0 px-1 py-1.5 rounded-md text-[11px] leading-tight font-medium transition-colors
                                                ${filtro === f.id
                                                    ? 'bg-white dark:bg-dark-surface text-slate-900 dark:text-dark-text shadow-sm'
                                                    : 'text-slate-500 dark:text-dark-text-muted hover:text-slate-800 dark:hover:text-dark-text'}`}
                                        >
                                            <span className="block truncate">{f.label}</span>
                                            <span className="block tabular-nums opacity-60">{conteo[f.id]}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <ul className="flex-1 overflow-y-auto border-t border-slate-100 dark:border-dark-border py-1">
                                {lista.length === 0 && (
                                    <li className="px-6 py-10 text-center">
                                        <Radio size={28} className="mx-auto mb-3 text-slate-300 dark:text-dark-text-muted animate-pulse" />
                                        <p className="text-sm font-medium text-slate-600 dark:text-dark-text">Esperando ubicaciones</p>
                                        <p className="text-xs text-slate-400 dark:text-dark-text-muted mt-1">
                                            Los asesores aparecen cuando tienen el sistema abierto.
                                        </p>
                                    </li>
                                )}
                                {lista.length > 0 && visibles.length === 0 && (
                                    <li className="px-6 py-8 text-center text-xs text-slate-400 dark:text-dark-text-muted">Sin resultados</li>
                                )}
                                {visibles.map(a => (
                                    <li key={a.asesor_id}>
                                        <button
                                            onClick={() => enfocar(a)}
                                            disabled={a.lat == null}
                                            className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors disabled:cursor-default
                                                ${seleccionado === a.asesor_id
                                                    ? 'bg-slate-100 dark:bg-dark-surface-alt'
                                                    : 'hover:bg-slate-50 dark:hover:bg-dark-surface-alt/60'}`}
                                        >
                                            <Punto estado={a.estado} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm text-slate-800 dark:text-dark-text truncate">{a.nombre}</span>
                                                {esAproximada(a) && (
                                                    <span className="block text-[11px] text-amber-600 dark:text-amber-400">Ubicación aproximada</span>
                                                )}
                                            </span>
                                            <span className="shrink-0 text-[11px] text-slate-400 dark:text-dark-text-muted tabular-nums">
                                                {haceCuanto(a.recibido, ahora)}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>

                            <div className="border-t border-slate-100 dark:border-dark-border px-4 py-2">
                                <button
                                    onClick={() => setVerAyuda(v => !v)}
                                    className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-dark-text-muted hover:text-slate-600 dark:hover:text-dark-text"
                                >
                                    <Info size={12} /> ¿Cómo funciona?
                                </button>
                                {verAyuda && (
                                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-dark-text-muted">
                                        No se guarda historial: solo se ve la posición mientras el asesor tiene el sistema abierto (envía cada ~20 s).
                                        Sin señal = no envía hace más de 2 min. Apagada = desactivó su ubicación.
                                        Aproximada = sin GPS (PC o wifi).
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                </aside>

                {/* Ver a todos */}
                {lista.length > 0 && (
                    <button
                        onClick={verTodos}
                        title="Ver a todos"
                        className="absolute z-[500] top-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-dark-surface border border-slate-200 dark:border-dark-border shadow-md text-xs font-semibold text-slate-700 dark:text-dark-text hover:bg-slate-50 dark:hover:bg-dark-surface-alt"
                    >
                        <Maximize2 size={14} /> <span className="hidden sm:inline">Ver todos</span>
                    </button>
                )}

                {/* Leyenda */}
                <div className="hidden lg:flex absolute z-[500] bottom-3 left-1/2 -translate-x-1/2 items-center gap-4 px-3 py-1.5 rounded-full bg-white/95 dark:bg-dark-surface/95 backdrop-blur border border-slate-200 dark:border-dark-border shadow-sm text-[11px] text-slate-600 dark:text-dark-text-muted">
                    {Object.entries(ESTILO).map(([k, v]) => (
                        <span key={k} className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full" style={{ background: v.color }} /> {v.label}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default EnVivo;
