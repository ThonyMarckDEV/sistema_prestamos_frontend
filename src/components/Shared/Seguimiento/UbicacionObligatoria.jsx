import React from 'react';
import { createPortal } from 'react-dom';
import { MapPin, MapPinOff, Loader2, RefreshCw, LogOut } from 'lucide-react';
import { useAuth } from 'context/AuthContext';
import { useUbicacionObligatoria } from 'hooks/Seguimiento/useUbicacionObligatoria';

const MENSAJES = {
    DENEGADA: {
        titulo: 'Bloqueaste el permiso de ubicación',
        texto: 'Para usar el sistema tienes que permitir el acceso a tu ubicación.',
        pasos: [
            'Toca el candado 🔒 (o el ícono de ajustes) junto a la dirección de la página.',
            'En "Ubicación" elige "Permitir".',
            'Vuelve aquí y pulsa "Ya la activé".',
        ],
    },
    NO_DISPONIBLE: {
        titulo: 'Tu ubicación está desactivada',
        texto: 'No pudimos obtener tu ubicación. Activa el GPS / ubicación de tu celular.',
        pasos: [
            'Desliza el panel superior del celular y activa "Ubicación".',
            'Si estás en un lugar cerrado, acércate a una ventana.',
            'Pulsa "Ya la activé".',
        ],
    },
    NO_SOPORTADA: {
        titulo: 'Este navegador no permite compartir ubicación',
        texto: 'Abre el sistema en Google Chrome, Edge o Safari actualizados.',
        pasos: [],
    },
    INSEGURO: {
        titulo: 'Conexión no segura',
        texto: 'La ubicación solo funciona en la dirección segura (https://) del sistema.',
        pasos: [],
    },
};

/**
 * Para el rol ASESOR la ubicación es obligatoria: mientras no esté activa,
 * esta capa tapa toda la app. Para cualquier otro rol no hace nada.
 * La ubicación se envía por websocket al seguimiento en vivo (no se guarda).
 */
const UbicacionObligatoria = () => {
    const { role, logout } = useAuth();
    const esAsesor = role === 'asesor';
    const { estado, motivo, reintentar } = useUbicacionObligatoria(esAsesor);

    if (!esAsesor || estado === 'activa') return null;

    const verificando = estado === 'verificando';
    const msg = MENSAJES[motivo] ?? MENSAJES.NO_DISPONIBLE;

    return createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/80 dark:bg-black/90 backdrop-blur-sm">
            <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-dark-surface rounded-2xl shadow-2xl border border-transparent dark:border-dark-border">
                <div className={`p-6 text-center ${verificando ? 'bg-slate-800' : 'bg-red-900'} text-white rounded-t-2xl`}>
                    {verificando
                        ? <Loader2 size={40} className="mx-auto mb-3 animate-spin text-yellow-300" />
                        : <MapPinOff size={40} className="mx-auto mb-3 text-yellow-300" />}
                    <h2 className="text-lg font-black tracking-tight">
                        {verificando ? 'Activando tu ubicación…' : msg.titulo}
                    </h2>
                    <p className="text-sm text-white/80 mt-1">
                        {verificando
                            ? 'Si el navegador te pregunta, elige "Permitir".'
                            : msg.texto}
                    </p>
                </div>

                <div className="p-6 space-y-4">
                    {!verificando && msg.pasos.length > 0 && (
                        <ol className="space-y-2">
                            {msg.pasos.map((p, i) => (
                                <li key={i} className="flex gap-3 text-sm text-slate-700 dark:text-dark-text">
                                    <span className="shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-brand-red-glow/20 text-red-900 dark:text-brand-gold text-xs font-black flex items-center justify-center">{i + 1}</span>
                                    {p}
                                </li>
                            ))}
                        </ol>
                    )}

                    <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-dark-surface-alt text-xs text-slate-500 dark:text-dark-text-muted">
                        <MapPin size={16} className="shrink-0 text-red-900 dark:text-brand-gold" />
                        Como asesor, tu ubicación es obligatoria mientras usas el sistema. Solo se ve en tiempo real; no se guarda ningún historial.
                    </div>

                    <button
                        onClick={reintentar}
                        disabled={verificando}
                        className="w-full py-3 bg-red-900 dark:bg-brand-red-glow text-white dark:text-black text-sm font-black uppercase tracking-wider rounded-xl hover:bg-red-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <RefreshCw size={16} /> Ya la activé
                    </button>
                    <button
                        onClick={logout}
                        className="w-full py-2.5 text-slate-500 dark:text-dark-text-muted text-xs font-bold uppercase tracking-wider rounded-xl border border-slate-200 dark:border-dark-border hover:bg-slate-50 dark:hover:bg-dark-surface-alt transition-all flex items-center justify-center gap-2"
                    >
                        <LogOut size={14} /> Cerrar sesión
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default UbicacionObligatoria;
