"""
Métodos base de pronóstico para comparar con los modelos de ML
(Revisor 1 punto 4, Revisor 2 punto 4-5).

Cada método ofrece dos modos, con la misma convención que los modelos de ML:
  - un_paso(y, posiciones): pronóstico de y[t] usando solo y[:t], para cada t.
  - multi_paso(y_hist, h): pronóstico de las h semanas siguientes al final
    de y_hist, sin usar ninguna observación posterior.

Métodos:
  Naive           y[t-1]
  Naive_Estacional y[t-52] (si no hay, y[t-1])
  MA4             media de y[t-4..t-1]
  SES             suavizamiento exponencial simple = ARIMA(0,1,1)
  ARIMA           ARIMA(1,1,1)
  Croston_SBA     Croston con corrección de Syntetos-Boylan (demanda espaciada)
"""
import warnings

import numpy as np

BASELINES_FRECUENTE = ["Naive", "Naive_Estacional", "MA4", "SES", "ARIMA"]
BASELINES_ESPACIADA = BASELINES_FRECUENTE + ["Croston_SBA"]


def _naive_un_paso(y, pos):
    return np.array([y[t - 1] if t >= 1 else 0.0 for t in pos])


def _snaive_un_paso(y, pos):
    return np.array([y[t - 52] if t >= 52 else (y[t - 1] if t >= 1 else 0.0) for t in pos])


def _ma4_un_paso(y, pos):
    return np.array([np.mean(y[max(0, t - 4):t]) if t >= 1 else 0.0 for t in pos])


def _croston_sba_serie(y, alpha=0.1):
    """f[t] = pronóstico para t con información hasta t-1 (len(y)+1 valores)."""
    y = np.asarray(y, dtype=float)
    f = np.zeros(len(y) + 1)
    z = p = None
    q = 1
    for t, v in enumerate(y):
        if z is None:
            f[t] = 0.0
        else:
            f[t] = (1 - alpha / 2) * z / p
        if v > 0:
            if z is None:
                z, p = v, float(q)
            else:
                z = alpha * v + (1 - alpha) * z
                p = alpha * q + (1 - alpha) * p
            q = 1
        else:
            q += 1
    f[len(y)] = 0.0 if z is None else (1 - alpha / 2) * z / p
    return f


def _orden(nombre):
    return (0, 1, 1) if nombre == "SES" else (1, 1, 1)


def _statsmodels_un_paso(y, pos, nombre):
    """Ajusta con y[:inicio] y luego filtra (sin reajustar) hasta el final."""
    from statsmodels.tsa.statespace.sarimax import SARIMAX
    pos = np.asarray(pos)
    inicio, fin = int(pos.min()), int(pos.max()) + 1
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            res = SARIMAX(y[:inicio], order=_orden(nombre)).fit(disp=False)
            res = res.append(y[inicio:fin], refit=False)
            pred = np.asarray(res.predict(start=inicio, end=fin - 1))
        out = pred[pos - inicio]
    except Exception:
        out = _naive_un_paso(y, pos)
    return np.clip(out, 0, None)


def un_paso(nombre, y, posiciones):
    y = np.asarray(y, dtype=float)
    pos = np.asarray(posiciones, dtype=int)
    if nombre == "Naive":
        out = _naive_un_paso(y, pos)
    elif nombre == "Naive_Estacional":
        out = _snaive_un_paso(y, pos)
    elif nombre == "MA4":
        out = _ma4_un_paso(y, pos)
    elif nombre in ("SES", "ARIMA"):
        out = _statsmodels_un_paso(y, pos, nombre)
    elif nombre == "Croston_SBA":
        f = _croston_sba_serie(y)
        out = f[pos]
    else:
        raise ValueError(f"Método base desconocido: {nombre}")
    return np.clip(np.asarray(out, dtype=float), 0, None)


def multi_paso(nombre, y_hist, h):
    y = np.asarray(y_hist, dtype=float)
    n = len(y)
    if nombre == "Naive":
        out = np.repeat(y[-1] if n else 0.0, h)
    elif nombre == "Naive_Estacional":
        ext = list(y)
        for _ in range(h):
            ext.append(ext[-52] if len(ext) >= 52 else ext[-1])
        out = np.array(ext[n:])
    elif nombre == "MA4":
        out = np.repeat(np.mean(y[-4:]) if n else 0.0, h)
    elif nombre in ("SES", "ARIMA"):
        from statsmodels.tsa.statespace.sarimax import SARIMAX
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                res = SARIMAX(y, order=_orden(nombre)).fit(disp=False)
                out = np.asarray(res.forecast(h))
        except Exception:
            out = np.repeat(y[-1] if n else 0.0, h)
    elif nombre == "Croston_SBA":
        out = np.repeat(_croston_sba_serie(y)[-1], h)
    else:
        raise ValueError(f"Método base desconocido: {nombre}")
    return np.clip(np.asarray(out, dtype=float), 0, None)
