import React from 'react';
import { createPortal } from 'react-dom';
import { MapPin, MapPinOff, Loader2, RefreshCw, LogOut, Navigation } from 'lucide-react';
import { useAuth } from 'context/AuthContext';
import { useUbicacionObligatoria } from 'hooks/Seguimiento/useUbicacionObligatoria';

/**
 * 'android' | 'ios' (Safari) | 'ios_chrome' | 'pc' — para mostrar los pasos correctos.
 * En iPhone, Chrome (CriOS) maneja la ubicación desde los Ajustes del iPhone, no
 * desde la página, por eso tiene pasos propios.
 */
const plataforma = () => {
    const ua = navigator.userAgent || '';
    const esIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    if (esIOS) return /CriOS/i.test(ua) ? 'ios_chrome' : 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'pc';
};

/** Pasos para volver a permitir la ubicación cuando ya se rechazó. */
const PASOS_DENEGADA = {
    android: [
        'Toca los tres puntitos ⋮ (arriba a la derecha de Chrome).',
        'Entra a "Controles del sitio" (o "Permisos").',
        'En "Ubicación" elige "Permitir". (Si aparece "Restablecer permisos", tócalo y luego "Activar ubicación" aquí abajo.)',
        'Revisa que la ubicación del celular esté encendida (desliza el panel superior → "Ubicación").',
        'Vuelve aquí y toca "Ya lo activé".',
    ],
    ios: [
        'Toca "aA" (a la izquierda de la dirección) → "Configuración del sitio web".',
        'En "Ubicación" elige "Permitir".',
        'Si no aparece: abre Ajustes del iPhone → Privacidad y seguridad → Localización → actívala, y en "Safari" (o "Sitios web de Safari") elige "Al usar la app".',
        'Vuelve aquí y toca "Ya lo activé".',
    ],
    ios_chrome: [
        'Abre Ajustes del iPhone → baja hasta "Chrome".',
        'Entra a "Ubicación" y elige "Al usar la app" (y activa "Ubicación exacta").',
        'Si sigue sin funcionar: Ajustes → Privacidad y seguridad → Localización → actívala.',
        'Vuelve aquí y toca "Ya lo activé".',
    ],
    pc: [
        'Haz clic en el candado 🔒 que está junto a la dirección de la página.',
        'En "Ubicación" elige "Permitir".',
        'Vuelve aquí y haz clic en "Ya lo activé".',
    ],
};

const PASOS_GPS = {
    android: [
        'Desliza el panel superior del celular y activa "Ubicación".',
        'Si estás en un lugar cerrado, acércate a una ventana.',
        'Toca "Ya lo activé".',
    ],
    ios: [
        'Abre Ajustes del iPhone → Privacidad y seguridad → Localización y actívala.',
        'Si estás en un lugar cerrado, acércate a una ventana.',
        'Toca "Ya lo activé".',
    ],
    ios_chrome: [
        'Abre Ajustes del iPhone → Privacidad y seguridad → Localización y actívala.',
        'En la misma lista, entra a "Chrome" y elige "Al usar la app".',
        'Toca "Ya lo activé".',
    ],
    pc: [
        'Activa la ubicación del equipo (en Windows: Configuración → Privacidad → Ubicación).',
        'Haz clic en "Ya lo activé".',
    ],
};

const contenido = (estado, motivo, so) => {
    if (estado === 'verificando') return {
        icono: 'cargando', titulo: 'Activando tu ubicación…',
        texto: 'Si el navegador te pregunta, elige "Permitir".', pasos: [], boton: null,
    };
    if (estado === 'pedir_permiso') return {
        icono: 'pedir', titulo: 'Activa tu ubicación para continuar',
        texto: 'Al tocar el botón, tu navegador te preguntará si deseas compartir tu ubicación: elige "Permitir".',
        pasos: [], boton: 'Activar ubicación',
    };
    if (motivo === 'DENEGADA') return {
        icono: 'off', titulo: 'Rechazaste el permiso de ubicación',
        texto: 'El navegador ya no vuelve a preguntar solo: tienes que permitirlo tú desde los ajustes. Sigue estos pasos:',
        pasos: PASOS_DENEGADA[so], boton: 'Ya lo activé',
    };
    if (motivo === 'NO_SOPORTADA') return {
        icono: 'off', titulo: 'Este navegador no permite compartir ubicación',
        texto: 'Abre el sistema en Google Chrome (Android) o Safari (iPhone) actualizados.',
        pasos: [], boton: 'Reintentar',
    };
    if (motivo === 'INSEGURO') return {
        icono: 'off', titulo: 'Conexión no segura',
        texto: 'La ubicación solo funciona en la dirección segura (https://) del sistema.',
        pasos: [], boton: 'Reintentar',
    };
    return {
        icono: 'off', titulo: 'Tu ubicación está desactivada',
        texto: 'No pudimos obtener tu ubicación. Activa el GPS / ubicación de tu equipo:',
        pasos: PASOS_GPS[so], boton: 'Ya lo activé',
    };
};

/**
 * Para el rol ASESOR la ubicación es obligatoria: mientras no esté activa,
 * esta capa tapa toda la app. Para cualquier otro rol no hace nada.
 * La ubicación se envía por websocket al seguimiento en vivo (no se guarda).
 */
const UbicacionObligatoria = () => {
    const { role, logout } = useAuth();
    const esAsesor = role === 'asesor';
    const { estado, motivo, activar } = useUbicacionObligatoria(esAsesor);

    if (!esAsesor || estado === 'activa') return null;

    const c = contenido(estado, motivo, plataforma());
    const pedir = c.icono === 'pedir';

    return createPortal(
        // Móvil: hoja anclada abajo que sube desde el borde. PC: modal centrado.
        <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/80 dark:bg-black/90 backdrop-blur-sm">
            <style>{`
                @keyframes ubicacionSubir { from { transform: translateY(100%); } to { transform: translateY(0); } }
                .ubicacion-hoja { animation: ubicacionSubir .3s ease-out; }
                @media (min-width: 640px) { .ubicacion-hoja { animation: none; } }
            `}</style>
            <div className="ubicacion-hoja w-full sm:max-w-md max-h-[88vh] sm:max-h-[92vh] overflow-y-auto bg-white dark:bg-dark-surface rounded-t-3xl sm:rounded-2xl shadow-2xl border border-transparent dark:border-dark-border pb-[env(safe-area-inset-bottom)]">
                <div className={`relative px-6 pt-7 pb-6 sm:p-6 text-center ${pedir || c.icono === 'cargando' ? 'bg-slate-800' : 'bg-red-900'} text-white rounded-t-3xl sm:rounded-t-2xl`}>
                    <span className="sm:hidden absolute top-2.5 left-1/2 -translate-x-1/2 w-10 h-1.5 rounded-full bg-white/30" />
                    {c.icono === 'cargando' && <Loader2 size={40} className="mx-auto mb-3 animate-spin text-yellow-300" />}
                    {c.icono === 'pedir'    && <Navigation size={40} className="mx-auto mb-3 text-yellow-300" />}
                    {c.icono === 'off'      && <MapPinOff size={40} className="mx-auto mb-3 text-yellow-300" />}
                    <h2 className="text-lg font-black tracking-tight">{c.titulo}</h2>
                    <p className="text-sm text-white/80 mt-1">{c.texto}</p>
                </div>

                <div className="p-6 space-y-4">
                    {c.pasos.length > 0 && (
                        <ol className="space-y-2">
                            {c.pasos.map((p, i) => (
                                <li key={i} className="flex gap-3 text-sm text-slate-700 dark:text-dark-text">
                                    <span className="shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-brand-red-glow/20 text-red-900 dark:text-brand-gold text-xs font-black flex items-center justify-center">{i + 1}</span>
                                    {p}
                                </li>
                            ))}
                        </ol>
                    )}

                    <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-dark-surface-alt text-xs text-slate-500 dark:text-dark-text-muted">
                        <MapPin size={16} className="shrink-0 text-red-900 dark:text-brand-gold" />
                        Como asesor, debes tener tu ubicación activada para usar el sistema.
                    </div>

                    {c.boton && (
                        <button
                            onClick={activar}
                            className={`w-full ${pedir ? 'py-4 text-base' : 'py-3 text-sm'} bg-red-900 dark:bg-brand-red-glow text-white dark:text-black font-black uppercase tracking-wider rounded-xl hover:bg-red-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2`}
                        >
                            {pedir ? <Navigation size={18} /> : <RefreshCw size={16} />} {c.boton}
                        </button>
                    )}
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
