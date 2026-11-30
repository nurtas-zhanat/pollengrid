from fastapi import APIRouter, HTTPException

from app.core.analyzer import analyze_network, load_city_dataset
from app.core.optimizer import optimize_interventions
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    CityDataset,
    OptimizeRequest,
    OptimizeResponse,
)

router = APIRouter(prefix="/api", tags=["PollenGrid Analytics"])


@router.get("/dataset", response_model=CityDataset)
def get_dataset() -> CityDataset:
    """Возвращает все зелёные зоны Алматы, кандидатов и справочник опылителей."""
    return load_city_dataset()


@router.post("/analyze", response_model=AnalyzeResponse)
def post_analyze(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Пересчитывает граф коридоров, соты HSI, узкие места и смету."""
    dataset = load_city_dataset()
    try:
        return analyze_network(
            dataset=dataset,
            pollinator_id=payload.pollinator_id,
            active_candidate_ids=payload.active_candidate_ids,
            custom_zones=payload.custom_zones,
            stress_scenario=payload.stress_scenario,
            source_park_id=payload.source_park_id,
            target_park_id=payload.target_park_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/optimize", response_model=OptimizeResponse)
def post_optimize(payload: OptimizeRequest) -> OptimizeResponse:
    """AI-подбор оптимальных зон озеленения с учётом пользовательских точек и стресс-теста."""
    dataset = load_city_dataset()
    try:
        return optimize_interventions(
            dataset=dataset,
            pollinator_id=payload.pollinator_id,
            max_budget_mln_kzt=payload.max_budget_mln_kzt,
            custom_zones=payload.custom_zones,
            stress_scenario=payload.stress_scenario,
            source_park_id=payload.source_park_id,
            target_park_id=payload.target_park_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc