"""
Etapa 6 — Agregación semanal y variables causales.
Provee `run_agregacion_features(output_dir, datos_top20_path=None, pareto_result_path=None)`.

Corrección de la revisión (Revisor 1 punto 1-2, Revisor 2 punto 1):
  - Semanas sin venta = 0 en lugar de interpolación lineal.
  - Todas las semanas del calendario hasta la última fecha de la base, de
    modo que las semanas finales sin venta también cuentan.
  - Variables solo con información de t-1 o anterior (ver features_causales).
  - La columna `Usable` marca las filas con historia mínima para entrenar; las
    filas iniciales se conservan para que el pronóstico recursivo pueda
    reconstruir exactamente las mismas variables.
"""
import json
import os

import pandas as pd

from lib.config_evaluacion import MIN_HISTORIA
from lib.features_causales import FEATURE_COLUMNS, construir_features, serie_semanal_completa


def run_agregacion_features(output_dir: str, datos_top20_path: str = None, pareto_result_path: str = None):
    OUTPUT_DIR = output_dir
    if datos_top20_path is None:
        datos_top20_path = os.path.join(OUTPUT_DIR, "DATOS_TOP20_VENTAS.csv")
    if pareto_result_path is None:
        pareto_result_path = os.path.join(OUTPUT_DIR, "PARETO_RESULTADO.json")

    with open(pareto_result_path, "r", encoding="utf-8") as f:
        productos_criticos = json.load(f).get("productos_seleccionados", [])

    df_ventas = pd.read_csv(datos_top20_path, sep=";", encoding="latin-1")
    df_ventas["Fecha"] = pd.to_datetime(df_ventas["Fecha"], errors="coerce")
    df_ventas["Salida"] = pd.to_numeric(df_ventas.get("Salida", 0), errors="coerce").fillna(0)
    df_ventas = df_ventas.dropna(subset=["Fecha"])
    df_ventas = df_ventas[df_ventas["Código"].isin(productos_criticos)].copy()

    # Última fecha de la base de la empresa: todas las series llegan hasta ahí.
    fecha_fin = df_ventas["Fecha"].max()

    features_list = []
    resumen = {}
    for codigo in productos_criticos:
        serie = serie_semanal_completa(df_ventas, codigo, fecha_fin=fecha_fin)
        if len(serie) < MIN_HISTORIA + 2:
            continue
        feats = construir_features(serie["Fecha"], serie["Salida"])
        df_prod = pd.concat([serie.reset_index(drop=True), feats], axis=1)
        df_prod["Usable"] = (df_prod.index >= MIN_HISTORIA).astype(int)
        features_list.append(df_prod)
        resumen[codigo] = {
            "semanas": int(len(serie)),
            "semanas_sin_venta": int((serie["Salida"] <= 0).sum()),
            "desde": str(serie["Fecha"].min().date()),
            "hasta": str(serie["Fecha"].max().date()),
        }

    if not features_list:
        return {"complete": False, "message": "No features generated for critical products"}

    df_features = pd.concat(features_list, ignore_index=True)

    archivo_completo = os.path.join(OUTPUT_DIR, "FEATURES_SEMANAL_COMPLETO.csv")
    df_features.to_csv(archivo_completo, sep=";", encoding="latin-1", index=False)

    archivo_modelos = os.path.join(OUTPUT_DIR, "FEATURES_SEMANAL_PARA_MODELOS.csv")
    cols = ["Código", "Año", "Semana", "Fecha", "Salida", "Usable"] + FEATURE_COLUMNS
    df_features[cols].to_csv(archivo_modelos, sep=";", encoding="latin-1", index=False)

    archivo_meta = os.path.join(OUTPUT_DIR, "FEATURES_METADATA.json")
    with open(archivo_meta, "w", encoding="utf-8") as f:
        json.dump({
            "productos_criticos": productos_criticos,
            "total_registros": int(len(df_features)),
            "total_features": len(FEATURE_COLUMNS),
            "feature_names": FEATURE_COLUMNS,
            "regla": "Solo información de t-1 o anterior + calendario de t; semanas sin venta = 0",
            "series": resumen,
        }, f, indent=2, ensure_ascii=False)

    return {
        "complete": True,
        "archivo_completo": archivo_completo,
        "archivo_modelos": archivo_modelos,
        "archivo_meta": archivo_meta,
        "n_registros": len(df_features),
    }
