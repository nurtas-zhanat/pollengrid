import { RotateCcw, Route, Sparkles, Wallet } from "lucide-react";
import type { AnalyzeResponse, PollinatorGroup } from "../types/pollen";

interface ControlPanelProps {
  pollinators: PollinatorGroup[];
  selectedPollinatorId: string;
  onSelectPollinator: (pollinatorId: string) => void;
  budgetMlnKzt: number;
  onChangeBudget: (value: number) => void;
  onOptimize: () => void;
  onReset: () => void;
  isOptimizing: boolean;
  analysis: AnalyzeResponse | null;
  optimizerSummary: string | null;
  activeCandidatesCount: number;
  totalCandidatesCount: number;
}

export function ControlPanel({
  pollinators,
  selectedPollinatorId,
  onSelectPollinator,
  budgetMlnKzt,
  onChangeBudget,
  onOptimize,
  onReset,
  isOptimizing,
  analysis,
  optimizerSummary,
  activeCandidatesCount,
  totalCandidatesCount,
}: ControlPanelProps) {
  const activePollinator =
    pollinators.find((p) => p.id === selectedPollinatorId) ?? pollinators[0];

  return (
    <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      {/* Статус сквозного маршрута и ключевые KPI */}
      {analysis && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Коридор Юг–Север
            </div>
            <div
              className={`mt-1 flex items-center gap-1 text-xs font-bold ${
                analysis.corridor_connected ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              <Route className="h-3.5 w-3.5 shrink-0" />
              {analysis.corridor_connected ? "Замкнут" : "Разорван"}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Связность сети
            </div>
            <div className="mt-1 text-sm font-bold text-white">
              {analysis.connectivity_score.toFixed(0)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Бюджет плана
            </div>
            <div className="mt-1 text-sm font-bold text-amber-300">
              {analysis.total_cost_mln_kzt.toFixed(1)} млн ₸
            </div>
          </div>
        </div>
      )}

      {/* Выбор целевого вида опылителей */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-300">
          Целевая группа опылителей
        </label>
        <div className="grid grid-cols-1 gap-1.5">
          {pollinators.map((group) => {
            const isSelected = group.id === selectedPollinatorId;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectPollinator(group.id)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-emerald-500/70 bg-emerald-500/15 text-white"
                    : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{group.name}</div>
                  <div className="text-[11px] italic text-slate-400">
                    {group.latin_name}
                  </div>
                </div>
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-emerald-300 border border-slate-700/80">
                  ≤ {group.max_range_m} м
                </span>
              </button>
            );
          })}
        </div>
        {activePollinator && (
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            {activePollinator.description}
          </p>
        )}
      </div>

      {/* Бюджет и AI-оптимизатор */}
      <div className="border-t border-slate-800 pt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-slate-300">
            <Wallet className="h-3.5 w-3.5 text-amber-400" />
            Лимит бюджета озеленения
          </span>
          <span className="font-bold text-amber-300">
            {budgetMlnKzt.toFixed(1)} млн ₸
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={14}
          step={0.5}
          value={budgetMlnKzt}
          onChange={(e) => onChangeBudget(parseFloat(e.target.value))}
          className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-emerald-500"
        />

        <div className="mt-1 flex justify-between text-[10px] text-slate-500">
          <span>0 млн ₸</span>
          <span>7 млн ₸</span>
          <span>14 млн ₸</span>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onOptimize}
            disabled={isOptimizing}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isOptimizing ? "Подбираю..." : "AI-подбор маршрута"}
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Сбросить выбранные точки"
            className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сброс
          </button>
        </div>

        <div className="mt-2 text-[11px] text-slate-400">
          Активно точек озеленения:{" "}
          <span className="font-semibold text-amber-300">
            {activeCandidatesCount}
          </span>{" "}
          из {totalCandidatesCount}
        </div>

        {optimizerSummary && (
          <div className="mt-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-2.5 text-xs leading-relaxed text-emerald-100">
            {optimizerSummary}
          </div>
        )}
      </div>
    </div>
  );
}