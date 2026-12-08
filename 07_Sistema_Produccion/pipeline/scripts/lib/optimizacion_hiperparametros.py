"""
Etapa 9 — Ajuste de hiperparámetros, selección de modelo y evaluación.
Provee `run_optimizacion_hiperparametros(features_dir, output_dir, clustering_metadata_path=None)`.

Protocolo corregido (Revisor 1 puntos 3-5, Revisor 2 puntos 1, 4 y 5):

1. Tramo de prueba cronológico: las últimas TEST_WEEKS semanas de cada
   producto quedan fuera de todo ajuste y selección.
2. Validación cruzada anidada: con los datos de entrenamiento se ajustan los
   hiperparámetros (TimeSeriesSplit) y se elige el modelo. El tramo de prueba
   se usa una sola vez, para reportar el error final.
3. Candidatos:
     - ML local por SKU: Ridge, RandomForest, XGBoost.
     - Métodos base: Naive, Naive estacional, MA4, SES, ARIMA(1,1,1) y, para
       demanda espaciada, Croston-SBA.
     - Modelo global: un XGBoost entrenado con todos los SKU juntos en escala
       relativa (se reporta como comparación, no entra en la selección).
4. Dos modos de evaluación en el tramo de prueba:
     - un_paso: pronóstico semana a semana con la venta real hasta t-1
       (re-planificación semanal).
     - recursivo: pronóstico a H semanas desde el inicio del tramo de prueba,
       sin ver ninguna venta del tramo (planificación anual).
5. SAE = mejor modelo de ML según la validación interna (definición del
   artículo). SAE_plus = mejor entre ML y métodos base, también según la
   validación interna. Ninguno se elige mirando el tramo de prueba.

Salidas:
  REPORTE_OPTIMIZACION_HIPERPARAMETROS.json (mismas claves que antes + nuevas)
  EVALUACION_HOLDOUT.csv   (métricas por SKU, modelo y modo)
  RESUMEN_EVALUACION.csv   (promedios por modelo y modo)
  BACKTEST_PREDICCIONES.csv (predicciones semanales del tramo de prueba)
"""
import json
import os
import warnings

import numpy as np
import pandas as pd
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit

from lib import baselines, metricas
from lib.config_evaluacion import MIN_HISTORIA, N_SPLITS_INTERNO, TEST_WEEKS
from lib.features_causales import FEATURE_COLUMNS, ModeloEscalado, pronostico_recursivo
from lib.modelos import GRILLA_GLOBAL, GRILLAS, ML_MODELOS, construir_estimador

warnings.filterwarnings("ignore")


def _particion(d: pd.DataFrame):
    """Posiciones (en d) de las filas de entrenamiento y de prueba."""
    if "Usable" in d.columns:
        usables = np.flatnonzero(d["Usable"].to_numpy() == 1)
    else:
        usables = np.arange(MIN_HISTORIA, len(d))
    h = TEST_WEEKS if len(usables) > 2 * TEST_WEEKS else max(4, len(usables) // 4)
    return usables[:-h], usables[-h:]


def _folds(n_train: int):
    n_splits = min(N_SPLITS_INTERNO, max(2, n_train // 26))
    return list(TimeSeriesSplit(n_splits=n_splits).split(np.arange(n_train)))


def _folds_por_fecha(fechas: pd.Series):
    """Folds temporales para datos de varios SKU: se corta por fecha."""
    unicas = np.sort(fechas.unique())
    n_splits = min(N_SPLITS_INTERNO, max(2, len(unicas) // 26))
    folds = []
    for a, b in TimeSeriesSplit(n_splits=n_splits).split(unicas):
        tr = np.flatnonzero(fechas.isin(unicas[a]).to_numpy())
        va = np.flatnonzero(fechas.isin(unicas[b]).to_numpy())
        folds.append((tr, va))
    return folds


def _nan_a_none(v):
    if isinstance(v, (float, np.floating)) and not np.isfinite(v):
        return None
    if isinstance(v, np.generic):
        return v.item()
    return v


def _limpiar(obj):
    if isinstance(obj, dict):
        return {str(k): _limpiar(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_limpiar(v) for v in obj]
    return _nan_a_none(obj)


def run_optimizacion_hiperparametros(features_dir: str, output_dir: str, clustering_metadata_path: str = None):
    FEATURES_DIR, OUTPUT_DIR = features_dir, output_dir
    if clustering_metadata_path is None:
        clustering_metadata_path = os.path.join(FEATURES_DIR, "CLUSTERING_METADATA.json")
    with open(clustering_metadata_path, "r", encoding="utf-8") as f:
        clustering = json.load(f)

    grupo_de, clase_de = {}, {}
    for g in ("GRUPO_1", "GRUPO_2"):
        for p in clustering.get("grupos", {}).get(g, {}).get("productos", []):
            grupo_de[str(p)] = g
    for det in clustering.get("detalles_por_producto", []):
        clase_de[str(det.get("Código"))] = det.get("Cluster_Clasificacion")

    df = pd.read_csv(os.path.join(FEATURES_DIR, "FEATURES_SEMANAL_PARA_MODELOS.csv"), sep=";", encoding="latin-1")
    df["Código"] = df["Código"].astype(str)
    df["Fecha"] = pd.to_datetime(df["Fecha"], errors="coerce")
    feature_cols = [c for c in FEATURE_COLUMNS if c in df.columns]

    filas_metricas, backtests, reporte, contexto = [], [], {}, {}

    # ── 1. Modelos locales y métodos base, SKU por SKU ──────────────────────
    for producto in sorted(grupo_de):
        d = df[df["Código"] == producto].sort_values("Fecha").reset_index(drop=True)
        if len(d) < MIN_HISTORIA + 30:
            reporte[producto] = {"error": "Serie demasiado corta"}
            continue
        y = d["Salida"].to_numpy(dtype=float)
        X = d[feature_cols].astype(float)
        tr, te = _particion(d)
        T, H = int(te[0]), len(te)
        folds = _folds(len(tr))
        y_tr, y_te = y[tr], y[te]

        cv_mae, params, estimadores = {}, {}, {}
        pred_1, pred_rec = {}, {}

        for nombre in ML_MODELOS:
            gs = GridSearchCV(construir_estimador(nombre), GRILLAS[nombre], cv=folds,
                              scoring="neg_mean_absolute_error", n_jobs=1, refit=True)
            gs.fit(X.iloc[tr], y_tr)
            cv_mae[nombre] = float(-gs.best_score_)
            params[nombre] = gs.best_params_
            est = gs.best_estimator_
            estimadores[nombre] = est
            pred_1[nombre] = np.clip(est.predict(X.iloc[te]), 0, None)
            pred_rec[nombre] = pronostico_recursivo(est, d["Fecha"].iloc[:T], y[:T], H, feature_cols)

        lista_base = baselines.BASELINES_ESPACIADA if grupo_de[producto] == "GRUPO_2" else baselines.BASELINES_FRECUENTE
        for nombre in lista_base:
            errores = [np.mean(np.abs(y[tr[b]] - baselines.un_paso(nombre, y, tr[b]))) for _, b in folds]
            cv_mae[nombre] = float(np.mean(errores))
            pred_1[nombre] = baselines.un_paso(nombre, y, te)
            pred_rec[nombre] = baselines.multi_paso(nombre, y[:T], H)

        sae = min(ML_MODELOS, key=lambda m: cv_mae[m])
        sae_plus = min(cv_mae, key=cv_mae.get)
        pred_1["SAE"], pred_rec["SAE"] = pred_1[sae], pred_rec[sae]
        pred_1["SAE_plus"], pred_rec["SAE_plus"] = pred_1[sae_plus], pred_rec[sae_plus]

        contexto[producto] = {"d": d, "X": X, "y": y, "tr": tr, "te": te, "T": T, "H": H,
                              "pred_1": pred_1, "pred_rec": pred_rec, "cv_mae": cv_mae,
                              "params": params, "sae": sae, "sae_plus": sae_plus}

    # ── 2. Modelo global con todos los SKU (escala relativa) ─────────────────
    if contexto:
        partes_X, partes_y, partes_f = [], [], []
        for producto, c in contexto.items():
            mu = float(np.mean(c["y"][c["tr"]])) or 1.0
            c["escala"] = mu if mu > 0 else 1.0
            partes_X.append(ModeloEscalado.escalar(c["X"].iloc[c["tr"]], c["escala"]))
            partes_y.append(c["y"][c["tr"]] / c["escala"])
            partes_f.append(c["d"]["Fecha"].iloc[c["tr"]])
        Xg = pd.concat(partes_X, ignore_index=True)
        yg = np.concatenate(partes_y)
        fg = pd.concat(partes_f, ignore_index=True)
        gs_g = GridSearchCV(construir_estimador("Global_XGBoost"), GRILLA_GLOBAL, cv=_folds_por_fecha(fg),
                            scoring="neg_mean_absolute_error", n_jobs=1, refit=True)
        gs_g.fit(Xg, yg)
        modelo_global = gs_g.best_estimator_
        for producto, c in contexto.items():
            m = ModeloEscalado(modelo_global, c["escala"], feature_cols)
            c["pred_1"]["Global_XGBoost"] = np.clip(m.predict(c["X"].iloc[c["te"]]), 0, None)
            c["pred_rec"]["Global_XGBoost"] = pronostico_recursivo(
                m, c["d"]["Fecha"].iloc[:c["T"]], c["y"][:c["T"]], c["H"], feature_cols)
        reporte_global = {"hiperparametros": gs_g.best_params_, "cv_mae_relativo": float(-gs_g.best_score_)}
    else:
        reporte_global = {}

    # ── 3. Métricas en el tramo de prueba y reporte ──────────────────────────
    for producto, c in contexto.items():
        y, tr, te = c["y"], c["tr"], c["te"]
        y_te = y[te]
        met = {"un_paso": {}, "recursivo": {}}
        for modo, preds in (("un_paso", c["pred_1"]), ("recursivo", c["pred_rec"])):
            for nombre, p in preds.items():
                m = metricas.calcular(y_te, p, y[tr])
                met[modo][nombre] = m
                filas_metricas.append({
                    "Código": producto, "Clase_Demanda": clase_de.get(producto), "Modelo": nombre,
                    "Modo": modo, "CV_MAE_entrenamiento": c["cv_mae"].get(nombre),
                    "Elegido_SAE": nombre == c["sae"], "Elegido_SAE_plus": nombre == c["sae_plus"], **m,
                })

        bt = pd.DataFrame({"Código": producto, "Fecha": c["d"]["Fecha"].iloc[te].dt.date.astype(str).values,
                           "h": np.arange(1, len(te) + 1), "Real": y_te})
        for nombre, p in c["pred_1"].items():
            bt[f"{nombre}__un_paso"] = np.round(p, 3)
        for nombre, p in c["pred_rec"].items():
            bt[f"{nombre}__recursivo"] = np.round(p, 3)
        backtests.append(bt)

        ganador = c["sae_plus"]
        es_ml = ganador in ML_MODELOS
        m1 = met["un_paso"][ganador]
        err_rec = y_te - c["pred_rec"][ganador]
        rmse_por_h = [float(np.sqrt(np.mean(err_rec[:k] ** 2))) for k in range(1, len(err_rec) + 1)]

        reporte[producto] = {
            "clase_demanda": clase_de.get(producto),
            "grupo": grupo_de.get(producto),
            "algoritmo_ganador": ganador,
            "tipo_ganador": "ml" if es_ml else "base",
            "hiperparametros_ganador": c["params"].get(ganador, {}) if es_ml else {},
            "algoritmo_ganador_solo_ml": c["sae"],
            "hiperparametros_solo_ml": c["params"][c["sae"]],
            "cv_mae_entrenamiento": c["cv_mae"],
            "metricas_test": {"Algoritmo": ganador, "R2": m1["R2"], "MAE": m1["MAE"], "RMSE": m1["RMSE"],
                              "MAPE": m1["MAPE_%"], "WAPE": m1["WAPE_%"], "MASE": m1["MASE"]},
            "metricas_test_recursivo": met["recursivo"][ganador],
            "metricas_test_todos": met,
            "comparativa": {n: {"R2": v["R2"], "MAE": v["MAE"], "MAPE": v["MAPE_%"]}
                            for n, v in met["un_paso"].items()},
            "rmse_recursivo_acumulado_por_h": rmse_por_h,
            "semanas_test": int(len(te)),
            "inicio_test": str(c["d"]["Fecha"].iloc[te[0]].date()),
            "fin_test": str(c["d"]["Fecha"].iloc[te[-1]].date()),
        }

    df_met = pd.DataFrame(filas_metricas)
    df_met.to_csv(os.path.join(OUTPUT_DIR, "EVALUACION_HOLDOUT.csv"), sep=";", encoding="latin-1", index=False)

    resumen = pd.DataFrame()
    if not df_met.empty:
        resumen = (df_met.groupby(["Modo", "Modelo"])
                   .agg(MAPE_medio=("MAPE_%", "mean"), WAPE_medio=("WAPE_%", "mean"),
                        MASE_medio=("MASE", "mean"), R2_medio=("R2", "mean"),
                        Sesgo_medio=("Sesgo_%", "mean"), SKUs=("Código", "nunique"))
                   .reset_index().sort_values(["Modo", "WAPE_medio"]))
        resumen.to_csv(os.path.join(OUTPUT_DIR, "RESUMEN_EVALUACION.csv"), sep=";", encoding="latin-1", index=False)
    if backtests:
        pd.concat(backtests, ignore_index=True).to_csv(
            os.path.join(OUTPUT_DIR, "BACKTEST_PREDICCIONES.csv"), sep=";", encoding="latin-1", index=False)

    salida = {
        "protocolo": {
            "tramo_prueba_semanas": TEST_WEEKS,
            "validacion_interna": f"TimeSeriesSplit (hasta {N_SPLITS_INTERNO} folds) solo con entrenamiento",
            "seleccion": "SAE = mejor ML por MAE de validación interna; SAE_plus = mejor entre ML y métodos base",
            "variables": "Solo t-1 o anteriores + calendario (ver features_causales.py)",
            "mape": "Semanas con demanda > 0, sin tope; MAPE_tope200 solo para comparar con la versión anterior",
        },
        "modelo_global": reporte_global,
        "resumen": resumen.to_dict("records") if not resumen.empty else [],
        "grupo_1": reporte,  # se mantiene la clave que leen la etapa 10 y el frontend
    }
    archivo_reporte = os.path.join(OUTPUT_DIR, "REPORTE_OPTIMIZACION_HIPERPARAMETROS.json")
    with open(archivo_reporte, "w", encoding="utf-8") as f:
        json.dump(_limpiar(salida), f, indent=2, ensure_ascii=False)

    return {"reporte": archivo_reporte, "detalle": reporte}
