import { useEffect, useState } from 'react';
import 'js/echo';

const CANAL  = 'seguimiento.asesores';
const EVENTO = '.ubicacion.actualizada';

/** Sin señal por más de esto → "sin señal reciente". */
export const SIN_SENAL_MS = 2 * 60 * 1000;

/**
 * Escucha en vivo las ubicaciones de los asesores (websocket, canal privado).
 * No hay historial ni BD: el mapa se llena a medida que los asesores envían
 * su posición (cada ~20 s mientras tienen la app abierta).
 *
 * asesores: { [asesor_id]: { ...payload, recibido: Date } }
 */
export const useSeguimientoEnVivo = () => {
    const [asesores, setAsesores]   = useState({});
    const [conectado, setConectado] = useState(false);
    const [ahora, setAhora]         = useState(Date.now());

    useEffect(() => {
        const canal = window.Echo.private(CANAL);

        canal.listen(EVENTO, (e) => {
            setAsesores(prev => ({
                ...prev,
                [e.asesor_id]: {
                    ...prev[e.asesor_id],
                    ...e,
                    // si llega "sin ubicación" se conserva la última posición conocida
                    lat: e.activa ? e.lat : prev[e.asesor_id]?.lat ?? null,
                    lng: e.activa ? e.lng : prev[e.asesor_id]?.lng ?? null,
                    recibido: new Date(),
                },
            }));
        });

        // Estado de la suscripción (autorización del canal privado)
        canal.subscribed?.(() => setConectado(true));
        canal.error?.(() => setConectado(false));

        return () => { window.Echo.leave(CANAL); };
    }, []);

    // Reloj para recalcular "hace X s" y quién quedó sin señal
    useEffect(() => {
        const t = setInterval(() => setAhora(Date.now()), 5000);
        return () => clearInterval(t);
    }, []);

    return { asesores, conectado, ahora };
};

/** 'EN_VIVO' | 'SIN_SENAL' | 'DESACTIVADA' */
export const estadoAsesor = (a, ahora) => {
    if (!a.activa) return 'DESACTIVADA';
    return ahora - a.recibido.getTime() > SIN_SENAL_MS ? 'SIN_SENAL' : 'EN_VIVO';
};
