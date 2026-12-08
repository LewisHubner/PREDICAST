"""
Pruebas de la revisión MDPI: las variables no pueden usar la demanda de la
semana que se pronostica, y el pronóstico recursivo debe recalcular todo.
"""
import numpy as np
import pandas as pd

from lib import baselines, metricas
from lib.features_causales import FEATURE_COLUMNS, construir_features, pronostico_recursivo, serie_semanal_completa


def _serie(n=120, seed=0):
    rng = np.random.default_rng(seed)
    fechas = pd.date_range("2022-01-03", periods=n, freq="7D")
    y = np.maximum(0, 100 + 20 * np.sin(np.arange(n) / 8) + rng.normal(0, 10, n))
    y[rng.choice(n, 10, replace=False)] = 0
    return fechas, y


def test_fila_t_no_depende_de_y_t():
    fechas, y = _serie()
    base = construir_features(fechas, y)
    for t in (10, 60, 119):
        y2 = y.copy()
        y2[t] = y2[t] * 10 + 999
        alt = construir_features(fechas, y2)
        pd.testing.assert_series_equal(base.iloc[t], alt.iloc[t], check_names=False)


def test_fila_t_no_depende_del_futuro():
    fechas, y = _serie()
    completo = construir_features(fechas, y)
    recortado = construir_features(fechas[:80], y[:80])
    pd.testing.assert_frame_equal(completo.iloc[:80].reset_index(drop=True), recortado.reset_index(drop=True))


def test_columnas_fijas():
    fechas, y = _serie()
    assert list(construir_features(fechas, y).columns) == FEATURE_COLUMNS


def test_semanas_sin_venta_son_cero():
    df = pd.DataFrame({
        "Código": ["A", "A", "A"],
        "Fecha": pd.to_datetime(["2023-01-02", "2023-01-16", "2023-01-30"]),
        "Salida": [10.0, 20.0, 30.0],
    })
    s = serie_semanal_completa(df, "A", fecha_fin=pd.Timestamp("2023-02-13"))
    assert s["Salida"].tolist() == [10.0, 0.0, 20.0, 0.0, 30.0, 0.0, 0.0]


class _ModeloLag1:
    def predict(self, X):
        return X["Lag_1"].to_numpy() * 0.9 + X["MA_4"].to_numpy() * 0.1


def test_recursivo_recalcula_medias_moviles():
    fechas, y = _serie()
    pred = pronostico_recursivo(_ModeloLag1(), fechas, y, 10)
    # Reproducción manual: cada paso usa las predicciones anteriores.
    hist = list(y)
    esperado = []
    for _ in range(10):
        ma4 = np.mean(hist[-4:])
        p = max(0.0, hist[-1] * 0.9 + ma4 * 0.1)
        hist.append(p)
        esperado.append(p)
    np.testing.assert_allclose(pred, esperado, rtol=1e-9)


def test_baselines_un_paso_solo_pasado():
    y = np.arange(1, 60, dtype=float)
    pos = np.array([55, 56])
    assert baselines.un_paso("Naive", y, pos).tolist() == [55.0, 56.0]
    assert baselines.un_paso("MA4", y, pos).tolist() == [np.mean(y[51:55]), np.mean(y[52:56])]


def test_mape_sin_tope_y_wape():
    m = metricas.calcular([10, 0, 10], [40, 5, 10])
    assert round(m["MAPE_%"], 6) == 150.0           # (300 % + 0 %) / 2, sin tope
    assert round(m["MAPE_tope200_%"], 6) == 100.0
    assert round(m["WAPE_%"], 6) == 175.0           # (30 + 5 + 0) / 20
