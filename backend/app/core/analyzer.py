import json
from functools import lru_cache
from pathlib import Path

import networkx as nx
import numpy as np

from app.core.hexgrid import generate_hex_grid
from app.models import (
    ActionPlanSummary,
    AnalyzeResponse,
    CityDataset,
    CorridorEdge,
    CustomZoneInput,
    NectarProfile,
    PollinatorGroup,
    StressScenario,
    Zone,
)

EARTH_RADIUS_M = 6_371_000.0
MIN_EDGE_PROBABILITY = 0.35
STRONG_EDGE_PROBABILITY = 0.55
NECTAR_DEFICIT_THRESHOLD = 60
CANDIDATE_SYNERGY_FACTOR = 0.055

MONTH_LABELS = {
    "apr": "Апрель",
    "may": "Май",
    "jun": "Июнь",
    "jul": "Июль",
    "aug": "Август",
    "sep": "Сентябрь",
}

CUSTOM_TEMPLATES: dict[str, dict] = {
    "pocket_park": {
        "cost_per_ha": 1.15,
        "resistance": 1.22,
        "plants": ["Шалфей дубравный", "Котовник Фассена", "Эхинацея", "Клевер белый", "Астра осенняя"],
        "recommendation": "Пользовательский карманный био-хаб: замена стриженого газона на многолетний медоносный миксбордер и установка 2 отелей для осмий.",
        "nectar": NectarProfile(apr=68, may=74, jun=82, jul=90, aug=88, sep=84),
    },
    "green_roof": {
        "cost_per_ha": 3.40,
        "resistance": 1.34,
        "plants": ["Очиток видный", "Очиток едкий", "Чабрец ползучий", "Душица", "Лаванда"],
        "recommendation": "Пользовательская экстенсивная зелёная крыша: снижает нагрев кровли на 4–6 °C и создаёт безопасный высотный трамплин над трафиком.",
        "nectar": NectarProfile(apr=45, may=62, jun=78, jul=94, aug=92, sep=82),
    },
    "roadside_meadow": {
        "cost_per_ha": 0.95,
        "resistance": 1.30,
        "plants": ["Донник жёлтый", "Цикорий", "Синяк обыкновенный", "Тысячелистник", "Клевер луговой"],
        "recommendation": "Пользовательский придорожный луг: посев засухоустойчивых степных медоносов с переходом на мозаичный покос 1 раз в конце сезона.",
        "nectar": NectarProfile(apr=52, may=68, jun=84, jul=91, aug=86, sep=76),
    },
}


@lru_cache(maxsize=1)
def load_city_dataset() -> CityDataset:
    """Загружает и валидирует JSON-датасет города один раз при старте."""
    data_path = Path(__file__).resolve().parent.parent / "data" / "city_zones.json"
    raw = json.loads(data_path.read_text(encoding="utf-8"))
    return CityDataset.model_validate(raw)


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Точное геодезическое расстояние между двумя точками на сфере (в метрах)."""
    phi1, phi2 = np.radians(lat1), np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlambda = np.radians(lng2 - lng1)

    a = np.sin(dphi / 2.0) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(dlambda / 2.0) ** 2
    return float(2.0 * EARTH_RADIUS_M * np.arctan2(np.sqrt(a), np.sqrt(1.0 - a)))


def get_pollinator(dataset: CityDataset, pollinator_id: str) -> PollinatorGroup:
    for group in dataset.pollinators:
        if group.id == pollinator_id:
            return group
    raise ValueError(f"Неизвестная группа опылителей: {pollinator_id}")


def materialize_custom_zones(custom_inputs: list[CustomZoneInput]) -> list[Zone]:
    """Превращает клики пользователя на карте в полноценные расчётные зоны со сметой и флорой."""
    resolved: list[Zone] = []
    for item in custom_inputs:
        tpl = CUSTOM_TEMPLATES.get(item.zone_type, CUSTOM_TEMPLATES["pocket_park"])
        cost = round(max(0.4, item.area_ha * tpl["cost_per_ha"]), 2)
        resolved.append(
            Zone(
                id=item.id,
                name=item.name,
                district="Пользовательский участок",
                category="custom",
                zone_type=item.zone_type,
                lat=item.lat,
                lng=item.lng,
                area_ha=round(item.area_ha, 2),
                resistance=tpl["resistance"],
                cost_mln_kzt=cost,
                plants=tpl["plants"],
                recommendation=tpl["recommendation"],
                nectar=tpl["nectar"],
            )
        )
    return resolved


def compute_monthly_nectar(
    existing_zones: list[Zone],
    new_interventions: list[Zone],
    stress_scenario: StressScenario = "normal",
) -> tuple[NectarProfile, list[str]]:
    """
    Считает городской индекс доступности нектара по месяцам с учётом стресс-сценариев.
    """
    profile_dict: dict[str, int] = {}
    deficit_months: list[str] = []

    for key, label in MONTH_LABELS.items():
        base_avg = float(np.mean([getattr(z.nectar, key) for z in existing_zones]))

        # Моделирование климатического и антропогенного стресса на стандартных парках
        if stress_scenario == "heatwave" and key in ("jun", "jul", "aug"):
            base_avg *= 0.68 if key in ("jul", "aug") else 0.82
        elif stress_scenario == "mowing" and key in ("may", "jun", "jul", "aug", "sep"):
            base_avg *= 0.62

        # Засухоустойчивые био-хабы с регламентом без покоса сохраняют устойчивость
        resilience = 0.88 if (stress_scenario == "heatwave" and key in ("jul", "aug")) else 1.0
        candidate_boost = sum(
            getattr(c.nectar, key) * CANDIDATE_SYNERGY_FACTOR * resilience
            for c in new_interventions
        )

        score = int(np.clip(round(base_avg + candidate_boost), 0, 100))
        profile_dict[key] = score
        if score < NECTAR_DEFICIT_THRESHOLD:
            deficit_months.append(label)

    return NectarProfile(**profile_dict), deficit_months


def build_action_plan(new_interventions: list[Zone]) -> ActionPlanSummary:
    """Формирует инженерную ведомость посадочного материала и экономии на покосе."""
    total_area_ha = round(sum(z.area_ha for z in new_interventions), 2)
    # Норма высева лугового разнотравья ~25 кг/га
    seed_mix_kg = round(total_area_ha * 25.0, 1)
    shrub_saplings = int(round(total_area_ha * 42))
    bee_hotels = len(new_interventions) * 2
    # Отказ от 12-кратного летнего покоса в пользу 1 осеннего экономит ~0.42 млн ₸/га в сезон
    mowing_savings = round(total_area_ha * 0.42, 2)
    cooling_c = round(min(4.2, 0.35 * len(new_interventions) + 0.18 * total_area_ha), 1)

    return ActionPlanSummary(
        new_area_ha=total_area_ha,
        seed_mix_kg=seed_mix_kg,
        shrub_saplings_count=shrub_saplings,
        bee_hotels_count=bee_hotels,
        annual_mowing_savings_mln_kzt=mowing_savings,
        avg_cooling_effect_c=cooling_c,
    )


def analyze_network(
    dataset: CityDataset,
    pollinator_id: str,
    active_candidate_ids: list[str],
    custom_zones: list[CustomZoneInput] | None = None,
    stress_scenario: StressScenario = "normal",
    source_park_id: str = "botanical_garden",
    target_park_id: str = "central_park",
    include_hex_grid: bool = True,
) -> AnalyzeResponse:
    """Строит граф перелётов опылителей, вычисляет узкие места, соты HSI и смету."""
    pollinator = get_pollinator(dataset, pollinator_id)
    active_set = set(active_candidate_ids)

    existing_zones = [z for z in dataset.zones if z.category == "existing"]
    active_candidates = [
        z for z in dataset.zones if z.category == "candidate" and z.id in active_set
    ]
    resolved_custom = materialize_custom_zones(custom_zones or [])

    new_interventions = active_candidates + resolved_custom
    active_zones = existing_zones + new_interventions

    # При аномальной жаре или сплошном покосе сопротивление городской матрицы возрастает
    stress_resistance_mult = 1.0
    if stress_scenario == "heatwave":
        stress_resistance_mult = 1.18
    elif stress_scenario == "mowing":
        stress_resistance_mult = 1.14

    graph = nx.Graph()
    for zone in active_zones:
        graph.add_node(zone.id)

    edges: list[CorridorEdge] = []
    for i in range(len(active_zones)):
        for j in range(i + 1, len(active_zones)):
            z1, z2 = active_zones[i], active_zones[j]
            dist_m = haversine_m(z1.lat, z1.lng, z2.lat, z2.lng)
            mean_resistance = ((z1.resistance + z2.resistance) / 2.0) * stress_resistance_mult
            prob = float(np.exp(-pollinator.alpha * dist_m * mean_resistance))

            if prob >= MIN_EDGE_PROBABILITY:
                status = "strong" if prob >= STRONG_EDGE_PROBABILITY else "weak"
                edges.append(
                    CorridorEdge(
                        source_id=z1.id,
                        target_id=z2.id,
                        distance_m=round(dist_m, 1),
                        probability=round(prob, 3),
                        status=status,
                    )
                )
                neg_log_prob = float(-np.log(max(prob, 1e-6)))
                graph.add_edge(z1.id, z2.id, weight=neg_log_prob, probability=prob)

    corridor_connected = False
    backbone_path: list[str] = []
    if source_park_id in graph and target_park_id in graph:
        if nx.has_path(graph, source_park_id, target_park_id):
            corridor_connected = True
            backbone_path = list(
                nx.shortest_path(graph, source_park_id, target_park_id, weight="weight")
            )

    # Поиск критических узлов (bottlenecks), потеря которых разрушает транзит
    bottleneck_zone_ids: list[str] = []
    if graph.number_of_edges() >= 2:
        centrality = nx.betweenness_centrality(graph, weight="weight", normalized=True)
        ranked = sorted(
            ((node_id, val) for node_id, val in centrality.items() if val > 0.08),
            key=lambda item: item[1],
            reverse=True,
        )
        bottleneck_zone_ids = [node_id for node_id, _ in ranked[:3]]

    isolated_count = sum(1 for node_id in graph.nodes if graph.degree(node_id) == 0)

    if len(active_zones) > 1:
        largest_cc_size = max(len(c) for c in nx.connected_components(graph))
        connectivity_score = round(
            ((largest_cc_size - 1) / (len(active_zones) - 1)) * 100.0, 1
        )
    else:
        connectivity_score = 100.0

    total_cost = round(sum(z.cost_mln_kzt for z in new_interventions), 2)
    monthly_nectar, deficit_months = compute_monthly_nectar(
        existing_zones, new_interventions, stress_scenario=stress_scenario
    )
    hex_grid = (
        generate_hex_grid(active_zones, stress_scenario=stress_scenario)
        if include_hex_grid
        else []
    )
    action_plan = build_action_plan(new_interventions)

    return AnalyzeResponse(
        corridor_connected=corridor_connected,
        backbone_path=backbone_path,
        bottleneck_zone_ids=bottleneck_zone_ids,
        connectivity_score=connectivity_score,
        isolated_zones_count=isolated_count,
        total_cost_mln_kzt=total_cost,
        edges=edges,
        monthly_nectar=monthly_nectar,
        deficit_months=deficit_months,
        hex_grid=hex_grid,
        custom_zones_resolved=resolved_custom,
        action_plan=action_plan,
    )