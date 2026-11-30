import {
  CheckCircle2,
  Flower2,
  MapPin,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { Zone } from "../types/pollen";

interface ZoneInspectorProps {
  zone: Zone | null;
  isCandidateActive: boolean;
  isBottleneck: boolean;
  onToggleCandidate: (candidateId: string) => void;
  onRemoveCustomZone: (customId: string) => void;
}

const ZONE_TYPE_LABELS: Record<Zone["zone_type"], string> = {
  botanical_garden: "Ботанический сад",
  park: "Городской парк",
  boulevard: "Бульвар / сквер",
  river_corridor: "Речной коридор",
  green_roof: "Зелёная крыша",
  roadside_meadow: "Придорожный луг",
  campus_garden: "Кампусный сад",
  pocket_park: "Карманный сквер",
};

export function ZoneInspector({
  zone,
  isCandidateActive,
  isBottleneck,
  onToggleCandidate,
  onRemoveCustomZone,
}: ZoneInspectorProps) {
  if (!zone) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-400">
        Нажмите на любой узел на карте Алматы или создайте свой био-хаб кнопкой
        «Посадить свой хаб» вверху карты.
      </div>
    );
  }

  const isCandidate = zone.category === "candidate";
  const isCustom = zone.category === "custom";

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-block rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              {ZONE_TYPE_LABELS[zone.zone_type]}
            </span>
            {isBottleneck && (
              <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                <ShieldAlert className="h-3 w-3" />
                Транзитный мост
              </span>
            )}
          </div>
          <h3 className="mt-1 text-sm font-bold text-white">{zone.name}</h3>
          <p className="flex items-center gap-1 text-[11px] text-slate-400">
            <MapPin className="h-3 w-3 text-slate-500" />
            {zone.district} • {zone.area_ha} га • R ={" "}
            {zone.resistance.toFixed(2)}
          </p>
        </div>

        {(isCandidate || isCustom) && (
          <span className="shrink-0 rounded-lg bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-300 border border-amber-500/30">
            {zone.cost_mln_kzt.toFixed(2)} млн ₸
          </span>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {zone.recommendation}
      </p>

      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Flower2 className="h-3.5 w-3.5 text-emerald-400" />
          Рекомендуемые растения
        </div>
        <div className="flex flex-wrap gap-1.5">
          {zone.plants.map((plant) => (
            <span
              key={plant}
              className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200"
            >
              {plant}
            </span>
          ))}
        </div>
      </div>

      {isCandidate && (
        <button
          type="button"
          onClick={() => onToggleCandidate(zone.id)}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            isCandidateActive
              ? "border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
              : "bg-amber-400 text-slate-950 hover:bg-amber-300"
          }`}
        >
          {isCandidateActive ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Включено в коридор (убрать)
            </>
          ) : (
            <>
              <PlusCircle className="h-3.5 w-3.5" />
              Добавить в план озеленения
            </>
          )}
        </button>
      )}

      {isCustom && (
        <button
          type="button"
          onClick={() => onRemoveCustomZone(zone.id)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Удалить пользовательский хаб
        </button>
      )}
    </div>
  );
}