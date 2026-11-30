import { useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMapEvents,
} from "react-leaflet";
import { Eye, EyeOff, Hexagon, MapPinPlus, X } from "lucide-react";
import type {
  CorridorEdge,
  CustomZoneType,
  HexCell,
  PollinatorGroup,
  Zone,
} from "../types/pollen";

interface MapViewProps {
  centerLat: number;
  centerLng: number;
  zones: Zone[];
  customZones: Zone[];
  activeCandidateIds: string[];
  edges: CorridorEdge[];
  backbonePath: string[];
  bottleneckZoneIds: string[];
  hexGrid: HexCell[];
  selectedPollinator: PollinatorGroup;
  selectedZoneId: string | null;
  onSelectZone: (zone: Zone) => void;
  onToggleCandidate: (candidateId: string) => void;
  onAddCustomZone: (lat: number, lng: number, zoneType: CustomZoneType) => void;
}

function MapClickCatcher({
  enabled,
  onMapClick,
}: {
  enabled: boolean;
  onMapClick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (enabled) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

function getHexColor(cell: HexCell): string {
  if (cell.status === "optimal") return "#10b981";
  if (cell.status === "moderate") return "#f59e0b";
  return "#ef4444";
}

export function MapView({
  centerLat,
  centerLng,
  zones,
  customZones,
  activeCandidateIds,
  edges,
  backbonePath,
  bottleneckZoneIds,
  hexGrid,
  selectedPollinator,
  selectedZoneId,
  onSelectZone,
  onToggleCandidate,
  onAddCustomZone,
}: MapViewProps) {
  const [showFlightRadius, setShowFlightRadius] = useState<boolean>(false);
  const [showHexGrid, setShowHexGrid] = useState<boolean>(true);
  const [isPlantingMode, setIsPlantingMode] = useState<boolean>(false);
  const [newZoneType, setNewZoneType] = useState<CustomZoneType>("pocket_park");

  const allZones = [...zones, ...customZones];
  const zoneMap = new Map<string, Zone>(allZones.map((z) => [z.id, z]));
  const activeSet = new Set<string>(activeCandidateIds);
  const bottleneckSet = new Set<string>(bottleneckZoneIds);

  const backboneEdgeKeys = new Set<string>();
  for (let i = 0; i < backbonePath.length - 1; i++) {
    const a = backbonePath[i];
    const b = backbonePath[i + 1];
    backboneEdgeKeys.add(`${a}__${b}`);
    backboneEdgeKeys.add(`${b}__${a}`);
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-2xl border shadow-2xl transition ${
        isPlantingMode
          ? "border-fuchsia-500 ring-2 ring-fuchsia-500/30 cursor-crosshair"
          : "border-slate-800"
      }`}
    >
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        scrollWheelZoom={true}
        className="h-full w-full z-0 bg-slate-950"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickCatcher
          enabled={isPlantingMode}
          onMapClick={(lat, lng) => {
            onAddCustomZone(lat, lng, newZoneType);
            setIsPlantingMode(false);
          }}
        />

        {/* Слой 0: Гексагональная сетка пригодности среды (HSI) и тепловых островов */}
        {showHexGrid &&
          hexGrid.map((cell) => {
            const hexColor = getHexColor(cell);
            return (
              <Polygon
                key={cell.id}
                positions={cell.vertices}
                pathOptions={{
                  color: hexColor,
                  weight: 0.8,
                  opacity: 0.4,
                  fillColor: hexColor,
                  fillOpacity: cell.status === "critical" ? 0.22 : 0.18,
                }}
              >
                <Tooltip sticky className="pollen-tooltip">
                  <div className="font-semibold text-white">
                    Индекс среды HSI: {cell.hsi_score}/100
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Температура поверхности:{" "}
                    <span
                      className={
                        cell.surface_temp_c >= 37
                          ? "font-bold text-rose-400"
                          : "font-bold text-emerald-300"
                      }
                    >
                      +{cell.surface_temp_c} °C
                    </span>
                  </div>
                </Tooltip>
              </Polygon>
            );
          })}

        {/* Слой 1: Радиусы фуражировки */}
        {showFlightRadius &&
          allZones.map((zone) => {
            const isActive =
              zone.category === "existing" ||
              zone.category === "custom" ||
              activeSet.has(zone.id);
            if (!isActive) return null;

            const circleColor =
              zone.category === "existing"
                ? "#10b981"
                : zone.category === "custom"
                  ? "#d946ef"
                  : "#f59e0b";

            return (
              <Circle
                key={`radius-${zone.id}-${selectedPollinator.id}`}
                center={[zone.lat, zone.lng]}
                radius={selectedPollinator.max_range_m / 2}
                interactive={false}
                pathOptions={{
                  color: circleColor,
                  weight: 1.2,
                  dashArray: "4 6",
                  fillColor: circleColor,
                  fillOpacity: 0.06,
                }}
              />
            );
          })}

        {/* Слой 2: Рёбра графа вероятности перелёта P_ij */}
        {edges.map((edge) => {
          const source = zoneMap.get(edge.source_id);
          const target = zoneMap.get(edge.target_id);
          if (!source || !target) return null;

          const isBackbone = backboneEdgeKeys.has(
            `${edge.source_id}__${edge.target_id}`
          );

          return (
            <Polyline
              key={`edge-${edge.source_id}-${edge.target_id}`}
              positions={[
                [source.lat, source.lng],
                [target.lat, target.lng],
              ]}
              pathOptions={{
                color: isBackbone
                  ? "#34d399"
                  : edge.status === "strong"
                    ? "#38bdf8"
                    : "#cbd5e1",
                weight: isBackbone ? 5 : edge.status === "strong" ? 2.6 : 1.6,
                opacity: isBackbone ? 0.98 : edge.status === "strong" ? 0.72 : 0.45,
                dashArray: isBackbone
                  ? "10 4"
                  : edge.status === "weak"
                    ? "4 6"
                    : undefined,
                className: isBackbone ? "backbone-animated" : undefined,
              }}
            >
              <Tooltip sticky className="pollen-tooltip">
                <div className="font-medium text-emerald-300">
                  Дистанция: {Math.round(edge.distance_m)} м
                </div>
                <div className="text-slate-300">
                  Вероятность перелёта P:{" "}
                  <span className="font-semibold text-white">
                    {Math.round(edge.probability * 100)}%
                  </span>
                </div>
              </Tooltip>
            </Polyline>
          );
        })}

        {/* Слой 3: Узлы существующих парков, кандидатов и пользовательских точек */}
        {allZones.map((zone) => {
          const isExisting = zone.category === "existing";
          const isCustom = zone.category === "custom";
          const isCandidateActive =
            zone.category === "candidate" && activeSet.has(zone.id);
          const isSelected = selectedZoneId === zone.id;
          const isBottleneck = bottleneckSet.has(zone.id);

          const fillColor = isExisting
            ? "#10b981"
            : isCustom
              ? "#d946ef"
              : isCandidateActive
                ? "#f59e0b"
                : "#334155";

          const strokeColor = isSelected
            ? "#ffffff"
            : isBottleneck
              ? "#22d3ee"
              : isExisting
                ? "#6ee7b7"
                : isCustom
                  ? "#f5d0fe"
                  : isCandidateActive
                    ? "#fde68a"
                    : "#94a3b8";

          return (
            <CircleMarker
              key={zone.id}
              center={[zone.lat, zone.lng]}
              radius={isSelected ? 12 : isExisting ? 10 : 8.5}
              pathOptions={{
                fillColor,
                fillOpacity:
                  isExisting || isCustom || isCandidateActive ? 0.96 : 0.72,
                color: strokeColor,
                weight: isSelected || isBottleneck ? 3.2 : 2,
              }}
              eventHandlers={{
                click: (e) => {
                  e.originalEvent.stopPropagation();
                  onSelectZone(zone);
                  if (zone.category === "candidate") {
                    onToggleCandidate(zone.id);
                  }
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -8]} className="pollen-tooltip">
                <div className="font-semibold text-white">{zone.name}</div>
                {isBottleneck && (
                  <div className="text-[11px] font-medium text-cyan-300">
                    Ключевой транзитный узел (Bottleneck)
                  </div>
                )}
                <div className="text-[11px] text-slate-300">
                  {isExisting
                    ? `Парк • ${zone.area_ha} га`
                    : isCustom
                      ? `Ваш био-хаб • ${zone.cost_mln_kzt} млн ₸`
                      : isCandidateActive
                        ? `Включён • ${zone.cost_mln_kzt} млн ₸ (клик — убрать)`
                        : `Кандидат • ${zone.cost_mln_kzt} млн ₸ (клик — добавить)`}
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Верхняя панель управления слоями и режимом посадки */}
      <div className="absolute top-3 right-3 z-[500] flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setIsPlantingMode((prev) => !prev)}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold backdrop-blur transition cursor-pointer ${
            isPlantingMode
              ? "border-fuchsia-400 bg-fuchsia-600 text-white shadow-lg"
              : "border-slate-700 bg-slate-900/90 text-fuchsia-200 hover:border-fuchsia-400/70"
          }`}
        >
          {isPlantingMode ? (
            <>
              <X className="h-3.5 w-3.5" />
              Отмена клика
            </>
          ) : (
            <>
              <MapPinPlus className="h-3.5 w-3.5 text-fuchsia-400" />
              Посадить свой хаб
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowHexGrid((prev) => !prev)}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium backdrop-blur transition cursor-pointer ${
            showHexGrid
              ? "border-emerald-500/60 bg-slate-900/95 text-emerald-300"
              : "border-slate-700 bg-slate-900/90 text-slate-300"
          }`}
        >
          <Hexagon className="h-3.5 w-3.5" />
          H3 Соты HSI
        </button>

        <button
          type="button"
          onClick={() => setShowFlightRadius((prev) => !prev)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:border-emerald-500/60 cursor-pointer"
        >
          {showFlightRadius ? (
            <>
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              Радиус ({selectedPollinator.max_range_m} м)
            </>
          ) : (
            <>
              <EyeOff className="h-3.5 w-3.5 text-slate-400" />
              Радиусы
            </>
          )}
        </button>
      </div>

      {/* Плашка выбора типа кастомного хаба при включённом режиме посадки */}
      {isPlantingMode && (
        <div className="absolute top-14 right-3 z-[500] flex flex-wrap items-center gap-2 rounded-xl border border-fuchsia-500/50 bg-slate-950/95 p-2.5 text-xs text-slate-200 shadow-xl backdrop-blur">
          <span className="font-medium text-fuchsia-300">
            Кликните на карту Алматы:
          </span>
          {(
            [
              ["pocket_park", "Карманный сквер"],
              ["green_roof", "Зелёная крыша"],
              ["roadside_meadow", "Придорожный луг"],
            ] as [CustomZoneType, string][]
          ).map(([typeKey, label]) => (
            <button
              key={typeKey}
              type="button"
              onClick={() => setNewZoneType(typeKey)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                newZoneType === typeKey
                  ? "bg-fuchsia-500 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Легенда внизу карты */}
      <div className="absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2 text-[11px] text-slate-300 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Парки
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Кандидат
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-500" />
          Ваш хаб
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-cyan-400 bg-slate-900" />
          Узкое место (Bottleneck)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-emerald-400" />
          Коридор B-Line
        </span>
      </div>
    </div>
  );
}