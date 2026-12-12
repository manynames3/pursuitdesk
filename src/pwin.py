"""Heuristic ranges, not calibrated win probabilities."""
import re
from typing import Any, Dict, Mapping, Optional


def _pipeline_pwin_estimate(row: Mapping[str, Any]) -> Dict[str, Any]:
    fit_score = _to_float(row.get("dashboard_relevance_score"), 0)
    display_mode = "capture_fit" if _is_market_research_opportunity(row) else "p_win_range"
    estimate = 0.08 + min(0.12, fit_score * 0.18)
    cap = 0.16 if display_mode == "capture_fit" else 0.24
    estimate = _clamp(estimate, 0.06, cap)
    return {
        "estimated_p_win": round(estimate, 3),
        "p_win_range": _pwin_range(estimate, "low", cap=cap),
        "p_win_display_mode": display_mode,
    }


def _normalize_pwin_baseline(
    baseline: Mapping[str, Any],
    reference_baseline: Mapping[str, Any],
    opportunity: Mapping[str, Any],
) -> Dict[str, Any]:
    normalized = dict(baseline or {})
    raw_pwin = _to_float(normalized.get("estimated_p_win"), 0.12)
    confidence = str(normalized.get("confidence") or "low").lower()
    model_scope = str(normalized.get("model_scope") or "")
    historical_matches = _to_int(normalized.get("historical_match_count"), 0)
    market_reference = _to_float(reference_baseline.get("estimated_p_win"), raw_pwin)
    structural_only = "structural_only" in model_scope or historical_matches == 0
    display_mode = "capture_fit" if _is_market_research_opportunity(opportunity) else "p_win_range"

    if display_mode == "capture_fit":
        cap = 0.16 if structural_only else 0.24
        adjusted = _clamp(raw_pwin, 0.04, cap)
    elif structural_only:
        cap = 0.24
        adjusted = _clamp(raw_pwin, 0.08, cap)
    else:
        weight = {"high": 0.85, "medium": 0.55}.get(confidence, 0.30)
        cap = {"high": 0.50, "medium": 0.35}.get(confidence, 0.24)
        inputs = normalized.get("score_inputs") if isinstance(normalized.get("score_inputs"), Mapping) else {}
        if (
            confidence == "high"
            and historical_matches >= 75
            and _to_float(inputs.get("our_relevance_signal"), 0) >= 0.80
            and _to_float(inputs.get("partner_depth_score"), 0) >= 0.60
        ):
            cap = 0.58
        adjusted = _clamp(market_reference + weight * (raw_pwin - market_reference), 0.06, cap)

    normalized["estimated_p_win_raw"] = round(raw_pwin, 3)
    normalized["estimated_p_win"] = round(adjusted, 3)
    normalized["p_win_range"] = _pwin_range(adjusted, confidence, cap=cap)
    normalized["p_win_display_mode"] = display_mode
    notes = list(normalized.get("notes") or [])
    if structural_only:
        notes.append("P-win is capped because this opportunity lacks historical/embedding-backed competitor evidence.")
    if display_mode == "capture_fit":
        notes.append("Market-research notices are shown as capture fit rather than proposal-stage P-win.")
    elif abs(adjusted - raw_pwin) >= 0.01:
        notes.append("P-win is confidence-adjusted toward the market baseline to avoid false precision.")
    normalized["notes"] = notes
    return normalized


def _pwin_range(center: float, confidence: str, cap: Optional[float] = None) -> Dict[str, Any]:
    margin = {"high": 0.035, "medium": 0.045}.get(str(confidence or "low").lower(), 0.05)
    ceiling = cap if cap is not None else 0.50
    low = _clamp(center - margin, 0.03, ceiling)
    high = _clamp(center + margin, low, ceiling)
    return {
        "low": round(low, 3),
        "high": round(high, 3),
        "label": f"{round(low * 100)}-{round(high * 100)}%",
    }


def _is_market_research_opportunity(opportunity: Mapping[str, Any]) -> bool:
    text = " ".join(
        str(opportunity.get(key) or "")
        for key in ("opportunity_type", "base_type", "title", "set_aside_description")
    ).lower()
    return bool(re.search(r"\brfi\b", text)) or any(
        marker in text
        for marker in (
            "request for information",
            "sources sought",
            "source sought",
            "special notice",
            "presolicitation",
            "pre-solicitation",
            "market research",
        )
    )


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None or value == "":
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _to_int(value: Any, default: int = 0) -> int:
    try:
        if value is None or value == "":
            return default
        return int(value)
    except (TypeError, ValueError):
        return default


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))
