import type {
  AnalyzeResponse,
  CityDataset,
  OptimizeResponse,
} from "../types/pollen";

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Ошибка API (${response.status}): ${errorText}`);
  }

  return response.json() as Promise<T>;
}

export function fetchDataset(): Promise<CityDataset> {
  return requestJson<CityDataset>("/api/dataset");
}

export function analyzeNetwork(
  pollinatorId: string,
  activeCandidateIds: string[],
  sourceParkId = "botanical_garden",
  targetParkId = "central_park"
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>("/api/analyze", {
    method: "POST",
    body: JSON.stringify({
      pollinator_id: pollinatorId,
      active_candidate_ids: activeCandidateIds,
      source_park_id: sourceParkId,
      target_park_id: targetParkId,
    }),
  });
}

export function optimizeNetwork(
  pollinatorId: string,
  maxBudgetMlnKzt: number,
  sourceParkId = "botanical_garden",
  targetParkId = "central_park"
): Promise<OptimizeResponse> {
  return requestJson<OptimizeResponse>("/api/optimize", {
    method: "POST",
    body: JSON.stringify({
      pollinator_id: pollinatorId,
      max_budget_mln_kzt: maxBudgetMlnKzt,
      source_park_id: sourceParkId,
      target_park_id: targetParkId,
    }),
  });
}