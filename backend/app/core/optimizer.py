from itertools import combinations

from app.core.analyzer import analyze_network
from app.models import (
    AnalyzeResponse,
    CityDataset,
    CustomZoneInput,
    OptimizeResponse,
    StressScenario,
)


def _score_plan(result: AnalyzeResponse, max_budget: float) -> float:
    """Целевая функция полезности плана озеленения при заданном бюджете."""
    corridor_bonus = 1000.0 if result.corridor_connected else 0.0
    connectivity_part = result.connectivity_score * 3.0
    deficit_penalty = len(result.deficit_months) * 45.0
    isolation_penalty = result.isolated_zones_count * 25.0

    budget_ratio = (result.total_cost_mln_kzt / max_budget) if max_budget > 0 else 0.0
    cost_tiebreaker = budget_ratio * 8.0

    return (
        corridor_bonus
        + connectivity_part
        - deficit_penalty
        - isolation_penalty
        - cost_tiebreaker
    )


def optimize_interventions(
    dataset: CityDataset,
    pollinator_id: str,
    max_budget_mln_kzt: float,
    custom_zones: list[CustomZoneInput] | None = None,
    stress_scenario: StressScenario = "normal",
    source_park_id: str = "botanical_garden",
    target_park_id: str = "central_park",
) -> OptimizeResponse:
    """Подбирает оптимальный набор муниципальных точек с учётом кастомных хабов и стресса."""
    candidates = [z for z in dataset.zones if z.category == "candidate"]
    custom_list = custom_zones or []

    best_ids: list[str] = []
    baseline = analyze_network(
        dataset=dataset,
        pollinator_id=pollinator_id,
        active_candidate_ids=[],
        custom_zones=custom_list,
        stress_scenario=stress_scenario,
        source_park_id=source_park_id,
        target_park_id=target_park_id,
        include_hex_grid=False,
    )
    custom_fixed_cost = baseline.total_cost_mln_kzt
    best_score = _score_plan(baseline, max_budget_mln_kzt)

    for r in range(1, len(candidates) + 1):
        for combo in combinations(candidates, r):
            combo_cost = custom_fixed_cost + sum(c.cost_mln_kzt for c in combo)
            if combo_cost > max_budget_mln_kzt + 1e-6:
                continue

            combo_ids = [c.id for c in combo]
            analysis = analyze_network(
                dataset=dataset,
                pollinator_id=pollinator_id,
                active_candidate_ids=combo_ids,
                custom_zones=custom_list,
                stress_scenario=stress_scenario,
                source_park_id=source_park_id,
                target_park_id=target_park_id,
                include_hex_grid=False,
            )
            score = _score_plan(analysis, max_budget_mln_kzt)

            if score > best_score:
                best_score = score
                best_ids = combo_ids

    # Финальный расчёт победившего плана вместе с гексагональной сеткой HSI
    final_analysis = analyze_network(
        dataset=dataset,
        pollinator_id=pollinator_id,
        active_candidate_ids=best_ids,
        custom_zones=custom_list,
        stress_scenario=stress_scenario,
        source_park_id=source_park_id,
        target_park_id=target_park_id,
        include_hex_grid=True,
    )

    total_new = len(best_ids) + len(custom_list)
    if total_new == 0:
        summary = (
            f"Бюджета {max_budget_mln_kzt:.1f} млн ₸ недостаточно для запуска новых участков. "
            "Увеличьте лимит минимум до 1.1 млн ₸."
        )
    elif final_analysis.corridor_connected:
        deficit_note = (
            "Сезонный дефицит нектара полностью закрыт."
            if not final_analysis.deficit_months
            else f"Дефицитные месяцы: {', '.join(final_analysis.deficit_months)}."
        )
        summary = (
            f"Эко-коридор замкнут! Активно био-хабов: {total_new} "
            f"(бюджет {final_analysis.total_cost_mln_kzt:.1f} млн ₸, "
            f"экономия на покосе {final_analysis.action_plan.annual_mowing_savings_mln_kzt:.2f} млн ₸/год). "
            f"{deficit_note}"
        )
    else:
        summary = (
            f"Активно био-хабов: {total_new} ({final_analysis.total_cost_mln_kzt:.1f} млн ₸), "
            f"связность {final_analysis.connectivity_score:.0f}%. Для замыкания маршрута при текущем "
            "сценарии увеличьте бюджет или добавьте промежуточный хаб на карте."
        )

    return OptimizeResponse(
        selected_candidate_ids=best_ids,
        analysis=final_analysis,
        summary=summary,
    )