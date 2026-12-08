"""
Parámetros del protocolo de evaluación (revisión MDPI Algorithms).

Todos se pueden cambiar con variables de entorno, sin tocar el código.
"""
import os

# Semanas finales de cada serie que se reservan como conjunto de prueba
# cronológico. No se usan para limpiar datos, seleccionar variables,
# ajustar hiperparámetros ni elegir el modelo.
TEST_WEEKS = int(os.environ.get("PREDICAST_TEST_WEEKS", "52"))

# Horizonte del pronóstico de planificación (semanas).
HORIZONTE = int(os.environ.get("PREDICAST_HORIZONTE", "52"))

# Semanas iniciales que se descartan para entrenar (no tienen historia
# suficiente para calcular lags y medias móviles).
MIN_HISTORIA = int(os.environ.get("PREDICAST_MIN_HISTORIA", "4"))

# Folds máximos de la validación cruzada interna (solo con datos de entrenamiento).
N_SPLITS_INTERNO = int(os.environ.get("PREDICAST_N_SPLITS", "5"))

RANDOM_STATE = 42

# Umbrales de Syntetos, Boylan & Croston (2005).
UMBRAL_ADI = 1.32
UMBRAL_CV2 = 0.49

# Tratamiento de pedidos atípicos a nivel de transacción (IQR→mediana y tope P99).
# "no" conserva la demanda real; ver la revisión del artículo (Sección 3.3).
OUTLIERS_TRANSACCION = os.environ.get("PREDICAST_OUTLIERS", "no").strip().lower() in ("si", "sí", "1", "true", "yes")
