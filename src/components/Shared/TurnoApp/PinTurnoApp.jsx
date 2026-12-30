import React, { useEffect, useRef, useState } from 'react';
import { Smartphone, KeyRound, LogOut, RefreshCw, Loader2, PlayCircle, MapPinOff } from 'lucide-react';

const LARGO = 6;

/**
 * Pantalla que reemplaza al sistema para el ASESOR mientras no tenga turno abierto
 * en la app TCI Asesores o no haya escrito su PIN. Solo permite escribir el PIN
 * o cerrar sesión.
 *
 * estado: 'sin_turno' | 'pedir_pin' | 'sin_ubicacion'
 */
const PinTurnoApp = ({ estado, enviando, error, setError, onEnviar, onRevisar, onLogout }) => {
    const [digitos, setDigitos] = useState(Array(LARGO).fill(''));
    const refs = useRef([]);
    const pedirPin = estado === 'pedir_pin';
    const sinUbicacion = estado === 'sin_ubicacion';

    useEffect(() => { if (pedirPin) refs.current[0]?.focus(); }, [pedirPin]);

    const limpiar = () => { setDigitos(Array(LARGO).fill('')); refs.current[0]?.focus(); };

    const enviar = async (lista) => {
        const pin = lista.join('');
        if (pin.length !== LARGO || enviando) return;
        const ok = await onEnviar(pin);
        if (!ok) limpiar();
    };

    const cambiar = (i, valor) => {
        const solo = valor.replace(/\D/g, '');
        if (!solo) { const n = [...digitos]; n[i] = ''; setDigitos(n); return; }
        setError?.(null);

        // Pegó o el teclado autocompletó varios dígitos
        const n = [...digitos];
        solo.slice(0, LARGO - i).split('').forEach((d, k) => { n[i + k] = d; });
        setDigitos(n);

        const siguiente = Math.min(i + solo.length, LARGO - 1);
        refs.current[siguiente]?.focus();
        if (n.every(Boolean)) enviar(n);
    };

    const tecla = (i, e) => {
        if (e.key === 'Backspace' && !digitos[i] && i > 0) refs.current[i - 1]?.focus();
        if (e.key === 'Enter') enviar(digitos);
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center p-4 bg-slate-50 dark:bg-dark-bg transition-colors">
            <div className="w-full max-w-md bg-white dark:bg-dark-surface rounded-3xl shadow-2xl dark:shadow-black/40 border border-slate-200 dark:border-dark-border overflow-hidden">

                {/* Cabecera */}
                <div className="relative bg-black dark:bg-dark-surface-alt px-6 pt-8 pb-7 text-center text-white overflow-hidden">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-red-900/30 rounded-full blur-3xl -mr-16 -mt-16" />
                    <div className="relative mx-auto mb-4 w-16 h-16 rounded-2xl bg-red-900 dark:bg-brand-red-glow flex items-center justify-center shadow-inner border border-white/10">
                        {pedirPin ? <KeyRound size={30} className="text-yellow-300" />
                            : sinUbicacion ? <MapPinOff size={30} className="text-yellow-300" />
                            : <Smartphone size={30} className="text-yellow-300" />}
                    </div>
                    <h1 className="relative text-xl font-black tracking-tight">
                        {pedirPin ? 'Escribe el PIN de tu turno'
                            : sinUbicacion ? 'Activa tu ubicación'
                            : 'Inicia tu turno en la app'}
                    </h1>
                    <p className="relative text-sm text-white/70 mt-1">
                        {pedirPin ? 'Lo ves en la app TCI Asesores, debajo de "Turno en curso".'
                            : sinUbicacion ? 'Tu turno sigue abierto, pero la app TCI Asesores no está enviando tu ubicación.'
                            : 'Para usar el sistema primero debes abrir tu turno desde tu celular.'}
                    </p>
                </div>

                <div className="p-6 space-y-5">
                    {pedirPin ? (
                        <>
                            <div className="flex justify-center gap-2 sm:gap-3">
                                {digitos.map((d, i) => (
                                    <input
                                        key={i}
                                        ref={(el) => { refs.current[i] = el; }}
                                        value={d}
                                        onChange={(e) => cambiar(i, e.target.value)}
                                        onKeyDown={(e) => tecla(i, e)}
                                        onFocus={(e) => e.target.select()}
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        maxLength={LARGO}
                                        disabled={enviando}
                                        aria-label={`Dígito ${i + 1} del PIN`}
                                        className={`w-11 h-14 sm:w-12 sm:h-16 text-center text-2xl font-black font-mono rounded-xl border-2 bg-slate-50 dark:bg-dark-bg text-slate-900 dark:text-white outline-none transition-all
                                            ${error ? 'border-red-400 dark:border-red-500/60' : d ? 'border-red-900 dark:border-brand-gold' : 'border-slate-200 dark:border-dark-border'}
                                            focus:border-red-900 dark:focus:border-brand-gold focus:ring-4 focus:ring-red-900/10 dark:focus:ring-brand-gold/10 disabled:opacity-60`}
                                    />
                                ))}
                            </div>

                            {error && <p className="text-center text-xs font-bold text-red-700 dark:text-red-400">{error}</p>}

                            <button
                                onClick={() => enviar(digitos)}
                                disabled={enviando || digitos.some((d) => !d)}
                                className="w-full py-3.5 bg-red-900 dark:bg-brand-red-glow text-white dark:text-black text-sm font-black uppercase tracking-wider rounded-xl hover:bg-red-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:active:scale-100"
                            >
                                {enviando ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}
                                {enviando ? 'Validando…' : 'Entrar'}
                            </button>
                        </>
                    ) : sinUbicacion ? (
                        <>
                            <ol className="space-y-2.5">
                                {[
                                    'Activa la ubicación (GPS) de tu celular.',
                                    'Abre la app TCI Asesores y, si te lo pide, permite la ubicación "todo el tiempo".',
                                    'Revisa que tengas internet. El sistema se desbloquea solo en unos segundos.',
                                ].map((p, i) => (
                                    <li key={i} className="flex gap-3 text-sm text-slate-700 dark:text-dark-text">
                                        <span className="shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-brand-red-glow/20 text-red-900 dark:text-brand-gold text-xs font-black flex items-center justify-center">{i + 1}</span>
                                        {p}
                                    </li>
                                ))}
                            </ol>
                            <button
                                onClick={onRevisar}
                                className="w-full py-3.5 bg-red-900 dark:bg-brand-red-glow text-white dark:text-black text-sm font-black uppercase tracking-wider rounded-xl hover:bg-red-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                            >
                                <RefreshCw size={18} /> Ya la activé
                            </button>
                        </>
                    ) : (
                        <>
                            <ol className="space-y-2.5">
                                {[
                                    'Abre la app TCI Asesores en tu celular.',
                                    'Toca "Iniciar turno" (con tu ubicación activada).',
                                    'Escribe aquí el PIN de 6 números que te muestra.',
                                ].map((p, i) => (
                                    <li key={i} className="flex gap-3 text-sm text-slate-700 dark:text-dark-text">
                                        <span className="shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-brand-red-glow/20 text-red-900 dark:text-brand-gold text-xs font-black flex items-center justify-center">{i + 1}</span>
                                        {p}
                                    </li>
                                ))}
                            </ol>
                            <button
                                onClick={onRevisar}
                                className="w-full py-3.5 bg-red-900 dark:bg-brand-red-glow text-white dark:text-black text-sm font-black uppercase tracking-wider rounded-xl hover:bg-red-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                            >
                                <PlayCircle size={18} /> Ya inicié mi turno
                            </button>
                        </>
                    )}

                    <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-dark-surface-alt text-xs text-slate-500 dark:text-dark-text-muted">
                        <RefreshCw size={14} className="shrink-0 mt-0.5 text-red-900 dark:text-brand-gold" />
                        Si cierras tu turno en la app, el sistema se bloquea hasta que lo vuelvas a abrir.
                    </div>

                    <button
                        onClick={onLogout}
                        className="w-full py-2.5 text-slate-500 dark:text-dark-text-muted text-xs font-bold uppercase tracking-wider rounded-xl border border-slate-200 dark:border-dark-border hover:bg-slate-50 dark:hover:bg-dark-surface-alt transition-all flex items-center justify-center gap-2"
                    >
                        <LogOut size={14} /> Cerrar sesión
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PinTurnoApp;
