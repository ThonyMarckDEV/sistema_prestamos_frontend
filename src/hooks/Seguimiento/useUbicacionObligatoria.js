import { useCallback, useEffect, useRef, useState } from 'react';
import { enviarUbicacion } from 'services/seguimientoService';

/** Cada cuánto se toma y envía la ubicación mientras la app está abierta. */
const INTERVALO_MS = 20000;
/** Fallos seguidos (GPS apagado / sin señal) antes de bloquear la app. */
const FALLOS_PARA_BLOQUEAR = 2;

const OPCIONES_GPS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 };

/**
 * Ubicación OBLIGATORIA para el asesor.
 *
 * estado:
 *  - 'verificando' → pidiendo la ubicación por primera vez
 *  - 'activa'      → hay ubicación: se envía cada INTERVALO_MS
 *  - 'bloqueada'   → permiso denegado, GPS apagado o navegador sin soporte
 *
 * motivo (cuando está bloqueada): 'DENEGADA' | 'NO_DISPONIBLE' | 'NO_SOPORTADA' | 'INSEGURO'
 *
 * Si el asesor desactiva la ubicación después, vuelve a 'bloqueada' (se detecta
 * por el cambio de permiso, por el siguiente intento fallido o al volver a la pestaña).
 */
export const useUbicacionObligatoria = (habilitado) => {
    const [estado, setEstado] = useState(habilitado ? 'verificando' : 'activa');
    const [motivo, setMotivo] = useState(null);
    const [ultimaPosicion, setUltimaPosicion] = useState(null);

    const fallosRef      = useRef(0);
    const estadoRef      = useRef(estado);
    const motivoAvisado  = useRef(null); // evita reenviar el mismo "sin ubicación"
    const pidiendoRef    = useRef(false);

    const bloquear = useCallback((m) => {
        estadoRef.current = 'bloqueada';
        setEstado('bloqueada');
        setMotivo(m);
        // Avisar al jefe UNA vez por cada bloqueo (no se guarda en BD)
        if ((m === 'DENEGADA' || m === 'NO_DISPONIBLE') && motivoAvisado.current !== m) {
            motivoAvisado.current = m;
            enviarUbicacion({ activa: false, motivo: m }).catch(() => {});
        }
    }, []);

    const pedirUbicacion = useCallback(() => {
        if (!habilitado || pidiendoRef.current) return;

        if (!window.isSecureContext) return bloquear('INSEGURO');
        if (!('geolocation' in navigator)) return bloquear('NO_SOPORTADA');

        pidiendoRef.current = true;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                pidiendoRef.current = false;
                fallosRef.current = 0;
                motivoAvisado.current = null;
                estadoRef.current = 'activa';
                setEstado('activa');
                setMotivo(null);

                const { latitude, longitude, accuracy, speed, heading } = pos.coords;
                setUltimaPosicion({ lat: latitude, lng: longitude, precision: accuracy, en: new Date() });

                enviarUbicacion({
                    lat: latitude,
                    lng: longitude,
                    precision: accuracy ?? null,
                    velocidad: speed ?? null,
                    rumbo: Number.isFinite(heading) ? heading : null,
                }).catch(() => {}); // si falla el envío no se bloquea al asesor
            },
            (err) => {
                pidiendoRef.current = false;
                if (err.code === err.PERMISSION_DENIED) return bloquear('DENEGADA');

                // POSITION_UNAVAILABLE (GPS apagado) o TIMEOUT: tolerar un fallo aislado
                fallosRef.current += 1;
                if (fallosRef.current >= FALLOS_PARA_BLOQUEAR || estadoRef.current !== 'activa') {
                    bloquear('NO_DISPONIBLE');
                }
            },
            OPCIONES_GPS
        );
    }, [habilitado, bloquear]);

    useEffect(() => {
        if (!habilitado) return undefined;

        pedirUbicacion();
        const intervalo = setInterval(pedirUbicacion, INTERVALO_MS);

        // Al volver a la app (cambió de pestaña, desbloqueó el celular...) revisar al instante
        const alVolver = () => { if (document.visibilityState === 'visible') pedirUbicacion(); };
        document.addEventListener('visibilitychange', alVolver);

        // Si cambia el permiso del navegador (lo quita o lo vuelve a dar)
        let permiso = null;
        const alCambiarPermiso = () => {
            if (permiso?.state === 'denied') bloquear('DENEGADA');
            else pedirUbicacion();
        };
        navigator.permissions?.query({ name: 'geolocation' })
            .then((p) => { permiso = p; p.addEventListener('change', alCambiarPermiso); })
            .catch(() => {});

        return () => {
            clearInterval(intervalo);
            document.removeEventListener('visibilitychange', alVolver);
            permiso?.removeEventListener('change', alCambiarPermiso);
        };
    }, [habilitado, pedirUbicacion, bloquear]);

    return { estado, motivo, ultimaPosicion, reintentar: pedirUbicacion };
};
