from typing import Literal
from pydantic import BaseModel, Field


ZoneCategory = Literal["existing", "candidate", "custom"]

ZoneType = Literal[
    "botanical_garden",
    "park",
    "boulevard",
    "river_corridor",
    "green_roof",
    "roadside_meadow",
    "campus_garden",
    "pocket_park",
]

StressScenario = Literal["normal", "heatwave", "mowing"]


class NectarProfile(BaseModel):
    """Оценка нектароносной базы по месяцам активного сезона (0–100 баллов)."""
    apr: int = Field(..., ge=0, le=100)
    may: int = Field(..., ge=0, le=100)
    jun: int = Field(..., ge=0, le=100)
    jul: int = Field(..., ge=0, le=100)
    aug: int = Field(..., ge=0, le=100)
    sep: int = Field(..., ge=0, le=100)


class Zone(BaseModel):
    """Существующая зелёная зона, кандидат или пользовательский био-хаб в Алматы."""
    id: str
    name: str
    district: str
    category: ZoneCategory
    zone_type: ZoneType
    lat: float
    lng: float
    area_ha: float
    resistance: float = Field(
        ...,
        ge=1.0,
        le=4.0,
        description="Коэффициент сопротивления городской среды вокруг участка (R_i)",
    )
    cost_mln_kzt: float = Field(
        default=0.0,
        ge=0.0,
        description="Стоимость внедрения в млн тенге (0 для существующих парков)",
    )
    plants: list[str]
    recommendation: str
    nectar: NectarProfile


class CustomZoneInput(BaseModel):
    """Точка озеленения, добавленная пользователем кликом на карте."""
    id: str
    name: str
    lat: float
    lng: float
    zone_type: Literal["pocket_park", "green_roof", "roadside_meadow"] = "pocket_park"
    area_ha: float = Field(default=0.8, ge=0.1, le=10.0)


class PollinatorGroup(BaseModel):
    """Целевая группа опылителей с параметрами дальности полёта."""
    id: str
    name: str
    latin_name: str
    max_range_m: int = Field(..., description="Рабочий радиус фуражировки в метрах")
    alpha: float = Field(..., description="Коэффициент затухания вероятности перелёта")
    description: str


class CityDataset(BaseModel):
    """Полный датасет города, отдаваемый на фронтенд при старте."""
    city: str
    center_lat: float
    center_lng: float
    default_source_id: str
    default_target_id: str
    pollinators: list[PollinatorGroup]
    zones: list[Zone]


class CorridorEdge(BaseModel):
    """Связь (возможный перелёт) между двумя активными зелёными зонами."""
    source_id: str
    target_id: str
    distance_m: float
    probability: float = Field(..., ge=0.0, le=1.0)
    status: Literal["strong", "weak"]


class HexCell(BaseModel):
    """Ячейка гексагональной сетки пригодности среды (HSI) и теплового стресса."""
    id: str
    center_lat: float
    center_lng: float
    vertices: list[tuple[float, float]]
    hsi_score: float = Field(..., ge=0.0, le=100.0, description="Индекс пригодности среды 0–100")
    surface_temp_c: float = Field(..., description="Расчётная летняя температура поверхности, °C")
    status: Literal["critical", "moderate", "optimal"]


class ActionPlanSummary(BaseModel):
    """Расчётные показатели муниципального паспорта озеленения для экспорта."""
    new_area_ha: float
    seed_mix_kg: float
    shrub_saplings_count: int
    bee_hotels_count: int
    annual_mowing_savings_mln_kzt: float
    avg_cooling_effect_c: float


class AnalyzeRequest(BaseModel):
    pollinator_id: str
    active_candidate_ids: list[str] = Field(default_factory=list)
    custom_zones: list[CustomZoneInput] = Field(default_factory=list)
    stress_scenario: StressScenario = "normal"
    source_park_id: str = "botanical_garden"
    target_park_id: str = "central_park"


class AnalyzeResponse(BaseModel):
    corridor_connected: bool
    backbone_path: list[str] = Field(default_factory=list)
    bottleneck_zone_ids: list[str] = Field(
        default_factory=list,
        description="Критические транзитные узлы (высокая центральность по посредничеству)",
    )
    connectivity_score: float = Field(..., ge=0.0, le=100.0)
    isolated_zones_count: int
    total_cost_mln_kzt: float
    edges: list[CorridorEdge]
    monthly_nectar: NectarProfile
    deficit_months: list[str]
    hex_grid: list[HexCell] = Field(default_factory=list)
    custom_zones_resolved: list[Zone] = Field(default_factory=list)
    action_plan: ActionPlanSummary


class OptimizeRequest(BaseModel):
    pollinator_id: str
    max_budget_mln_kzt: float = Field(..., ge=0.0)
    custom_zones: list[CustomZoneInput] = Field(default_factory=list)
    stress_scenario: StressScenario = "normal"
    source_park_id: str = "botanical_garden"
    target_park_id: str = "central_park"


class OptimizeResponse(BaseModel):
    selected_candidate_ids: list[str]
    analysis: AnalyzeResponse
    summary: str