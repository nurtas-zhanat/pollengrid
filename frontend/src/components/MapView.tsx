import { useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
} from "react-leaflet";
import { Eye, EyeOff } from "lucide-react";
import type { CorridorEdge, PollinatorGroup, Zone } from "../types/pollen";

interface MapViewProps {
  centerLat: number;
  centerLng: number;
  zones: Zone[];
  activeCandidateIds: string[];
  edges: CorridorEdge[];
  backbonePath: string[];
  selectedPollinator: PollinatorGroup;
  selectedZoneId: string | null;
  onSelectZone: (zone: Zone) => void;
  onToggleCandidate: (candidateId: string) => void;
}

export function MapView({
  centerLat,
  centerLng,
  zones,
  activeCandidateIds,
  edges,
  backbonePath,
  selectedPollinator,
  selectedZoneId,
  onSelectZone,
  onToggleCandidate,
}: MapViewProps) {
  const [showFlightRadius, setShowFlightRadius] = useState<boolean>(true);

  const zoneMap = new Map<string, Zone>(zones.map((z) => [z.id, z]));
  const activeSet = new Set<string>(activeCandidateIds);

  // Множество рёбер, входящих в главный сквозной маршрут Юг -> Север
  const backboneEdgeKeys = new Set<string>();
  for (let i = 0; i < backbonePath.length - 1; i++) {
    const a = backbonePath[i];
    const b = backbonePath[i + 1];
    backboneEdgeKeys.add(`${a}__${b}`);
    backboneEdgeKeys.add(`${b}__${a}`);
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-800 shadow-2xl">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        scrollWheelZoom={true}
        className="h-full w-full z-0 bg-slate-950"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        {/* Слой 1: Радиусы фуражировки вокруг активных зелёных зон */}
        {showFlightRadius &&
          zones.map((zone) => {
            const isActive =
              zone.category === "existing" || activeSet.has(zone.id);
            if (!isActive) return null;

            return (
              <Circle
                key={`radius-${zone.id}-${selectedPollinator.id}`}
                center={[zone.lat, zone.lng]}
                radius={selectedPollinator.max_range_m / 2}
                interactive={false}
                pathOptions={{
                  color: zone.category === "existing" ? "#10b981" : "#f59e0b",
                  weight: 1,
                  dashArray: "4 6",
                  fillColor:
                    zone.category === "existing" ? "#10b981" : "#f59e0b",
                  fillOpacity: 0.05,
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
                    : "#94a3b8",
                weight: isBackbone ? 4.5 : edge.status === "strong" ? 2.5 : 1.5,
                opacity: isBackbone ? 0.95 : edge.status === "strong" ? 0.65 : 0.4,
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

        {/* Слой 3: Узлы существующих парков и кандидатов на озеленение */}
        {zones.map((zone) => {
          const isExisting = zone.category === "existing";
          const isCandidateActive = !isExisting && activeSet.has(zone.id);
          const isSelected = selectedZoneId === zone.id;

          const fillColor = isExisting
            ? "#10b981"
            : isCandidateActive
              ? "#f59e0b"
              : "#334155";

          const strokeColor = isSelected
            ? "#ffffff"
            : isExisting
              ? "#6ee7b7"
              : isCandidateActive
                ? "#fde68a"
                : "#94a3b8";

          return (
            <CircleMarker
              key={zone.id}
              center={[zone.lat, zone.lng]}
              radius={isSelected ? 12 : isExisting ? 10 : 8}
              pathOptions={{
                fillColor,
                fillOpacity: isExisting || isCandidateActive ? 0.95 : 0.65,
                color: strokeColor,
                weight: isSelected ? 3 : 2,
              }}
              eventHandlers={{
                click: () => {
                  onSelectZone(zone);
                  if (!isExisting) {
                    onToggleCandidate(zone.id);
                  }
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -8]} className="pollen-tooltip">
                <div className="font-semibold text-white">{zone.name}</div>
                <div className="text-[11px] text-slate-300">
                  {isExisting
                    ? `Существующая зона • ${zone.area_ha} га`
                    : isCandidateActive
                      ? `Включён в план • ${zone.cost_mln_kzt} млн ₸ (клик — убрать)`
                      : `Кандидат • ${zone.cost_mln_kzt} млн ₸ (клик — добавить)`}
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Переключатель радиусов полёта поверх карты */}
      <button
        type="button"
        onClick={() => setShowFlightRadius((prev) => !prev)}
        className="absolute top-3 right-3 z-[500] flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:border-emerald-500/60 hover:text-white cursor-pointer"
      >
        {showFlightRadius ? (
          <>
            <Eye className="h-3.5 w-3.5 text-emerald-400" />
            Зоны подлёта ({selectedPollinator.max_range_m} м)
          </>
        ) : (
          <>
            <EyeOff className="h-3.5 w-3.5 text-slate-400" />
            Показать зоны подлёта
          </>
        )}
      </button>

      {/* Компактная легенда внизу карты */}
      <div className="absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2 text-[11px] text-slate-300 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Парки Алматы
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Активный био-хаб
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-slate-400 bg-slate-700" />
          Кандидат (клик)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-emerald-400" />
          Главный коридор (B-Line)
        </span>
      </div>
    </div>
  );
}