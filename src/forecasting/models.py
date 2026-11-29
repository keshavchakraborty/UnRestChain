"""Stage-2 temporal sequence models for unrest emergence and escalation forecasting."""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np


@dataclass
class ForecastResult:
    """Explainable Stage-2 forecast output for a region."""

    region: str
    emergence_prob: float
    escalation_prob: float
    risk_level: str  # LOW, MODERATE, HIGH, CRITICAL
    window_attention: List[float]
    rationale: str


def _classify_risk(emergence_prob: float, escalation_prob: float) -> str:
    """Map probabilities to human-readable operational alert levels."""
    score = max(emergence_prob, escalation_prob * 1.15)
    if score >= 0.75:
        return "CRITICAL"
    if score >= 0.55:
        return "HIGH"
    if score >= 0.30:
        return "MODERATE"
    return "LOW"


class HeuristicSequenceForecaster:
    """Lightweight, interpretable lifecycle-weighted sequence forecaster.

    Useful as a fast CPU baseline and fallback when no trained PyTorch checkpoint is loaded.
    Weights recent mobilization, assembly, and escalation signals higher than older grievances.
    """

    def predict(
        self,
        sequence: np.ndarray,
        region: str = "UNKNOWN",
        recent_triggers: Optional[List[str]] = None,
    ) -> ForecastResult:
        """Predict emergence & escalation probabilities from `[seq_len, num_features]`."""
        if sequence.ndim != 2 or sequence.shape[0] == 0:
            raise ValueError("sequence must have shape (seq_len, num_features) with seq_len > 0")

        seq_len = sequence.shape[0]
        # Exponential recency weights
        raw_weights = np.exp(np.linspace(-1.0, 0.0, seq_len))
        attn = (raw_weights / raw_weights.sum()).tolist()

        # Feature indices: 0=griev, 1=mob, 2=assem, 3=esc, 5=actors, 6=scale, 7=esc_ind
        weighted = np.sum(sequence * np.array(attn)[:, None], axis=0)
        emerge_logit = (
            -1.4
            + 0.35 * weighted[0]
            + 0.85 * weighted[1]
            + 0.95 * weighted[2]
            + 1.10 * weighted[3]
            + 0.30 * weighted[5]
            + 0.35 * weighted[6]
        )
        esc_logit = (
            -2.0
            + 0.30 * weighted[1]
            + 0.55 * weighted[2]
            + 1.45 * weighted[3]
            + 0.70 * weighted[7]
        )

        emerge_prob = float(1.0 / (1.0 + np.exp(-emerge_logit)))
        esc_prob = float(1.0 / (1.0 + np.exp(-esc_logit)))
        risk = _classify_risk(emerge_prob, esc_prob)

        triggers_str = ", ".join(recent_triggers[:3]) if recent_triggers else "none"
        rationale = (
            f"Region={region} | Risk={risk} | "
            f"Weighted signals: grievance={weighted[0]:.2f}, mobilization={weighted[1]:.2f}, "
            f"assembly={weighted[2]:.2f}, escalation={weighted[3]:.2f} | "
            f"Recent triggers: {triggers_str}"
        )

        return ForecastResult(
            region=region,
            emergence_prob=round(emerge_prob, 4),
            escalation_prob=round(esc_prob, 4),
            risk_level=risk,
            window_attention=[round(a, 4) for a in attn],
            rationale=rationale,
        )


class UnrestGRUForecaster:
    """PyTorch Bi-GRU + Temporal Attention model for unrest emergence & escalation."""

    def __init__(self, input_dim: int = 12, hidden_dim: int = 32, num_layers: int = 1) -> None:
        import torch
        import torch.nn as nn

        class _GRUModule(nn.Module):
            def __init__(self) -> None:
                super().__init__()
                self.gru = nn.GRU(
                    input_size=input_dim,
                    hidden_size=hidden_dim,
                    num_layers=num_layers,
                    batch_first=True,
                    bidirectional=True,
                )
                self.attn = nn.Linear(hidden_dim * 2, 1)
                self.head = nn.Sequential(
                    nn.Linear(hidden_dim * 2, 32),
                    nn.ReLU(),
                    nn.Linear(32, 2),  # [emergence_logit, escalation_logit]
                )

            def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
                out, _ = self.gru(x)  # (B, T, 2H)
                scores = self.attn(out).squeeze(-1)  # (B, T)
                weights = torch.softmax(scores, dim=-1)  # (B, T)
                context = torch.sum(out * weights.unsqueeze(-1), dim=1)  # (B, 2H)
                logits = self.head(context)  # (B, 2)
                return logits, weights

        self.torch = torch
        self.model = _GRUModule()

    def predict(
        self,
        sequence: np.ndarray,
        region: str = "UNKNOWN",
        recent_triggers: Optional[List[str]] = None,
    ) -> ForecastResult:
        """Run inference on a single `[seq_len, num_features]` numpy array."""
        self.model.eval()
        with self.torch.no_grad():
            tensor_x = self.torch.tensor(sequence, dtype=self.torch.float32).unsqueeze(0)
            logits, weights = self.model(tensor_x)
            probs = self.torch.sigmoid(logits).squeeze(0).numpy()
            attn = weights.squeeze(0).numpy().tolist()

        emerge_prob = float(probs[0])
        esc_prob = float(probs[1])
        risk = _classify_risk(emerge_prob, esc_prob)
        triggers_str = ", ".join(recent_triggers[:3]) if recent_triggers else "none"

        return ForecastResult(
            region=region,
            emergence_prob=round(emerge_prob, 4),
            escalation_prob=round(esc_prob, 4),
            risk_level=risk,
            window_attention=[round(float(a), 4) for a in attn],
            rationale=f"GRU Forecast for {region} ({risk}) | Recent triggers: {triggers_str}",
        )
