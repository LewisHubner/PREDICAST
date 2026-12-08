"""
Etapa 7 — Clasificación de la demanda ADI/CV² (Syntetos, Boylan & Croston, 2005).

Corrección de la revisión (Revisor 1 punto 2, Revisor 2 punto 1):
  - Se usan las cuatro categorías: SMOOTH, ERRATIC, INTERMITTENT y LUMPY.
    La versión anterior solo tenía dos grupos y clasificaba la demanda suave
    (ADI < 1.32 y CV² < 0.49) como "ERRATIC".
  - ADI y CV² se calculan con la serie semanal con ceros reales (sin
    interpolación) y solo con el periodo de entrenamiento.

Grupos de modelado (se mantienen las claves que leen las etapas siguientes):
  GRUPO_1 = SMOOTH + ERRATIC        -> demanda frecuente
  GRUPO_2 = INTERMITTENT + LUMPY    -> demanda espaciada (se agrega Croston/SBA)
Todos los productos se modelan y evalúan; el grupo solo cambia la lista de
métodos base que se comparan.
"""
import json
import os
import sys
from datetime import datetime

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.config_evaluacion import TEST_WEEKS, UMBRAL_ADI, UMBRAL_CV2  # noqa: E402

OUTPUT_DIR = os.environ.get("EDA_DIR", os.path.join(os.getcwd(), "EDA_Outputs"))
os.makedirs(OUTPUT_DIR, exist_ok=True)


def clasificar(adi: float, cv2: float) -> str:
    if not np.isfinite(adi) or not np.isfinite(cv2):
        return "SIN_DATOS"
    if adi < UMBRAL_ADI:
        return "SMOOTH" if cv2 < UMBRAL_CV2 else "ERRATIC"
    return "INTERMITTENT" if cv2 < UMBRAL_CV2 else "LUMPY"


features_file = os.path.join(OUTPUT_DIR, "FEATURES_SEMANAL_PARA_MODELOS.csv")
df_features = pd.read_csv(features_file, sep=";", encoding="latin-1", parse_dates=["Fecha"])

resultados = []
for producto in sorted(df_features["Código"].unique()):
    d = df_features[df_features["Código"] == producto].sort_values("Fecha")
    # Solo el periodo de entrenamiento (se excluyen las semanas de prueba).
    if len(d) > TEST_WEEKS * 2:
        d = d.iloc[:-TEST_WEEKS]
    y = d["Salida"].to_numpy(dtype=float)
    total = len(y)
    positivas = y[y > 0]
    adi = total / len(positivas) if len(positivas) > 0 else np.inf
    if len(positivas) > 1 and positivas.mean() > 0:
        cv2 = float((positivas.std(ddof=1) / positivas.mean()) ** 2)
    else:
        cv2 = np.nan
    clase = clasificar(adi, cv2)
    grupo = "GRUPO_1" if clase in ("SMOOTH", "ERRATIC") else "GRUPO_2"
    resultados.append({
        "Código": producto,
        "ADI": round(float(adi), 4) if np.isfinite(adi) else None,
        "CV2": round(float(cv2), 4) if np.isfinite(cv2) else None,
        "Semanas_Totales": int(total),
        "Semanas_Con_Demanda": int(len(positivas)),
        "Pct_Semanas_Demanda": round(len(positivas) / total * 100, 2) if total else 0.0,
        "Media_Demanda_Positiva": round(float(positivas.mean()), 2) if len(positivas) else 0.0,
        "Cluster_Clasificacion": clase,
        "Grupo_Asignado": grupo,
    })

df_clustering = pd.DataFrame(resultados)
for _, r in df_clustering.iterrows():
    print(f"  {r['Código']}: ADI={r['ADI']}  CV²={r['CV2']}  -> {r['Cluster_Clasificacion']} ({r['Grupo_Asignado']})")

g1 = df_clustering.loc[df_clustering["Grupo_Asignado"] == "GRUPO_1", "Código"].tolist()
g2 = df_clustering.loc[df_clustering["Grupo_Asignado"] == "GRUPO_2", "Código"].tolist()

metadata = {
    "fecha_generacion": datetime.now().isoformat(),
    "metodologia": "Syntetos, Boylan & Croston (2005) - ADI/CV², 4 categorías",
    "periodo": f"Solo entrenamiento (se excluyen las últimas {TEST_WEEKS} semanas)",
    "thresholds": {"ADI": UMBRAL_ADI, "CV2": UMBRAL_CV2},
    "conteo_por_clase": df_clustering["Cluster_Clasificacion"].value_counts().to_dict(),
    "grupos": {
        "GRUPO_1": {
            "nombre": "Demanda frecuente (SMOOTH + ERRATIC)",
            "descripcion": f"ADI < {UMBRAL_ADI}",
            "productos": g1,
            "conteo": len(g1),
        },
        "GRUPO_2": {
            "nombre": "Demanda espaciada (INTERMITTENT + LUMPY)",
            "descripcion": f"ADI >= {UMBRAL_ADI}",
            "productos": g2,
            "conteo": len(g2),
        },
    },
    "detalles_por_producto": df_clustering.to_dict("records"),
}

with open(os.path.join(OUTPUT_DIR, "CLUSTERING_METADATA.json"), "w", encoding="utf-8") as f:
    json.dump(metadata, f, indent=2, ensure_ascii=False)
df_clustering.to_csv(os.path.join(OUTPUT_DIR, "CLUSTERING_ANALISIS_DETALLADO.csv"),
                     sep=";", encoding="latin-1", index=False)
print("  [OK] CLUSTERING_METADATA.json, CLUSTERING_ANALISIS_DETALLADO.csv")
