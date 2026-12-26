import { fetchWithAuth } from 'js/authToken';
import API_BASE_URL from 'js/urlHelper';
import { handleResponse } from 'utilities/Responses/handleResponse';

const BASE_URL = `${API_BASE_URL}/api/turno-app`;

/** { requiere_pin, turno_abierto, turno: { id, iniciado_en } | null } */
export const estadoTurno = async () => {
    const response = await fetchWithAuth(`${BASE_URL}/estado`, { method: 'GET' });
    return handleResponse(response);
};

/** Desbloquea esta sesión web con el PIN que muestra la app Talara Créditos Asesores. */
export const validarPinTurno = async (pin) => {
    const response = await fetchWithAuth(`${BASE_URL}/validar-pin`, {
        method: 'POST',
        body: JSON.stringify({ pin }),
    });
    return handleResponse(response);
};
