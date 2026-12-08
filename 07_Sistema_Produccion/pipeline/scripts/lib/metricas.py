"""
Métricas de evaluación del pronóstico.

MAPE se calcula solo en semanas con demanda > 0 y sin tope (la versión
anterior excluía ceros y limitaba cada error a 200 %, sin declararlo).
Se reporta también el MAPE con tope para poder comparar con la versión
anterior, y métricas que no se indefinen con ceros (WAPE y MASE).
"""
import numpy as np


def calcular(y_real, y_pred, y_entrenamiento=None) -> dict:
    y = np.asarray(y_real, dtype=float)
    p = np.asarray(y_pred, dtype=float)
    e = y - p
    mae = float(np.mean(np.abs(e))) if len(e) else np.nan
    rmse = float(np.sqrt(np.mean(e ** 2))) if len(e) else np.nan
    suma = float(np.sum(y))
    wape = float(np.sum(np.abs(e)) / suma * 100) if suma > 0 else np.nan
    sesgo = float(np.sum(p - y) / suma * 100) if suma > 0 else np.nan  # >0 = sobreestima
    mask = y > 0
    if mask.any():
        ape = np.abs(e[mask]) / y[mask] * 100
        mape = float(np.mean(ape))
        mape_tope = float(np.mean(np.clip(ape, 0, 200)))
    else:
        mape = mape_tope = np.nan
    var = float(np.sum((y - y.mean()) ** 2)) if len(y) else 0.0
    r2 = float(1 - np.sum(e ** 2) / var) if var > 0 else np.nan
    mase = np.nan
    if y_entrenamiento is not None and len(y_entrenamiento) > 1:
        escala = float(np.mean(np.abs(np.diff(np.asarray(y_entrenamiento, dtype=float)))))
        mase = mae / escala if escala > 0 else np.nan
    return {
        "MAE": mae, "RMSE": rmse, "WAPE_%": wape, "MAPE_%": mape,
        "MAPE_tope200_%": mape_tope, "Sesgo_%": sesgo, "R2": r2, "MASE": mase,
        "n": int(len(y)),
    }
