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
 *  - 'verificando'   → revisando permiso / obteniendo la primera ubicación
 *  - 'pedir_permiso' → el navegador aún no preguntó: se muestra NUESTRO modal con
 *                      el botón "Activar ubicación". El aviso del navegador solo
 *                      aparece cuando el asesor lo toca (así no lo rechaza por reflejo).
 *  - 'activa'        → hay ubicación: se envía cada INTERVALO_MS
 *  - 'bloqueada'     → permiso denegado, GPS apagado o navegador sin soporte
 *
 * motivo (bloqueada): 'DENEGADA' | 'NO_DISPONIBLE' | 'NO_SOPORTADA' | 'INSEGURO'
 *
 * OJO: si el asesor ya RECHAZÓ el aviso del navegador, ninguna página puede volver
 * a mostrarlo; solo él puede permitirlo desde los ajustes del sitio (el modal le
 * muestra los pasos según su celular).
 */
export const useUbicacionObligatoria = (habilitado) => {
    const [estado, setEstado] = useState(habilitado ? 'verificando' : 'activa');
    const [motivo, setMotivo] = useState(null);
    const [ultimaPosicion, setUltimaPosicion] = useState(null);

    const fallosRef     = useRef(0);
    const estadoRef     = useRef(estado);
    const motivoAvisado = useRef(null);   // evita reenviar el mismo "sin ubicación"
    const pidiendoRef   = useRef(false);
    const permisoRef    = useRef(null);   // 'granted' | 'prompt' | 'denied' | null (desconocido)

    const cambiarEstado = useCallback((e, m = null) => {
        estadoRef.current = e;
        setEstado(e);
        setMotivo(m);
    }, []);

    const bloquear = useCallback((m) => {
        cambiarEstado('bloqueada', m);
        // Avisar al jefe UNA vez por cada bloqueo (no se guarda en BD)
        if ((m === 'DENEGADA' || m === 'NO_DISPONIBLE') && motivoAvisado.current !== m) {
            motivoAvisado.current = m;
            enviarUbicacion({ activa: false, motivo: m }).catch(() => {});
        }
    }, [cambiarEstado]);

    /** Pide la ubicación al GPS. Si el permiso aún no se dio, el navegador muestra su aviso. */
    const obtenerUbicacion = useCallback(() => {
        if (!habilitado || pidiendoRef.current) return;

        if (!window.isSecureContext) return bloquear('INSEGURO');
        if (!('geolocation' in navigator)) return bloquear('NO_SOPORTADA');

        pidiendoRef.current = true;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                pidiendoRef.current = false;
                fallosRef.current = 0;
                motivoAvisado.current = null;
                permisoRef.current = 'granted';
                cambiarEstado('activa');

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
                if (err.code === err.PERMISSION_DENIED) {
                    permisoRef.current = 'denied';
                    return bloquear('DENEGADA');
                }
                // POSITION_UNAVAILABLE (GPS apagado) o TIMEOUT: tolerar un fallo aislado
                fallosRef.current += 1;
                if (fallosRef.current >= FALLOS_PARA_BLOQUEAR || estadoRef.current !== 'activa') {
                    bloquear('NO_DISPONIBLE');
                }
            },
            OPCIONES_GPS
        );
    }, [habilitado, bloquear, cambiarEstado]);

    /**
     * Revisión automática (al abrir, cada 20 s, al volver a la app).
     * Si el navegador todavía no preguntó ('prompt'), NO pide la ubicación solo:
     * muestra el modal y espera a que el asesor toque "Activar ubicación".
     */
    const revisar = useCallback(() => {
        if (!habilitado) return;
        if (permisoRef.current === 'prompt') return cambiarEstado('pedir_permiso');
        if (permisoRef.current === 'denied') return bloquear('DENEGADA');
        obtenerUbicacion(); // 'granted' o navegador sin Permissions API
    }, [habilitado, obtenerUbicacion, bloquear, cambiarEstado]);

    useEffect(() => {
        if (!habilitado) return undefined;

        let permiso = null;
        let cancelado = false;

        const alCambiarPermiso = () => {
            permisoRef.current = permiso.state;
            revisar();
        };

        // Estado inicial del permiso (si el navegador lo soporta)
        const iniciar = async () => {
            try {
                permiso = await navigator.permissions?.query({ name: 'geolocation' });
                if (permiso && !cancelado) {
                    permisoRef.current = permiso.state;
                    permiso.addEventListener('change', alCambiarPermiso);
                }
            } catch { /* sin Permissions API: se pide directo */ }
            if (!cancelado) revisar();
        };
        iniciar();

        const intervalo = setInterval(revisar, INTERVALO_MS);

        // Al volver a la app (cambió de pestaña, desbloqueó el celular, volvió de Ajustes...)
        const alVolver = () => { if (document.visibilityState === 'visible') revisar(); };
        document.addEventListener('visibilitychange', alVolver);

        return () => {
            cancelado = true;
            clearInterval(intervalo);
            document.removeEventListener('visibilitychange', alVolver);
            permiso?.removeEventListener('change', alCambiarPermiso);
        };
    }, [habilitado, revisar]);

    /**
     * Botón del modal ("Activar ubicación" / "Ya la activé").
     * Lo llama el asesor con un toque, así el navegador sí muestra su aviso
     * cuando el permiso todavía no se decidió.
     */
    const activar = useCallback(() => {
        cambiarEstado('verificando');
        obtenerUbicacion();
    }, [cambiarEstado, obtenerUbicacion]);

    return { estado, motivo, ultimaPosicion, activar };
};
