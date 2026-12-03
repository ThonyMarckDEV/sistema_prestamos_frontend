import React, { useEffect, useRef } from 'react';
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
 * Chrome 144+ trae el elemento nativo <geolocation>: un botón del propio navegador
 * que, a diferencia de navigator.geolocation, puede volver a pedir el permiso aunque
 * el usuario lo haya bloqueado antes (flujo de recuperación de Chrome).
 * Navegadores sin soporte (Safari, Chrome viejo...) usan el botón normal.
 */
const SOPORTA_GEO_NATIVO = typeof window !== 'undefined' && 'HTMLGeolocationElement' in window;

const BotonUbicacionNativo = ({ onUbicacion, children }) => {
    const ref = useRef(null);
    const cb = useRef(onUbicacion);
    cb.current = onUbicacion;

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        // 'location' se dispara al obtener la posición (o al fallar); en cualquier
        // caso el hook re-verifica el permiso y la posición.
        const alResponder = () => cb.current?.();
        el.addEventListener('location', alResponder);
        el.addEventListener('promptdismiss', alResponder);
        return () => {
            el.removeEventListener('location', alResponder);
            el.removeEventListener('promptdismiss', alResponder);
        };
    }, []);

    return (
        <div>
            {/* Chrome exige fondo sólido y buen contraste (sin opacity ni transform) */}
            {React.createElement('geolocation', {
                ref,
                style: {
                    display: 'block',
                    width: '100%',
                    padding: '16px',
                    fontSize: '15px',
                    fontWeight: 900,
                    borderRadius: '12px',
                    backgroundColor: '#7f1d1d',
                    color: '#ffffff',
                    border: 'none',
                },
            })}
            {children}
        </div>
    );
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
    // El botón nativo de Chrome sirve solo para el PERMISO (pedirlo o recuperarlo
    // si se bloqueó). Si lo que falta es el GPS del celular, va el botón de siempre.
    const usarNativo = SOPORTA_GEO_NATIVO && (pedir || (estado === 'bloqueada' && motivo === 'DENEGADA'));

    return createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/80 dark:bg-black/90 backdrop-blur-sm">
            <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-dark-surface rounded-2xl shadow-2xl border border-transparent dark:border-dark-border">
                <div className={`p-6 text-center ${pedir || c.icono === 'cargando' ? 'bg-slate-800' : 'bg-red-900'} text-white rounded-t-2xl`}>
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

                    {usarNativo && (
                        <BotonUbicacionNativo onUbicacion={activar}>
                            {motivo === 'DENEGADA' && !pedir && (
                                <p className="text-center text-[11px] text-slate-400 dark:text-dark-text-muted mt-2">
                                    Toca este botón para volver a permitirla. Si no funciona, sigue los pasos de arriba.
                                </p>
                            )}
                        </BotonUbicacionNativo>
                    )}

                    {c.boton && !(usarNativo && pedir) && (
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
