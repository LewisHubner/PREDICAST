"""
Variables causales para el pronóstico semanal de demanda.

Regla única: la fila de la semana t solo usa ventas de las semanas t-1 o
anteriores, más el calendario de la propia semana t (que se conoce de
antemano). Ninguna variable usa la venta, las transacciones, el cliente ni
el canal de la semana que se quiere pronosticar.

La misma función `construir_features` se usa para entrenar y para el
pronóstico recursivo. Así, en cada paso del horizonte se recalculan TODAS las
variables a partir de la serie extendida con las predicciones anteriores y
ninguna queda "congelada" en su último valor observado.

Cambios respecto de la versión enviada al artículo (sección 4.10):
  - Se eliminan Trend_vs_MA4/MA8 (usaban la venta de la semana t).
  - Se eliminan Ratio_Min_Max, Ratio_Transacciones y Variabilidad_Intra
    (estadísticos intra-semana de t).
  - Se eliminan las modas de Empresa, Canal y Punto de venta de la semana t.
  - Se eliminan Anomalia_Binaria y Semana_Consecutivas_Venta (incluían t).
  - Semanas_Desde_Ultima_Venta y YoY_Ratio se calculan hasta t-1.
  - Sin `bfill`: los vacíos iniciales se completan con la media de semanas
    pasadas, nunca con valores futuros.
  - Las semanas sin venta valen 0 (no se interpolan).
"""
import numpy as np
import pandas as pd

LAGS = (1, 2, 3, 4, 13, 52)
MA_WINDOWS = (2, 4, 8, 13, 26)
VOL_WINDOWS = (4, 8, 13)
EWMA_SPANS = (4, 13)

FEATURE_COLUMNS = (
    [f"Lag_{l}" for l in LAGS]
    + [f"MA_{w}" for w in MA_WINDOWS]
    + [f"Volatilidad_{w}" for w in VOL_WINDOWS]
    + [f"EWMA_{s}" for s in EWMA_SPANS]
    + [
        "Trend_Lag1_vs_MA4",
        "Trend_Lag1_vs_MA8",
        "YoY_Ratio",
        "Semanas_Desde_Ultima_Venta",
        "Pct_Semanas_Con_Venta_13",
        "Trend_Lineal",
        "Mes",
        "Num_Semana_Año",
        "Semana_Sin",
        "Semana_Cos",
        "Mes_Sin",
        "Mes_Cos",
        "Trim_1",
        "Trim_2",
        "Trim_3",
        "Trim_4",
    ]
)

# Variables que dependen del nivel de la serie (se escalan en el modelo global).
LEVEL_COLUMNS = (
    [f"Lag_{l}" for l in LAGS]
    + [f"MA_{w}" for w in MA_WINDOWS]
    + [f"Volatilidad_{w}" for w in VOL_WINDOWS]
    + [f"EWMA_{s}" for s in EWMA_SPANS]
)


def inicio_semana(fechas) -> pd.Series:
    """Lunes de la semana de cada fecha."""
    fechas = pd.to_datetime(pd.Series(fechas))
    return fechas.dt.to_period("W-SUN").dt.start_time


def serie_semanal_completa(df_ventas: pd.DataFrame, codigo: str, fecha_fin=None) -> pd.DataFrame:
    """
    Serie semanal de un producto con TODAS las semanas del calendario,
    desde su primera venta hasta `fecha_fin` (por defecto, su última venta).
    Las semanas sin transacciones quedan en 0 (no se interpolan), así el
    ADI/CV² refleja la intermitencia real de la demanda.
    """
    d = df_ventas[df_ventas["Código"] == codigo].dropna(subset=["Fecha"])
    if d.empty:
        return pd.DataFrame(columns=["Código", "Fecha", "Año", "Semana", "Salida"])
    semana = inicio_semana(d["Fecha"]).values
    s = d.groupby(semana)["Salida"].sum()
    inicio = s.index.min()
    fin = inicio_semana([fecha_fin]).iloc[0] if fecha_fin is not None else s.index.max()
    idx = pd.date_range(inicio, fin, freq="7D")
    s = s.reindex(idx, fill_value=0.0).clip(lower=0)
    out = pd.DataFrame({"Fecha": idx, "Salida": s.values.astype(float)})
    iso = out["Fecha"].dt.isocalendar()
    out.insert(0, "Código", codigo)
    out.insert(2, "Año", iso["year"].astype(int).values)
    out.insert(3, "Semana", iso["week"].astype(int).values)
    return out


def construir_features(fechas, salida) -> pd.DataFrame:
    """
    Calcula las variables causales para cada semana.

    fechas: lunes de cada semana, en orden cronológico y sin huecos.
    salida: demanda de cada semana. El último valor puede ser NaN (semana a
            pronosticar): ninguna variable usa el valor de su propia fila.
    """
    fechas = pd.to_datetime(pd.Series(list(fechas))).reset_index(drop=True)
    y = pd.Series(np.asarray(salida, dtype=float)).reset_index(drop=True)
    n = len(y)
    f = pd.DataFrame(index=y.index)

    pasado = y.shift(1)                    # demanda de t-1
    media_pasada = pasado.expanding(min_periods=1).mean()

    for l in LAGS:
        f[f"Lag_{l}"] = y.shift(l)
    for w in MA_WINDOWS:
        f[f"MA_{w}"] = pasado.rolling(w, min_periods=1).mean()
    for w in VOL_WINDOWS:
        f[f"Volatilidad_{w}"] = pasado.rolling(w, min_periods=2).std()
    for s in EWMA_SPANS:
        f[f"EWMA_{s}"] = pasado.ewm(span=s, adjust=False, ignore_na=True).mean()

    # Tendencia: venta de t-1 frente a la media de las semanas anteriores a t-1.
    for w in (4, 8):
        ma_prev = y.shift(2).rolling(w, min_periods=1).mean()
        f[f"Trend_Lag1_vs_MA{w}"] = (pasado - ma_prev) / ma_prev.where(ma_prev > 0)

    # Crecimiento interanual: t-1 frente a la misma semana del año anterior.
    base_yoy = y.shift(53)
    f["YoY_Ratio"] = (pasado / base_yoy.where(base_yoy > 0)).clip(0, 5)

    # Semanas transcurridas desde la última venta positiva (hasta t-1).
    pos_idx = pd.Series(np.where(y > 0, np.arange(n), np.nan))
    ultima = pos_idx.ffill().shift(1)
    f["Semanas_Desde_Ultima_Venta"] = (pd.Series(np.arange(n)) - ultima)

    f["Pct_Semanas_Con_Venta_13"] = (pasado > 0).astype(float).where(pasado.notna()).rolling(13, min_periods=1).mean()
    f["Trend_Lineal"] = np.arange(n, dtype=float)

    # Calendario de la semana t (conocido de antemano).
    semana_iso = fechas.dt.isocalendar()["week"].astype(int).values
    mes = fechas.dt.month.values
    trimestre = fechas.dt.quarter.values
    f["Mes"] = mes.astype(float)
    f["Num_Semana_Año"] = semana_iso.astype(float)
    f["Semana_Sin"] = np.sin(2 * np.pi * semana_iso / 52)
    f["Semana_Cos"] = np.cos(2 * np.pi * semana_iso / 52)
    f["Mes_Sin"] = np.sin(2 * np.pi * (mes - 1) / 12)
    f["Mes_Cos"] = np.cos(2 * np.pi * (mes - 1) / 12)
    for q in range(1, 5):
        f[f"Trim_{q}"] = (trimestre == q).astype(float)

    # Vacíos iniciales: se completan solo con información pasada.
    for col in [c for c in f.columns if c.startswith("Lag_") or c.startswith("MA_") or c.startswith("EWMA_")]:
        f[col] = f[col].fillna(media_pasada)
    for col in [c for c in f.columns if c.startswith("Volatilidad_")]:
        f[col] = f[col].fillna(0.0)
    f["Trend_Lag1_vs_MA4"] = f["Trend_Lag1_vs_MA4"].fillna(0.0)
    f["Trend_Lag1_vs_MA8"] = f["Trend_Lag1_vs_MA8"].fillna(0.0)
    f["YoY_Ratio"] = f["YoY_Ratio"].fillna(1.0)
    f["Semanas_Desde_Ultima_Venta"] = f["Semanas_Desde_Ultima_Venta"].fillna(f.index.to_series().astype(float))
    f["Pct_Semanas_Con_Venta_13"] = f["Pct_Semanas_Con_Venta_13"].fillna(0.0)
    f = f.fillna(0.0)

    return f[FEATURE_COLUMNS]


def pronostico_recursivo(modelo, fechas_hist, y_hist, horizonte: int, feature_cols=None) -> np.ndarray:
    """
    Pronóstico recursivo a `horizonte` semanas desde el final de la historia.
    En cada paso se agrega la predicción anterior a la serie y se recalculan
    todas las variables con `construir_features`.
    """
    feature_cols = list(feature_cols or FEATURE_COLUMNS)
    fechas = [pd.Timestamp(f) for f in pd.to_datetime(pd.Series(list(fechas_hist)))]
    y = [float(v) for v in y_hist]
    preds = []
    for _ in range(horizonte):
        fechas.append(fechas[-1] + pd.Timedelta(weeks=1))
        y.append(np.nan)
        x = construir_features(fechas, y).iloc[[-1]][feature_cols]
        p = max(0.0, float(np.asarray(modelo.predict(x)).ravel()[0]))
        y[-1] = p
        preds.append(p)
    return np.array(preds)


class ModeloEscalado:
    """
    Envuelve el modelo global (entrenado con todos los SKU en escala relativa)
    para predecir un SKU concreto en unidades: divide las variables de nivel
    por la media de entrenamiento del SKU y multiplica la salida por ella.
    """

    def __init__(self, modelo_global, escala: float, feature_cols=None):
        self.modelo = modelo_global
        self.escala = float(escala) if escala and escala > 0 else 1.0
        self.feature_cols = list(feature_cols or FEATURE_COLUMNS)

    @staticmethod
    def escalar(X: pd.DataFrame, escala: float) -> pd.DataFrame:
        X = X.copy()
        cols = [c for c in LEVEL_COLUMNS if c in X.columns]
        X[cols] = X[cols] / escala
        return X

    def predict(self, X):
        X = pd.DataFrame(X, columns=self.feature_cols) if not isinstance(X, pd.DataFrame) else X
        return np.asarray(self.modelo.predict(self.escalar(X, self.escala))) * self.escala
