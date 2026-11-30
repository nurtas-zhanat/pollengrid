import { useCallback, useEffect, useMemo, useState } from "react";
import { Sprout } from "lucide-react";
import { analyzeNetwork, fetchDataset, optimizeNetwork } from "./api/client";
import { ControlPanel } from "./components/ControlPanel";
import { MapView } from "./components/MapView";
import { NectarChart } from "./components/NectarChart";
import { ZoneInspector } from "./components/ZoneInspector";
import type {
  AnalyzeResponse,
  CityDataset,
  CustomZoneInput,
  CustomZoneType,
  StressScenario,
  Zone,
} from "./types/pollen";

const CUSTOM_TYPE_NAMES: Record<CustomZoneType, string> = {
  pocket_park: "Карманный био-сквер",
  green_roof: "Зелёная крыша",
  roadside_meadow: "Придорожный луг",
};

export function App() {
  const [dataset, setDataset] = useState<CityDataset | null>(null);
  const [selectedPollinatorId, setSelectedPollinatorId] =
    useState<string>("solitary_bees");
  const [stressScenario, setStressScenario] =
    useState<StressScenario>("normal");
  const [activeCandidateIds, setActiveCandidateIds] = useState<string[]>([]);
  const [customZoneInputs, setCustomZoneInputs] = useState<CustomZoneInput[]>(
    []
  );
  const [budgetMlnKzt, setBudgetMlnKzt] = useState<number>(6.5);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [optimizerSummary, setOptimizerSummary] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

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
        const firstCandidate = data.zones.find(
          (z) => z.category === "candidate"
        );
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

  useEffect(() => {
    if (!dataset) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await analyzeNetwork(
          selectedPollinatorId,
          activeCandidateIds,
          customZoneInputs,
          stressScenario,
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
  }, [
    dataset,
    selectedPollinatorId,
    activeCandidateIds,
    customZoneInputs,
    stressScenario,
  ]);

  const handleToggleCandidate = useCallback((candidateId: string) => {
    setOptimizerSummary(null);
    setActiveCandidateIds((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : [...prev, candidateId]
    );
  }, []);

  const handleAddCustomZone = useCallback(
    (lat: number, lng: number, zoneType: CustomZoneType) => {
      const nextIndex = customZoneInputs.length + 1;
      const newId = `custom_hub_${Date.now()}`;
      const newHub: CustomZoneInput = {
        id: newId,
        name: `${CUSTOM_TYPE_NAMES[zoneType]} #${nextIndex}`,
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        zone_type: zoneType,
        area_ha: zoneType === "green_roof" ? 0.5 : 0.9,
      };
      setOptimizerSummary(null);
      setCustomZoneInputs((prev) => [...prev, newHub]);
      setSelectedZoneId(newId);
    },
    [customZoneInputs.length]
  );

  const handleRemoveCustomZone = useCallback(
    (customId: string) => {
      setCustomZoneInputs((prev) => prev.filter((z) => z.id !== customId));
      if (selectedZoneId === customId) {
        setSelectedZoneId(null);
      }
    },
    [selectedZoneId]
  );

  const handleOptimize = useCallback(async () => {
    if (!dataset) return;
    setIsOptimizing(true);
    setError(null);
    try {
      const opt = await optimizeNetwork(
        selectedPollinatorId,
        budgetMlnKzt,
        customZoneInputs,
        stressScenario,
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
  }, [
    dataset,
    selectedPollinatorId,
    budgetMlnKzt,
    customZoneInputs,
    stressScenario,
  ]);

  const handleReset = useCallback(() => {
    setActiveCandidateIds([]);
    setCustomZoneInputs([]);
    setStressScenario("normal");
    setOptimizerSummary(null);
  }, []);

  // Генерация и скачивание готового CSV-паспорта озеленения для Акимата
  const handleExportCsv = useCallback(() => {
    if (!dataset || !analysis) return;

    const selectedZones: Zone[] = [
      ...dataset.zones.filter(
        (z) => z.category === "candidate" && activeCandidateIds.includes(z.id)
      ),
      ...analysis.custom_zones_resolved,
    ];

    const headers = [
      "ID",
      "Название участка",
      "Район / Категория",
      "Широта (Lat)",
      "Долгота (Lng)",
      "Площадь (га)",
      "Бюджет (млн KZT)",
      "Рекомендуемые медоносы",
    ];

    const rows = selectedZones.map((z) => [
      z.id,
      `"${z.name.replace(/"/g, '""')}"`,
      `"${z.district}"`,
      z.lat,
      z.lng,
      z.area_ha,
      z.cost_mln_kzt,
      `"${z.plants.join(", ")}"`,
    ]);

    const summaryLines = [
      [],
      ["ИТОГО ПО ПРОЕКТУ POLLENGRID (АЛМАТЫ)"],
      ["Сквозной коридор Юг-Север", analysis.corridor_connected ? "Замкнут" : "Разорван"],
      ["Связность сети (%)", analysis.connectivity_score],
      ["Суммарный бюджет (млн KZT)", analysis.total_cost_mln_kzt],
      ["Потребность в семенах разнотравья (кг)", analysis.action_plan.seed_mix_kg],
      ["Саженцы кустарников (шт)", analysis.action_plan.shrub_saplings_count],
      ["Отели для одиночных пчёл (шт)", analysis.action_plan.bee_hotels_count],
      [
        "Ежегодная экономия на покосе газонов (млн KZT/год)",
        analysis.action_plan.annual_mowing_savings_mln_kzt,
      ],
    ];

    const csvContent =
      "\uFEFF" +
      [headers, ...rows, ...summaryLines].map((r) => r.join(";")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pollengrid_almaty_plan_${selectedPollinatorId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [dataset, analysis, activeCandidateIds, selectedPollinatorId]);

  const selectedPollinator = useMemo(() => {
    if (!dataset) return null;
    return (
      dataset.pollinators.find((p) => p.id === selectedPollinatorId) ??
      dataset.pollinators[0] ??
      null
    );
  }, [dataset, selectedPollinatorId]);

  const resolvedCustomZones = analysis?.custom_zones_resolved ?? [];

  const selectedZone = useMemo<Zone | null>(() => {
    if (!dataset || !selectedZoneId) return null;
    return (
      dataset.zones.find((z) => z.id === selectedZoneId) ??
      resolvedCustomZones.find((z) => z.id === selectedZoneId) ??
      null
    );
  }, [dataset, resolvedCustomZones, selectedZoneId]);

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
                  {dataset.city} • ГИС-платформа
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Моделирование коридоров опылителей, тепловых H3-сот и паспортов
                озеленения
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

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <section className="h-[540px] lg:col-span-8 lg:h-[calc(100vh-5.5rem)]">
          <MapView
            centerLat={dataset.center_lat}
            centerLng={dataset.center_lng}
            zones={dataset.zones}
            customZones={resolvedCustomZones}
            activeCandidateIds={activeCandidateIds}
            edges={analysis?.edges ?? []}
            backbonePath={analysis?.backbone_path ?? []}
            bottleneckZoneIds={analysis?.bottleneck_zone_ids ?? []}
            hexGrid={analysis?.hex_grid ?? []}
            selectedPollinator={selectedPollinator}
            selectedZoneId={selectedZoneId}
            onSelectZone={(zone) => setSelectedZoneId(zone.id)}
            onToggleCandidate={handleToggleCandidate}
            onAddCustomZone={handleAddCustomZone}
          />
        </section>

        <aside className="space-y-4 lg:col-span-4 lg:max-h-[calc(100vh-5.5rem)] lg:overflow-y-auto lg:pr-1">
          <ControlPanel
            pollinators={dataset.pollinators}
            selectedPollinatorId={selectedPollinatorId}
            onSelectPollinator={setSelectedPollinatorId}
            stressScenario={stressScenario}
            onSelectStressScenario={setStressScenario}
            budgetMlnKzt={budgetMlnKzt}
            onChangeBudget={setBudgetMlnKzt}
            onOptimize={handleOptimize}
            onReset={handleReset}
            onExportCsv={handleExportCsv}
            isOptimizing={isOptimizing}
            analysis={analysis}
            optimizerSummary={optimizerSummary}
            activeCandidatesCount={activeCandidateIds.length}
            customZonesCount={customZoneInputs.length}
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
            isBottleneck={
              selectedZone
                ? (analysis?.bottleneck_zone_ids ?? []).includes(selectedZone.id)
                : false
            }
            onToggleCandidate={handleToggleCandidate}
            onRemoveCustomZone={handleRemoveCustomZone}
          />
        </aside>
      </main>
    </div>
  );
}

export default App;