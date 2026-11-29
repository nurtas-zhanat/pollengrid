from itertools import combinations

from app.core.analyzer import analyze_network
from app.models import AnalyzeResponse, CityDataset, OptimizeResponse


def _score_plan(result: AnalyzeResponse, max_budget: float) -> float:
    """Целевая функция полезности плана озеленения при заданном бюджете."""
    corridor_bonus = 1000.0 if result.corridor_connected else 0.0
    connectivity_Part = result.connectivity_score * 3.0
    deficit_penalty = len(result.deficit_months) * 45.0
    isolation_penalty = result.isolated_zones_count * 25.0

    # Лёгкая экономия при прочих равных
    budget_ratio = (result.total_cost_mln_kzt / max_budget) if max_budget > 0 else 0.0
    cost_tiebreaker = budget_ratio * 8.0

    return (
        corridor_bonus
        + connectivity_Part
        - deficit_penalty
        - isolation_penalty
        - cost_tiebreaker
    )


def optimize_interventions(
    dataset: CityDataset,
    pollinator_id: str,
    max_budget_mln_kzt: float,
    source_park_id: str = "botanical_garden",
    target_park_id: str = "central_park",
) -> OptimizeResponse:
    """Подбирает оптимальный набор точек озеленения в рамках лимита бюджета."""
    candidates = [z for z in dataset.zones if z.category == "candidate"]

    best_ids: list[str] = []
    best_analysis = analyze_network(
        dataset=dataset,
        pollinator_id=pollinator_id,
        active_candidate_ids=[],
        source_park_id=source_park_id,
        target_park_id=target_park_id,
    )
    best_score = _score_plan(best_analysis, max_budget_mln_kzt)

    for r in range(1, len(candidates) + 1):
        for combo in combinations(candidates, r):
            combo_cost = sum(c.cost_mln_kzt for c in combo)
            if combo_cost > max_budget_mln_kzt + 1e-6:
                continue

            combo_ids = [c.id for c in combo]
            analysis = analyze_network(
                dataset=dataset,
                pollinator_id=pollinator_id,
                active_candidate_ids=combo_ids,
                source_park_id=source_park_id,
                target_park_id=target_park_id,
            )
            score = _score_plan(analysis, max_budget_mln_kzt)

            if score > best_score:
                best_score = score
                best_ids = combo_ids
                best_analysis = analysis

    if not best_ids:
        summary = (
            f"Бюджета {max_budget_mln_kzt:.1f} млн ₸ недостаточно для запуска новых участков. "
            "Увеличьте лимит минимум до 1.1 млн ₸."
        )
    elif best_analysis.corridor_connected:
        deficit_note = (
            "Летний дефицит нектара полностью устранён."
            if not best_analysis.deficit_months
            else f"Сохраняется умеренный дефицит в месяцах: {', '.join(best_analysis.deficit_months)}."
        )
        summary = (
            f"Сквозной эко-коридор замкнут! Выбрано участков: {len(best_ids)} "
            f"на сумму {best_analysis.total_cost_mln_kzt:.1f} млн ₸. {deficit_note}"
        )
    else:
        summary = (
            f"Выбрано участков: {len(best_ids)} ({best_analysis.total_cost_mln_kzt:.1f} млн ₸), "
            f"связность выросла до {best_analysis.connectivity_score:.0f}%, но для полного замыкания "
            "маршрута через центр Алматы этому виду опылителей нужен больший бюджет."
        )

    return OptimizeResponse(
        selected_candidate_ids=best_ids,
        analysis=best_analysis,
        summary=summary,
    )