from typing import Literal
from pydantic import BaseModel, Field


ZoneCategory = Literal["existing", "candidate"]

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


class NectarProfile(BaseModel):
    """Оценка нектароносной базы по месяцам активного сезона (0–100 баллов)."""
    apr: int = Field(..., ge=0, le=100)
    may: int = Field(..., ge=0, le=100)
    jun: int = Field(..., ge=0, le=100)
    jul: int = Field(..., ge=0, le=100)
    aug: int = Field(..., ge=0, le=100)
    sep: int = Field(..., ge=0, le=100)


class Zone(BaseModel):
    """Существующая зелёная зона или точка-кандидат для озеленения в Алматы."""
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


class AnalyzeRequest(BaseModel):
    pollinator_id: str
    active_candidate_ids: list[str] = Field(default_factory=list)
    source_park_id: str = "botanical_garden"
    target_park_id: str = "central_park"


class AnalyzeResponse(BaseModel):
    corridor_connected: bool
    backbone_path: list[str] = Field(
        default_factory=list,
        description="Список ID узлов оптимального сквозного маршрута Юг -> Север",
    )
    connectivity_score: float = Field(..., ge=0.0, le=100.0)
    isolated_zones_count: int
    total_cost_mln_kzt: float
    edges: list[CorridorEdge]
    monthly_nectar: NectarProfile
    deficit_months: list[str]


class OptimizeRequest(BaseModel):
    pollinator_id: str
    max_budget_mln_kzt: float = Field(..., ge=0.0)
    source_park_id: str = "botanical_garden"
    target_park_id: str = "central_park"


class OptimizeResponse(BaseModel):
    selected_candidate_ids: list[str]
    analysis: AnalyzeResponse
    summary: str