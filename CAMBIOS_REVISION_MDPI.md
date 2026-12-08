# Cambios del pipeline para la revisión de *Algorithms* (algorithms-4735345)

Rama: `correcciones-revision-mdpi`. Todos los cambios están en `07_Sistema_Produccion/pipeline/`.

## Qué responde cada cambio

| Comentario | Archivo | Cambio |
|---|---|---|
| R1.1, R2.1 fuga de datos | `lib/features_causales.py` (nuevo), `lib/agregacion_features.py` | Todas las variables usan solo t-1 o anterior más el calendario de t. Se eliminan Trend_vs_MA4/MA8, Ratio_Min_Max, Ratio_Transacciones, Variabilidad_Intra, las modas de Empresa/Canal/Punto, Anomalia_Binaria y Semana_Consecutivas_Venta. Sin `bfill`. |
| R1.2, R2.1 ADI/CV² e interpolación | `lib/features_causales.py`, `05B_ANALISIS_CLUSTERING_ADI_CV.py` | Semanas sin venta = 0 (sin interpolación) hasta la última fecha de la base. Clasificación con 4 categorías (SMOOTH, ERRATIC, INTERMITTENT, LUMPY); antes la demanda suave se etiquetaba como ERRATIC. ADI/CV² con datos de entrenamiento. |
| R1.3, R2.5 validación anidada | `lib/optimizacion_hiperparametros.py`, `lib/config_evaluacion.py` | Últimas 52 semanas de cada SKU como prueba cronológica. Hiperparámetros y elección de modelo solo con entrenamiento (TimeSeriesSplit). La prueba se usa una vez. |
| R1.4, R2.4 métodos base y valor del SAE | `lib/baselines.py` (nuevo), `lib/optimizacion_hiperparametros.py` | Se comparan Naive, Naive estacional, MA4, SES, ARIMA(1,1,1) y Croston-SBA. Se reporta SAE (mejor ML) y SAE_plus (mejor entre ML y bases), ambos elegidos sin mirar la prueba. |
| R2.5 modelo global | `lib/optimizacion_hiperparametros.py` | XGBoost global con todos los SKU en escala relativa, como comparación. |
| R1.5, R2.1 colapso recursivo | `lib/predicciones_final.py`, `lib/features_causales.py` | Orden por fecha (antes solo por número de semana, sin año). En cada paso se recalculan todas las variables. Se elimina el índice estacional multiplicativo. Intervalos con el error recursivo real del tramo de prueba. |
| R1.6, R2.1 ahorro económico | `lib/evaluacion_economica.py` (nuevo) | Simulación de inventario en el tramo de prueba con costo de mantener y costo de quiebre de stock; sensibilidad del costo de quiebre y del stock de seguridad. Se reporta como ahorro potencial. |
| Métricas | `lib/metricas.py` (nuevo) | MAPE sin tope (antes con tope de 200 % sin declararlo), más WAPE, MASE, sesgo, R². |
| Limpieza | `lib/limpieza_preprocesamiento.py` | Umbrales IQR solo con el periodo de entrenamiento; las semanas de prueba no se modifican. |
| Selección de variables | `lib/seleccion_filtrado_features.py` | Correlaciones y VIF solo con entrenamiento. |

## Archivos de resultados nuevos (en `EDA_DIR`)

- `EVALUACION_HOLDOUT.csv`: métricas por SKU, modelo y modo (`un_paso` y `recursivo`).
- `RESUMEN_EVALUACION.csv`: promedios por modelo; base de las nuevas tablas del artículo.
- `BACKTEST_PREDICCIONES.csv`: real vs. pronóstico semana a semana en prueba; base para regenerar la Figura 5.
- `EVALUACION_ECONOMICA.csv` y `EVALUACION_ECONOMICA_RESUMEN.json`.

## Antes de correrlo

1. Revisar los costos en `PARAMETROS_ECONOMICOS.json` (opcional, en `EDA_DIR`). Si no existe, se usan supuestos: mantener inventario = 0.4 % semanal del costo de material; quiebre = 1 × costo de material por unidad.
2. Correr el pipeline por empresa (`DATA_DIR` de cada una).
3. Correr las pruebas: `pytest tests/test_revision_causalidad.py`.

Parámetros por variable de entorno: `PREDICAST_TEST_WEEKS` (52), `PREDICAST_HORIZONTE` (52), `PREDICAST_N_SPLITS` (5), `PREDICAST_SKUS` (lista fija de SKU separados por coma; en el artículo: "CER 001,CER 005,CEO 006,CEO 001,CERE 002,CER 004,CER 008").

## Pendiente fuera del código

- Explicar en el artículo cómo cada empresa eligió sus 7 códigos y que el filtro Pareto solo se probó en Electro SVM (R2.3).
- Rehacer las Figuras 1, 2, 3 y 5 (R2.2).
- Actualizar resumen, introducción, resultados y conclusiones con los números nuevos.

## Correcciones de datos (8 dic 2026)

- **Demanda real:** las reglas de outliers por transacción (tope P99 y reemplazo IQR→mediana) quedan desactivadas por defecto (`PREDICAST_OUTLIERS=no`). En la empresa piloto eliminaban cerca de un tercio de la demanda de 2025 porque recortaban pedidos grandes reales. Se reactivan con `PREDICAST_OUTLIERS=si`.
- **Stock reconstruido** (`analisis_datos_reales._clean`, regla 4): el `Saldo` de las exportaciones acumulaba las "Aperturas" de todos los años. Ahora se reconstruye como "Saldo Anterior" del año + entradas de producción − salidas. El cierre de cada año coincide con el "Saldo Anterior" del año siguiente; el valor original queda en `Saldo_ERP`.
- **Evaluación económica:** usa como stock inicial el stock real al cierre del entrenamiento y agrega z = 2.33. La simulación de la producción histórica reproduce el stock real de fin de año (98 744 frente a 98 982 unidades).
- **Dashboard:** las predicciones mantienen el orden de columnas que lee `api/predictions.js`, METADATA vuelve a traer r2/mae/rmse/mape y la comparativa de modelos muestra en color a los ganadores estadísticos (SES, ARIMA, MA4).
