import { useCallback, useEffect, useRef, useState } from 'react';
import { estadoTurno, validarPinTurno } from 'services/turnoAppService';
import { EVENTO_TURNO_REQUERIDO } from 'utilities/Plataforma/plataforma';

/** Revisión periódica por si el websocket se cae. */
const INTERVALO_MS = 30000;

/**
 * Web del ASESOR: queda bloqueada hasta que escriba el PIN del turno que abrió en la app.
 *
 * estado: 'verificando' | 'libre' | 'sin_turno' (no abrió turno en la app) | 'pedir_pin'
 *         | 'sin_ubicacion' (turno abierto pero apagó la ubicación en la app)
 *
 * Se vuelve a revisar: al cargar, cada 30 s, al volver a la pestaña, cuando la app
 * abre/cierra el turno o apaga/prende la ubicación (websocket, canal privado del usuario)
 * y cuando cualquier petición responde 423 (TURNO_REQUERIDO / UBICACION_REQUERIDA).
 */
export const useTurnoApp = (habilitado, usuarioId) => {
    const [estado, setEstado]     = useState(habilitado ? 'verificando' : 'libre');
    const [enviando, setEnviando] = useState(false);
    const [error, setError]       = useState(null);
    const consultando = useRef(false);

    const revisar = useCallback(async () => {
        if (!habilitado || consultando.current) return;
        consultando.current = true;
        try {
            const { data } = await estadoTurno();
            if (data.requiere_pin) setEstado(data.turno_abierto ? 'pedir_pin' : 'sin_turno');
            else if (data.ubicacion_requerida) setEstado('sin_ubicacion');
            else setEstado('libre');
        } catch {
            /* sin conexión: se mantiene el estado actual */
        } finally {
            consultando.current = false;
        }
    }, [habilitado]);

    useEffect(() => {
        if (!habilitado) { setEstado('libre'); return undefined; }

        revisar();
        const intervalo = setInterval(revisar, INTERVALO_MS);
        const alVolver  = () => { if (document.visibilityState === 'visible') revisar(); };
        document.addEventListener('visibilitychange', alVolver);
        window.addEventListener(EVENTO_TURNO_REQUERIDO, revisar);

        // La app abrió o cerró el turno → reaccionar al instante
        const canal = usuarioId && window.Echo ? `App.Models.User.${usuarioId}` : null;
        if (canal) window.Echo.private(canal).listen('.turno.actualizado', revisar);

        return () => {
            clearInterval(intervalo);
            document.removeEventListener('visibilitychange', alVolver);
            window.removeEventListener(EVENTO_TURNO_REQUERIDO, revisar);
            // OJO: no se hace leave del canal; lo comparte la campanita de notificaciones
            if (canal) window.Echo.private(canal).stopListening('.turno.actualizado', revisar);
        };
    }, [habilitado, usuarioId, revisar]);

    const enviarPin = useCallback(async (pin) => {
        setEnviando(true);
        setError(null);
        try {
            await validarPinTurno(pin);
            setEstado('libre');
            revisar(); // por si además tiene la ubicación apagada en la app
            return true;
        } catch (e) {
            setError(e?.message || 'No se pudo validar el PIN.');
            revisar(); // por si el turno se cerró mientras escribía
            return false;
        } finally {
            setEnviando(false);
        }
    }, [revisar]);

    return { estado, enviando, error, setError, enviarPin, revisar };
};
