# Incident report: run 1
**Status:** HEALED  |  **Priority:** P0  |  **MTTR:** 35.1 ms  |  **Cost:** $0.0146
**Memory fast-path:** no

## Detected issues
- `nulls:quantity` - cascade: schema -> col:quantity
- `nulls:unit_price` - cascade: schema -> col:unit_price
- `schema_missing:amount` - root cause at schema
- `outliers:amount` - cascade: schema -> col:amount
- `schema_extra:None` - root cause at schema

## Actions
- applied: map_by_similarity on `('schema_missing', 'amount')` (confidence 0.667) mapped 'amt' -> 'amount'
- applied: drop_extra on `('schema_extra', None)` (confidence 0.9) dropped unexpected columns ['shipping_fee']
- applied: balanced on `('nulls', 'quantity')` (confidence 0.916) derived/imputed nulls in 'quantity' (0.9% imputed by median)
- applied: balanced on `('nulls', 'unit_price')` (confidence 0.964) derived/imputed nulls in 'unit_price' (0.1% imputed by median)
- applied: balanced on `('outliers', 'amount')` (confidence 0.95) recomputed 47 outliers in 'amount' from lineage