"""
Etapa 11 — Evaluación económica retrospectiva en el tramo de prueba.
Provee: run_evaluacion_economica(eda_dir, analisis_dir, output_dir)

Corrección de la revisión (Revisor 1 punto 6, Revisor 2 "Economic upper bounds"):
  - Se usa el pronóstico SIN fuga del tramo de prueba (BACKTEST_PREDICCIONES.csv).
  - Se simula el inventario semana a semana y se cuentan TANTO la
    sobreproducción (stock inmovilizado) COMO los quiebres de stock (ventas
    perdidas). La versión anterior solo contaba la sobreproducción, por lo
    que subestimar la demanda aparecía como "ahorro".
  - Todo resultado es un ahorro POTENCIAL estimado por simulación, no un
    ahorro demostrado en operación.

Políticas comparadas (mismo stock inicial para todas: 2 semanas de demanda
media de entrenamiento; el saldo contable del ERP incluye saldos de apertura):
  Historica          producción real registrada por la empresa.
  Plan_recursivo     producción = pronóstico a 52 semanas hecho al inicio
                     del tramo + stock de seguridad − stock disponible.
  Replan_semanal     igual, pero con el pronóstico a una semana (se
                     re-planifica cada semana con la venta de la anterior).
Stock de seguridad = z × 1.25 × MAE de validación interna (solo entrenamiento).

SUPUESTOS DE COSTO (reemplazar por los valores reales de la empresa en
PARAMETROS_ECONOMICOS.json dentro de EDA_DIR):
  costo de material por unidad = planchas por unidad × precio de plancha
  costo de mantener inventario = tasa semanal × costo de material por unidad
  costo de quiebre por unidad  = multiplicador × costo de material por unidad
Se reporta una sensibilidad con varios multiplicadores de quiebre y valores de z.
"""
import json
import os

import numpy as np
import pandas as pd

PARAMETROS_POR_DEFECTO = {
    "tasa_mantener_semanal": 0.004,               # ~20 % anual del costo de material
    "multiplicadores_quiebre": [0.5, 1.0, 2.0, 4.0],
    "valores_z": [0.0, 1.28, 1.65, 2.33],
    "z_principal": 1.28,
    # Stock inicial común a todas las políticas: semanas de demanda media de
    # entrenamiento (2 = valor por defecto del módulo de planificación). El
    # saldo contable del ERP no se usa porque incluye los saldos de apertura.
    "semanas_stock_inicial": 2.0,
    "multiplicador_quiebre_principal": 1.0,
    "productos": {},                              # {"CER001": {"sheets_per_unit": .., "price": ..}}
}


def _simular(demanda, produccion=None, pronostico=None, stock_inicial=0.0, stock_seguridad=0.0):
    """Inventario con ventas perdidas. Si `produccion` es None, se planifica con el pronóstico."""
    inv = float(stock_inicial)
    prod_total = vendido = perdido = 0.0
    stock_fin, semanas_quiebre = [], 0
    for t, dem in enumerate(demanda):
        if produccion is not None:
            prod = float(produccion[t])
        else:
            prod = max(0.0, float(pronostico[t]) + stock_seguridad - inv)
        inv += prod
        venta = min(inv, float(dem))
        inv -= venta
        prod_total += prod
        vendido += venta
        perdido += float(dem) - venta
        semanas_quiebre += int(float(dem) - venta > 1e-9)
        stock_fin.append(inv)
    dem_total = float(np.sum(demanda))
    return {
        "Unidades_Producidas": prod_total,
        "Unidades_Vendidas": vendido,
        "Unidades_Perdidas_Quiebre": perdido,
        "Nivel_Servicio_%": vendido / dem_total * 100 if dem_total > 0 else np.nan,
        "Stock_Promedio": float(np.mean(stock_fin)) if stock_fin else 0.0,
        "Stock_Final": inv,
        "Semanas_Con_Quiebre": semanas_quiebre,
        "_stock_fin": stock_fin,
    }


def run_evaluacion_economica(eda_dir: str, analisis_dir: str, output_dir: str):
    bt_path = os.path.join(eda_dir, "BACKTEST_PREDICCIONES.csv")
    rep_path = os.path.join(eda_dir, "REPORTE_OPTIMIZACION_HIPERPARAMETROS.json")
    if not (os.path.exists(bt_path) and os.path.exists(rep_path)):
        return {"complete": False, "message": "Falta BACKTEST_PREDICCIONES.csv o el reporte de la etapa 9"}

    params = dict(PARAMETROS_POR_DEFECTO)
    p_path = os.path.join(eda_dir, "PARAMETROS_ECONOMICOS.json")
    if os.path.exists(p_path):
        with open(p_path, "r", encoding="utf-8") as f:
            params.update(json.load(f))

    try:
        from lib.analisis_datos_reales import _PLANCHA_META
    except Exception:
        _PLANCHA_META = {}
    meta_productos = {**_PLANCHA_META, **params.get("productos", {})}

    bt = pd.read_csv(bt_path, sep=";", encoding="latin-1")
    bt["Código"] = bt["Código"].astype(str)
    bt["Fecha"] = pd.to_datetime(bt["Fecha"])
    with open(rep_path, "r", encoding="utf-8") as f:
        reporte = json.load(f).get("grupo_1", {})

    # Demanda media semanal de entrenamiento por SKU (para el stock inicial común)
    media_entrenamiento = {}
    feat_path = os.path.join(eda_dir, "FEATURES_SEMANAL_PARA_MODELOS.csv")
    if os.path.exists(feat_path):
        fe = pd.read_csv(feat_path, sep=";", encoding="latin-1")
        fe["Código"] = fe["Código"].astype(str); fe["Fecha"] = pd.to_datetime(fe["Fecha"])
        inicio_test = bt.groupby("Código")["Fecha"].min()
        for cod, gf in fe.groupby("Código"):
            if cod in inicio_test.index:
                media_entrenamiento[cod] = float(gf.loc[gf["Fecha"] < inicio_test[cod], "Salida"].mean())

    filas, omitidos = [], {}
    for producto, g in bt.groupby("Código"):
        info = reporte.get(producto, {})
        ganador = info.get("algoritmo_ganador")
        clave = producto.replace(" ", "")          # "CER 001" -> "CER001"
        meta = meta_productos.get(producto) or meta_productos.get(clave)
        serie_path = os.path.join(analisis_dir, f"08_SERIE_SEMANAL_{clave}.csv")
        if not ganador or meta is None or not os.path.exists(serie_path):
            omitidos[producto] = "Sin producción histórica o sin parámetros de plancha"
            continue

        hist = pd.read_csv(serie_path, sep=";", encoding="latin-1")
        hist["Semana_Inicio"] = pd.to_datetime(hist["Semana_Inicio"], errors="coerce")
        hist = hist.set_index("Semana_Inicio").sort_index()
        g = g.sort_values("Fecha")
        produccion_real = hist["Produccion_Semanal"].reindex(g["Fecha"]).fillna(0).to_numpy(dtype=float)
        # Stock inicial común a todas las políticas: el stock real (reconstruido desde el
        # "Saldo Anterior" del ERP) al cierre de la última semana de entrenamiento; si no
        # está disponible, `semanas_stock_inicial` semanas de demanda media de entrenamiento.
        stock_ini = float(params["semanas_stock_inicial"]) * media_entrenamiento.get(producto, 0.0)
        origen_stock = "semanas_demanda"
        if params.get("stock_inicial_real", True) and "Stock_Cierre_Semanal" in hist.columns:
            previo = hist.loc[hist.index < g["Fecha"].iloc[0], "Stock_Cierre_Semanal"].dropna()
            if len(previo):
                stock_ini, origen_stock = float(max(previo.iloc[-1], 0.0)), "stock_real"

        demanda = g["Real"].to_numpy(dtype=float)
        costo_unidad = float(meta["sheets_per_unit"]) * float(meta["price"])
        sigma = 1.25 * float((info.get("cv_mae_entrenamiento") or {}).get(ganador) or 0.0)

        politicas = [("Historica", None, None)]
        for z in params["valores_z"]:
            politicas.append((f"Plan_recursivo_z{z}", g[f"{ganador}__recursivo"].to_numpy(), z))
            politicas.append((f"Replan_semanal_z{z}", g[f"{ganador}__un_paso"].to_numpy(), z))

        for nombre, pron, z in politicas:
            if pron is None:
                r = _simular(demanda, produccion=produccion_real, stock_inicial=stock_ini)
            else:
                r = _simular(demanda, pronostico=pron, stock_inicial=stock_ini, stock_seguridad=z * sigma)
            stock_fin = np.array(r.pop("_stock_fin"))
            for mq in params["multiplicadores_quiebre"]:
                c_mantener = float(np.sum(stock_fin)) * params["tasa_mantener_semanal"] * costo_unidad
                c_quiebre = r["Unidades_Perdidas_Quiebre"] * mq * costo_unidad
                filas.append({
                    "Código": producto, "Modelo": ganador, "Politica": nombre, "z": z,
                    "Mult_Quiebre": mq, "Semanas": len(demanda), "Stock_Inicial": stock_ini, "Origen_Stock_Inicial": origen_stock,
                    **{k: round(v, 2) if isinstance(v, float) else v for k, v in r.items()},
                    "Planchas_Consumidas": round(r["Unidades_Producidas"] * float(meta["sheets_per_unit"]), 2),
                    "Costo_Material_PEN": round(r["Unidades_Producidas"] * costo_unidad, 2),
                    "Costo_Mantener_PEN": round(c_mantener, 2),
                    "Costo_Quiebre_PEN": round(c_quiebre, 2),
                    "Costo_Mantener_mas_Quiebre_PEN": round(c_mantener + c_quiebre, 2),
                })

    df = pd.DataFrame(filas)
    out_csv = os.path.join(output_dir, "EVALUACION_ECONOMICA.csv")
    df.to_csv(out_csv, sep=";", encoding="latin-1", index=False)

    resumen = {}
    if not df.empty:
        base = df[df["Mult_Quiebre"] == params["multiplicador_quiebre_principal"]]
        tot = base.groupby("Politica")[["Planchas_Consumidas", "Unidades_Perdidas_Quiebre", "Costo_Material_PEN",
                                         "Costo_Mantener_PEN", "Costo_Quiebre_PEN",
                                         "Costo_Mantener_mas_Quiebre_PEN"]].sum()
        if "Historica" in tot.index:
            h = tot.loc["Historica"]
            tot["Ahorro_potencial_vs_historica_PEN"] = h["Costo_Mantener_mas_Quiebre_PEN"] - tot["Costo_Mantener_mas_Quiebre_PEN"]
            tot["Planchas_ahorradas_vs_historica"] = h["Planchas_Consumidas"] - tot["Planchas_Consumidas"]
        resumen = tot.round(2).reset_index().to_dict("records")

    out_json = os.path.join(output_dir, "EVALUACION_ECONOMICA_RESUMEN.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({
            "advertencia": "Ahorro POTENCIAL por simulación retrospectiva en el tramo de prueba; "
                           "depende de los supuestos de costo. No es un ahorro demostrado en operación.",
            "parametros": params,
            "productos_omitidos": omitidos,
            "totales_por_politica": resumen,
        }, f, indent=2, ensure_ascii=False, default=str)

    return {"complete": True, "detalle": out_csv, "resumen": out_json}
