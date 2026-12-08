"""
Etapa 10 — Pronóstico de producción a 52 semanas.
Provee: run_predicciones_final(features_dir, output_dir, reporte_path)

Correcciones de la revisión (Revisor 1 punto 5, Revisor 2 punto 1 "Recursive collapse"):
  - Las filas se ordenan por FECHA. La versión anterior ordenaba solo por
    número de semana (sin el año), mezclaba los años y arrancaba el
    pronóstico desde una semana que no era la última observada.
  - En cada paso del horizonte se recalculan TODAS las variables con la serie
    extendida (features_causales.pronostico_recursivo); ninguna queda congelada.
  - Se usa el modelo elegido en la etapa 9 (SAE_plus), que puede ser de ML o
    un método base. El modelo se reentrena con toda la historia disponible.
  - Se elimina el índice estacional multiplicativo aplicado después del
    modelo: la estacionalidad la aprende el modelo (Lag_52, seno/coseno).
  - Intervalos al 95 %: ±1.96 × RMSE acumulado del pronóstico recursivo en
    el tramo de prueba (error real observado por horizonte), no del ajuste
    en entrenamiento.
"""
import json
import os

import numpy as np
import pandas as pd

from lib import baselines
from lib.config_evaluacion import HORIZONTE, MIN_HISTORIA
from lib.features_causales import FEATURE_COLUMNS, pronostico_recursivo
from lib.modelos import ML_MODELOS, construir_estimador


def run_predicciones_final(features_dir: str, output_dir: str, reporte_path: str):
    with open(reporte_path, "r", encoding="utf-8") as f:
        reporte = json.load(f).get("grupo_1", {})

    df = pd.read_csv(os.path.join(features_dir, "FEATURES_SEMANAL_PARA_MODELOS.csv"), sep=";", encoding="latin-1")
    df["Código"] = df["Código"].astype(str)
    df["Fecha"] = pd.to_datetime(df["Fecha"], errors="coerce")
    feature_cols = [c for c in FEATURE_COLUMNS if c in df.columns]

    filas, pivot, meta = [], {}, {}

    for producto in sorted(reporte):
        info = reporte[producto]
        if "algoritmo_ganador" not in info:
            continue
        d = df[df["Código"] == producto].sort_values("Fecha").reset_index(drop=True)
        if d.empty:
            continue
        y = d["Salida"].to_numpy(dtype=float)
        algoritmo = info["algoritmo_ganador"]

        if algoritmo in ML_MODELOS:
            if "Usable" in d.columns:
                usable = d["Usable"].to_numpy() == 1
            else:
                usable = np.arange(len(d)) >= MIN_HISTORIA
            modelo = construir_estimador(algoritmo).set_params(**(info.get("hiperparametros_ganador") or {}))
            modelo.fit(d.loc[usable, feature_cols].astype(float), y[usable])
            preds = pronostico_recursivo(modelo, d["Fecha"], y, HORIZONTE, feature_cols)
        else:
            preds = baselines.multi_paso(algoritmo, y, HORIZONTE)

        rmse_h = info.get("rmse_recursivo_acumulado_por_h") or []
        respaldo = float(info.get("metricas_test", {}).get("RMSE") or np.std(y))
        ultima = d["Fecha"].iloc[-1]

        pivot[producto] = []
        for h in range(1, HORIZONTE + 1):
            rmse = rmse_h[h - 1] if h <= len(rmse_h) and rmse_h[h - 1] is not None else respaldo * np.sqrt(h)
            p = float(preds[h - 1])
            filas.append({
                "Producto_codigo": producto,
                "Semana": f"W+{h}",
                # El dashboard lee estas columnas por posición: no cambiar el orden de las cinco primeras.
                "Prediccion": round(p, 2),
                "Lower_Bound_95": round(max(0.0, p - 1.96 * rmse), 2),
                "Upper_Bound_95": round(p + 1.96 * rmse, 2),
                "Fecha_Semana": str((ultima + pd.Timedelta(weeks=h)).date()),
                "Modelo": algoritmo,
            })
            pivot[producto].append(round(p, 2))

        historico_52 = float(np.sum(y[-52:])) if len(y) >= 52 else float(np.sum(y))
        meta[producto] = {
            "algoritmo": algoritmo,
            # Claves planas que leen el dashboard (api/metadata.js) y la API.
            "r2": info.get("metricas_test", {}).get("R2"),
            "mae": info.get("metricas_test", {}).get("MAE"),
            "rmse": info.get("metricas_test", {}).get("RMSE"),
            "mape": info.get("metricas_test", {}).get("MAPE"),
            "wape": info.get("metricas_test", {}).get("WAPE"),
            "tipo": info.get("tipo_ganador"),
            "ultima_semana_observada": str(ultima.date()),
            "total_pronosticado_52s": round(float(np.sum(preds)), 2),
            "total_ultimas_52s": round(historico_52, 2),
            "ratio_pronostico_vs_ultimo_anio": round(float(np.sum(preds)) / historico_52, 3) if historico_52 > 0 else None,
            "metricas_test": info.get("metricas_test", {}),
            "metricas_test_recursivo": info.get("metricas_test_recursivo", {}),
        }

    archivo_largo = os.path.join(output_dir, "predicciones_52semanas_largo_V4.csv")
    pd.DataFrame(filas).to_csv(archivo_largo, index=False)

    filas_pivot = []
    for h in range(1, HORIZONTE + 1):
        fila = {"Semana": f"W+{h}"}
        for producto in sorted(pivot):
            fila[producto] = pivot[producto][h - 1]
        filas_pivot.append(fila)
    archivo_pivot = os.path.join(output_dir, "predicciones_52semanas_pivot_V4.csv")
    pd.DataFrame(filas_pivot).to_csv(archivo_pivot, index=False)

    archivo_metadata = os.path.join(output_dir, "predicciones_52semanas_METADATA_V4.json")
    with open(archivo_metadata, "w", encoding="utf-8") as f:
        json.dump({"version": "V5 - variables causales, recursivo con recálculo completo",
                   "modelos": meta}, f, indent=2, default=str, ensure_ascii=False)

    return {"largo": archivo_largo, "pivot": archivo_pivot, "metadata": archivo_metadata}
