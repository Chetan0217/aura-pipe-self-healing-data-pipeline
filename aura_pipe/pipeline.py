"""Synthetic data pipeline, fault injection and the simulated upstream source.

All data is synthetically generated (guideline 13.3). Every batch has a clean
"ground truth" twin so that repairs can be checked for semantic correctness.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import numpy as np
import pandas as pd

EXPECTED_SCHEMA: dict[str, str] = {
    "order_id": "int",
    "customer_id": "int",
    "region": "str",
    "quantity": "int",
    "unit_price": "float",
    "amount": "float",
}
EXPECTED_ROWS = 1000
SCENARIOS = ["nulls", "schema_drift", "volume_anomaly", "outliers", "empty_batch", "compound"]

# Column renames an upstream team might ship. The last one is deliberately hard to map.
RENAMES = {
    "amount": ["total_amount", "amt", "order_value_usd"],
    "unit_price": ["unitprice", "price_per_unit", "px"],
}


def make_clean(rng: np.random.Generator, n: int = EXPECTED_ROWS) -> pd.DataFrame:
    """Generate one clean batch of e-commerce orders."""
    n = int(n + rng.integers(-40, 41))
    qty = rng.integers(1, 11, size=n)
    price = np.round(rng.lognormal(mean=3.0, sigma=0.5, size=n), 2)
    return pd.DataFrame(
        {
            "order_id": np.arange(1, n + 1),
            "customer_id": rng.integers(1000, 9999, size=n),
            "region": rng.choice(["N", "S", "E", "W"], size=n),
            "quantity": qty,
            "unit_price": price,
            "amount": np.round(qty * price, 2),
        }
    )


@dataclass
class Batch:
    scenario: str
    data: pd.DataFrame          # what the pipeline received (possibly corrupted)
    truth: pd.DataFrame         # what it should have received
    meta: dict


class Source:
    """Simulated upstream source. Transient faults can be fixed by a replay/re-pull,
    which succeeds with probability ``p_available`` per attempt."""

    def __init__(self, truth: pd.DataFrame, rng: np.random.Generator, p_available: float = 0.85):
        self._truth = truth
        self._rng = rng
        self.p_available = p_available
        self.pulls = 0

    def refetch(self) -> Optional[pd.DataFrame]:
        self.pulls += 1
        if self._rng.random() < self.p_available:
            return self._truth.copy()
        return None


# --------------------------------------------------------------------------- faults
def inject_nulls(df, rng, meta):
    cols = list(rng.choice(["quantity", "unit_price", "amount"], size=int(rng.integers(1, 3)), replace=False))
    rate = float(rng.uniform(0.05, 0.50))
    for c in cols:
        if c in df.columns:
            idx = rng.choice(df.index, size=int(rate * len(df)), replace=False)
            df.loc[idx, c] = np.nan
    meta.update(null_cols=cols, null_rate=rate)
    return df


def inject_schema(df, rng, meta):
    if rng.random() < 0.7:
        col = str(rng.choice(list(RENAMES)))
        new = str(rng.choice(RENAMES[col]))
        df = df.rename(columns={col: new})
        meta.update(rename=(col, new))
        if rng.random() < 0.5:  # upstream releases often add columns at the same time
            df["shipping_fee"] = np.round(rng.uniform(0, 15, size=len(df)), 2)
            meta.update(extra="shipping_fee")
    else:
        df["quantity"] = df["quantity"].astype(str)
        meta.update(cast="quantity->str")
    return df


def inject_volume(df, rng, meta):
    keep = float(rng.uniform(0.10, 0.45))
    meta.update(keep_frac=keep)
    return df.sample(frac=keep, random_state=int(rng.integers(1e9))).sort_index()


def inject_outliers(df, rng, meta):
    frac = float(rng.uniform(0.02, 0.08))
    idx = rng.choice(df.index, size=max(1, int(frac * len(df))), replace=False)
    df.loc[idx, "amount"] = df.loc[idx, "amount"] * rng.choice([100, 1000], size=len(idx))
    meta.update(outlier_frac=frac)
    return df


def inject_empty(df, rng, meta):
    return df.iloc[0:0].copy()


FAULTS = {
    "nulls": [inject_nulls],
    "schema_drift": [inject_schema],
    "volume_anomaly": [inject_volume],
    "outliers": [inject_outliers],
    "empty_batch": [inject_empty],
    # cascading failure: an upstream rename plus downstream nulls and bad values
    "compound": [inject_outliers, inject_nulls, inject_schema],
}


TRANSIENT = {"volume_anomaly", "empty_batch"}


def make_source(batch: "Batch", seed: int, p_available: float = 0.85) -> "Source":
    """Transient faults (partial / empty loads) are fixed by a re-pull; for data that is
    corrupt at the source, a re-pull returns the same corrupt data."""
    rng = np.random.default_rng(seed + 7919)
    if batch.scenario in TRANSIENT:
        return Source(batch.truth, rng, p_available)
    return Source(batch.data, rng, 1.0)


class DataPipeline:
    """Produces batches for a named scenario (``clean`` gives an uncorrupted batch)."""

    @staticmethod
    def generate(scenario: str, seed: int) -> Batch:
        rng = np.random.default_rng(seed)
        truth = make_clean(rng)
        df = truth.copy()
        meta: dict = {}
        for fault in FAULTS.get(scenario, []):
            df = fault(df, rng, meta)
        return Batch(scenario, df.reset_index(drop=True), truth, meta)
