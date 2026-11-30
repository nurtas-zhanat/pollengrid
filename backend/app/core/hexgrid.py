import math
import numpy as np

from app.models import HexCell, StressScenario, Zone

EARTH_RADIUS_M = 6_371_000.0

# Границы пилотного сектора Алматы (от Ботсада и аль-Фараби до Центрального парка)
GRID_LAT_MIN = 43.2180
GRID_LAT_MAX = 43.2670
GRID_LNG_MIN = 76.9080
GRID_LNG_MAX = 76.9760
HEX_RADIUS_M = 360.0

# Координаты выраженных тепловых островов (плотные развязки и коммерческие ядра)
HEAT_HOTSPOTS: list[tuple[float, float, float]] = [
    (43.2415, 76.9340, 4.2),  # перекрёсток пр. Абая — Сейфуллина
    (43.2265, 76.9310, 3.6),  # транспортный коридор аль-Фараби / Западный Желтоксан
    (43.2530, 76.9390, 3.4),  # плотная застройка Толе би — Наурызбай батыра
    (43.2355, 76.9525, 3.1),  # развязка пр. Достык — Сатпаева
]


def _meters_to_lat(dy_m: float) -> float:
    return (dy_m / EARTH_RADIUS_M) * (180.0 / math.pi)


def _meters_to_lng(dx_m: float, ref_lat: float) -> float:
    cos_lat = math.cos(math.radians(ref_lat))
    return (dx_m / (EARTH_RADIUS_M * cos_lat)) * (180.0 / math.pi)


def _approx_dist_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Быстрое локальное расстояние на плоскости проекции для расчёта сетки."""
    mean_lat = math.radians((lat1 + lat2) * 0.5)
    dy = (lat2 - lat1) * 111_320.0
    dx = (lng2 - lng1) * 111_320.0 * math.cos(mean_lat)
    return math.hypot(dx, dy)


def _hex_vertices(center_lat: float, center_lng: float, radius_m: float) -> list[tuple[float, float]]:
    vertices: list[tuple[float, float]] = []
    for k in range(6):
        angle = math.radians(60.0 * k)
        dx = radius_m * math.cos(angle)
        dy = radius_m * math.sin(angle)
        v_lat = round(center_lat + _meters_to_lat(dy), 6)
        v_lng = round(center_lng + _meters_to_lng(dx, center_lat), 6)
        vertices.append((v_lat, v_lng))
    return vertices


def generate_hex_grid(
    active_zones: list[Zone],
    stress_scenario: StressScenario = "normal",
) -> list[HexCell]:
    """
    Строит гексагональную карту пригодности среды (HSI) для опылителей.
    Учитывает охлаждающий и кормовой вклад активных зон, а также сценарий стресса.
    """
    ref_lat = (GRID_LAT_MIN + GRID_LAT_MAX) * 0.5
    col_step_m = 1.5 * HEX_RADIUS_M
    row_step_m = math.sqrt(3.0) * HEX_RADIUS_M

    d_lng = _meters_to_lng(col_step_m, ref_lat)
    d_lat = _meters_to_lat(row_step_m)

    cells: list[HexCell] = []
    col_idx = 0
    lng = GRID_LNG_MIN

    while lng <= GRID_LNG_MAX:
        lat_offset = (d_lat * 0.5) if (col_idx % 2 == 1) else 0.0
        lat = GRID_LAT_MIN + lat_offset
        row_idx = 0

        while lat <= GRID_LAT_MAX:
            # Базовый городской фон в плотной застройке
            base_hsi = 22.0
            base_temp = 36.5

            if stress_scenario == "heatwave":
                base_hsi -= 8.0
                base_temp += 4.8
            elif stress_scenario == "mowing":
                base_hsi -= 6.0
                base_temp += 1.4

            # Штраф от магистральных тепловых островов
            heat_penalty = 0.0
            temp_spike = 0.0
            for h_lat, h_lng, intensity in HEAT_HOTSPOTS:
                d_hot = _approx_dist_m(lat, lng, h_lat, h_lng)
                influence = math.exp(-d_hot / 650.0)
                heat_penalty += intensity * 4.2 * influence
                temp_spike += intensity * influence

            # Положительный вклад всех активных зелёных зон и новых био-хабов
            green_boost = 0.0
            cooling_effect = 0.0
            for z in active_zones:
                dist = _approx_dist_m(lat, lng, z.lat, z.lng)
                if dist > 1800.0:
                    continue

                # Крупные парки влияют дальше, микро-хабы дают яркий локальный оазис
                spread_m = 360.0 + min(z.area_ha, 45.0) * 10.5
                summer_nectar = (z.nectar.jun + z.nectar.jul + z.nectar.aug) / 3.0

                if stress_scenario == "mowing" and z.category == "existing" and z.zone_type in ("park", "boulevard"):
                    summer_nectar *= 0.55
                elif stress_scenario == "heatwave" and z.category == "existing":
                    summer_nectar *= 0.72

                influence = math.exp(-dist / spread_m)
                green_boost += (summer_nectar * 0.68) * influence
                cooling_effect += (2.2 + min(z.area_ha, 30.0) * 0.09) * influence

            hsi = float(np.clip(base_hsi - heat_penalty + green_boost, 5.0, 98.0))
            surface_temp = float(
                np.clip(base_temp + temp_spike - cooling_effect, 24.5, 45.5)
            )

            if hsi < 40.0:
                status = "critical"
            elif hsi < 65.0:
                status = "moderate"
            else:
                status = "optimal"

            cells.append(
                HexCell(
                    id=f"hex_{col_idx}_{row_idx}",
                    center_lat=round(lat, 6),
                    center_lng=round(lng, 6),
                    vertices=_hex_vertices(lat, lng, HEX_RADIUS_M * 0.96),
                    hsi_score=round(hsi, 1),
                    surface_temp_c=round(surface_temp, 1),
                    status=status,
                )
            )
            lat += d_lat
            row_idx += 1

        lng += d_lng
        col_idx += 1

    return cells