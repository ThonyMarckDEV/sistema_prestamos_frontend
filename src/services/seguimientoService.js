import { fetchWithAuth } from 'js/authToken';
import API_BASE_URL from 'js/urlHelper';
import { handleResponse } from 'utilities/Responses/handleResponse';

const BASE_URL = `${API_BASE_URL}/api/seguimiento`;

/**
 * Envía la ubicación del asesor (se retransmite por websocket, NO se guarda).
 * - Con coordenadas: { lat, lng, precision, velocidad, rumbo }
 * - Sin ubicación:   { activa: false, motivo: 'DENEGADA' | 'NO_DISPONIBLE' }
 */
export const enviarUbicacion = async (data) => {
    const response = await fetchWithAuth(`${BASE_URL}/ubicacion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    return handleResponse(response);
};
