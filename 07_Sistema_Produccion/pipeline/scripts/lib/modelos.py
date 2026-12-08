"""
Modelos de ML candidatos del Selective Algorithm Ensemble (SAE) y sus grillas.
Se usan igual en la evaluación (etapa 9) y en el pronóstico final (etapa 10).
"""
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from lib.config_evaluacion import RANDOM_STATE

ML_MODELOS = ["Ridge", "RandomForest", "XGBoost"]

GRILLAS = {
    # Ridge necesita variables estandarizadas para que alpha tenga sentido.
    "Ridge": {"m__alpha": [0.1, 1.0, 10.0, 100.0]},
    "RandomForest": {
        "n_estimators": [200],
        "max_depth": [4, 8, None],
        "min_samples_leaf": [2, 5],
    },
    "XGBoost": {
        "n_estimators": [100, 300],
        "max_depth": [2, 3, 5],
        "learning_rate": [0.05, 0.1],
        "min_child_weight": [3],
    },
}

GRILLA_GLOBAL = {
    "n_estimators": [200, 400],
    "max_depth": [3, 5],
    "learning_rate": [0.05],
    "min_child_weight": [3],
}


def construir_estimador(nombre: str):
    if nombre == "Ridge":
        return Pipeline([("sc", StandardScaler()), ("m", Ridge())])
    if nombre == "RandomForest":
        return RandomForestRegressor(random_state=RANDOM_STATE, n_jobs=1)
    if nombre in ("XGBoost", "Global_XGBoost"):
        return XGBRegressor(random_state=RANDOM_STATE, n_jobs=1, verbosity=0,
                            subsample=0.8, colsample_bytree=0.8)
    raise ValueError(f"Modelo desconocido: {nombre}")
