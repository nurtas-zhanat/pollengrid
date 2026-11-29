// frontend/src/App.tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sprout } from "lucide-react";
import { analyzeNetwork, fetchDataset, optimizeNetwork } from "./api/client";
import { ControlPanel } from "./components/ControlPanel";
import { MapView } from "./components/MapView";
import { NectarChart } from "./components/NectarChart";
import { ZoneInspector } from "./components/ZoneInspector";
import type { AnalyzeResponse, CityDataset, Zone } from "./types/pollen";

export function App() {
  const [dataset, setDataset] = useState<CityDataset | null>(null);
  const [selectedPollinatorId, setSelectedPollinatorId] =
    useState<string>("solitary_bees");
  const [activeCandidateIds, setActiveCandidateIds] = useState<string[]>([]);
  const [budgetMlnKzt, setBudgetMlnKzt] = useState<number>(5.5);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [optimizerSummary, setOptimizerSummary] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Первичная загрузка данных Алматы
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchDataset();
        if (cancelled) return;
        setDataset(data);
        if (data.pollinators.length > 0) {
          setSelectedPollinatorId(data.pollinators[0].id);
        }
        const firstCandidate = data.zones.find((z) => z.category === "candidate");
        if (firstCandidate) {
          setSelectedZoneId(firstCandidate.id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Не удалось загрузить датасет"
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Пересчёт графа перелётов и нектара при смене вида пчёл или активных точек
  useEffect(() => {
    if (!dataset) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await analyzeNetwork(
          selectedPollinatorId,
          activeCandidateIds,
          dataset.default_source_id,
          dataset.default_target_id
        );
        if (!cancelled) {
          setAnalysis(res);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Ошибка расчёта маршрутов"
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dataset, selectedPollinatorId, activeCandidateIds]);

  const handleToggleCandidate = useCallback((candidateId: string) => {
    setOptimizerSummary(null);
    setActiveCandidateIds((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : [...prev, candidateId]
    );
  }, []);

  const handleOptimize = useCallback(async () => {
    if (!dataset) return;
    setIsOptimizing(true);
    setError(null);
    try {
      const opt = await optimizeNetwork(
        selectedPollinatorId,
        budgetMlnKzt,
        dataset.default_source_id,
        dataset.default_target_id
      );
      setActiveCandidateIds(opt.selected_candidate_ids);
      setAnalysis(opt.analysis);
      setOptimizerSummary(opt.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ошибка при AI-оптимизации"
      );
    } finally {
      setIsOptimizing(false);
    }
  }, [dataset, selectedPollinatorId, budgetMlnKzt]);

  const handleReset = useCallback(() => {
    setActiveCandidateIds([]);
    setOptimizerSummary(null);
  }, []);

  const selectedPollinator = useMemo(() => {
    if (!dataset) return null;
    return (
      dataset.pollinators.find((p) => p.id === selectedPollinatorId) ??
      dataset.pollinators[0] ??
      null
    );
  }, [dataset, selectedPollinatorId]);

  const selectedZone = useMemo<Zone | null>(() => {
    if (!dataset || !selectedZoneId) return null;
    return dataset.zones.find((z) => z.id === selectedZoneId) ?? null;
  }, [dataset, selectedZoneId]);

  const totalCandidatesCount = useMemo(
    () => dataset?.zones.filter((z) => z.category === "candidate").length ?? 0,
    [dataset]
  );

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        Загрузка геоданных Алматы для PollenGrid...
      </div>
    );
  }

  if (!dataset || !selectedPollinator) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-rose-400">
        {error ?? "Нет данных для отображения"}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Шапка */}
      <header className="border-b border-slate-800/90 bg-slate-950/95 px-6 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  PollenGrid
                </h1>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
                  {dataset.city}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Проектирование городских коридоров и нектарных зон для опылителей
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-1.5 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>
      </header>

      {/* Основной двухколоночный макет */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <section className="h-[520px] lg:col-span-8 lg:h-[calc(100vh-5.5rem)]">
          <MapView
            centerLat={dataset.center_lat}
            centerLng={dataset.center_lng}
            zones={dataset.zones}
            activeCandidateIds={activeCandidateIds}
            edges={analysis?.edges ?? []}
            backbonePath={analysis?.backbone_path ?? []}
            selectedPollinator={selectedPollinator}
            selectedZoneId={selectedZoneId}
            onSelectZone={(zone) => setSelectedZoneId(zone.id)}
            onToggleCandidate={handleToggleCandidate}
          />
        </section>

        <aside className="space-y-4 lg:col-span-4 lg:max-h-[calc(100vh-5.5rem)] lg:overflow-y-auto lg:pr-1">
          <ControlPanel
            pollinators={dataset.pollinators}
            selectedPollinatorId={selectedPollinatorId}
            onSelectPollinator={setSelectedPollinatorId}
            budgetMlnKzt={budgetMlnKzt}
            onChangeBudget={setBudgetMlnKzt}
            onOptimize={handleOptimize}
            onReset={handleReset}
            isOptimizing={isOptimizing}
            analysis={analysis}
            optimizerSummary={optimizerSummary}
            activeCandidatesCount={activeCandidateIds.length}
            totalCandidatesCount={totalCandidatesCount}
          />

          {analysis && (
            <NectarChart
              nectar={analysis.monthly_nectar}
              deficitMonths={analysis.deficit_months}
            />
          )}

          <ZoneInspector
            zone={selectedZone}
            isCandidateActive={
              selectedZone ? activeCandidateIds.includes(selectedZone.id) : false
            }
            onToggleCandidate={handleToggleCandidate}
          />
        </aside>
      </main>
    </div>
  );
}

export default App;