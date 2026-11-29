import json
from functools import lru_cache
from pathlib import Path

import networkx as nx
import numpy as np

from app.models import (
    AnalyzeResponse,
    CityDataset,
    CorridorEdge,
    NectarProfile,
    PollinatorGroup,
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


def compute_monthly_nectar(
    existing_zones: list[Zone],
    active_candidates: list[Zone],
) -> tuple[NectarProfile, list[str]]:
    """
    Считает городской индекс доступности нектара по месяцам.
    База — средний уровень существующих парков плюс кумулятивный вклад новых микро-зон.
    """
    profile_dict: dict[str, int] = {}
    deficit_months: list[str] = []

    for key, label in MONTH_LABELS.items():
        base_avg = float(np.mean([getattr(z.nectar, key) for z in existing_zones]))
        candidate_boost = sum(
            getattr(c.nectar, key) * CANDIDATE_SYNERGY_FACTOR for c in active_candidates
        )
        score = int(np.clip(round(base_avg + candidate_boost), 0, 100))
        profile_dict[key] = score
        if score < NECTAR_DEFICIT_THRESHOLD:
            deficit_months.append(label)

    return NectarProfile(**profile_dict), deficit_months


def analyze_network(
    dataset: CityDataset,
    pollinator_id: str,
    active_candidate_ids: list[str],
    source_park_id: str = "botanical_garden",
    target_park_id: str = "central_park",
) -> AnalyzeResponse:
    """Строит граф перелётов опылителей и вычисляет метрики связности городской сети."""
    pollinator = get_pollinator(dataset, pollinator_id)
    active_set = set(active_candidate_ids)

    existing_zones = [z for z in dataset.zones if z.category == "existing"]
    active_candidates = [
        z for z in dataset.zones if z.category == "candidate" and z.id in active_set
    ]
    active_zones = existing_zones + active_candidates

    graph = nx.Graph()
    for zone in active_zones:
        graph.add_node(zone.id)

    edges: list[CorridorEdge] = []
    for i in range(len(active_zones)):
        for j in range(i + 1, len(active_zones)):
            z1, z2 = active_zones[i], active_zones[j]
            dist_m = haversine_m(z1.lat, z1.lng, z2.lat, z2.lng)
            mean_resistance = (z1.resistance + z2.resistance) / 2.0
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
                # Минимизация суммы -ln(P) эквивалентна максимизации произведения вероятностей вдоль пути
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

    isolated_count = sum(1 for node_id in graph.nodes if graph.degree(node_id) == 0)

    if len(active_zones) > 1:
        largest_cc_size = max(len(c) for c in nx.connected_components(graph))
        connectivity_score = round(
            ((largest_cc_size - 1) / (len(active_zones) - 1)) * 100.0, 1
        )
    else:
        connectivity_score = 100.0

    total_cost = round(sum(c.cost_mln_kzt for c in active_candidates), 2)
    monthly_nectar, deficit_months = compute_monthly_nectar(
        existing_zones, active_candidates
    )

    return AnalyzeResponse(
        corridor_connected=corridor_connected,
        backbone_path=backbone_path,
        connectivity_score=connectivity_score,
        isolated_zones_count=isolated_count,
        total_cost_mln_kzt=total_cost,
        edges=edges,
        monthly_nectar=monthly_nectar,
        deficit_months=deficit_months,
    )