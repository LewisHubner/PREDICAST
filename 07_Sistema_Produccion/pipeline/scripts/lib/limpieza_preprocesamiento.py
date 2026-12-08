import json
from pathlib import Path

import pandas as pd


def run_limpieza_preprocesamiento(output_dir: str) -> None:
    output_dir = Path(output_dir)
    datos_path = output_dir / "DATOS_TOP20_VENTAS.csv"

    if not datos_path.exists():
        raise FileNotFoundError(f"DATOS_TOP20_VENTAS.csv not found: {datos_path}")

    df = pd.read_csv(datos_path, sep=";", encoding="latin-1", parse_dates=["Fecha"], dayfirst=False)
    df["Salida"] = pd.to_numeric(df["Salida"], errors="coerce").fillna(0)

    # Revisión: los umbrales IQR y la mediana se calculan solo con el periodo
    # de entrenamiento (sin mirar las semanas de prueba) y la misma regla se
    # aplica a toda la serie, igual que se aplicaría a datos nuevos.
    try:
        from lib.config_evaluacion import TEST_WEEKS, OUTLIERS_TRANSACCION
    except ImportError:  # ejecución aislada en tests
        TEST_WEEKS, OUTLIERS_TRANSACCION = 52, True
    df["Fecha"] = pd.to_datetime(df["Fecha"], errors="coerce")
    corte = df["Fecha"].max() - pd.Timedelta(weeks=TEST_WEEKS)
    en_entrenamiento = df["Fecha"] <= corte

    reporte = {"outliers_por_sku": {}, "total_outliers": 0,
               "corte_entrenamiento": str(corte.date()) if pd.notna(corte) else None}

    # Revisión: reemplazar pedidos grandes por la mediana elimina demanda real
    # (≈30 % del volumen de 2025 en la empresa piloto). Por defecto se desactiva.
    reporte["activado"] = bool(OUTLIERS_TRANSACCION)
    for sku in (df["Código"].unique() if OUTLIERS_TRANSACCION else []):
        # Umbrales y mediana con entrenamiento; la regla se aplica a toda la serie.
        mask = df["Código"] == sku
        salidas_positivas = df.loc[mask & en_entrenamiento & (df["Salida"] > 0), "Salida"]

        if len(salidas_positivas) < 4:
            continue

        Q1 = salidas_positivas.quantile(0.25)
        Q3 = salidas_positivas.quantile(0.75)
        iqr = Q3 - Q1
        upper = Q3 + 1.5 * iqr
        lower = max(0.0, Q1 - 1.5 * iqr)
        mediana = salidas_positivas.median()

        outlier_mask = mask & (df["Salida"] > 0) & ((df["Salida"] > upper) | (df["Salida"] < lower))
        n = int(outlier_mask.sum())
        if n > 0:
            df.loc[outlier_mask, "Salida"] = mediana
            reporte["outliers_por_sku"][sku] = n
            reporte["total_outliers"] += n

    df.to_csv(datos_path, sep=";", encoding="latin-1", index=False)

    reporte_path = output_dir / "LIMPIEZA_REPORTE.json"
    with open(reporte_path, "w", encoding="utf-8") as f:
        json.dump(reporte, f, ensure_ascii=False, indent=2)

    total = reporte["total_outliers"]
    print(f"[Limpieza] {total} outliers reemplazados por mediana por SKU")
    for sku, n in reporte["outliers_por_sku"].items():
        print(f"  {sku}: {n} outliers")
    print("✓ LIMPIEZA_REPORTE.json")
