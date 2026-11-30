export type ZoneCategory = "existing" | "candidate" | "custom";

export type ZoneType =
  | "botanical_garden"
  | "park"
  | "boulevard"
  | "river_corridor"
  | "green_roof"
  | "roadside_meadow"
  | "campus_garden"
  | "pocket_park";

export type CustomZoneType = "pocket_park" | "green_roof" | "roadside_meadow";

export type StressScenario = "normal" | "heatwave" | "mowing";

export interface NectarProfile {
  apr: number;
  may: number;
  jun: number;
  jul: number;
  aug: number;
  sep: number;
}

export interface Zone {
  id: string;
  name: string;
  district: string;
  category: ZoneCategory;
  zone_type: ZoneType;
  lat: number;
  lng: number;
  area_ha: number;
  resistance: number;
  cost_mln_kzt: number;
  plants: string[];
  recommendation: string;
  nectar: NectarProfile;
}

export interface CustomZoneInput {
  id: string;
  name: string;
  lat: number;
  lng: number;
  zone_type: CustomZoneType;
  area_ha: number;
}

export interface PollinatorGroup {
  id: string;
  name: string;
  latin_name: string;
  max_range_m: number;
  alpha: number;
  description: string;
}

export interface CityDataset {
  city: string;
  center_lat: number;
  center_lng: number;
  default_source_id: string;
  default_target_id: string;
  pollinators: PollinatorGroup[];
  zones: Zone[];
}

export interface CorridorEdge {
  source_id: string;
  target_id: string;
  distance_m: number;
  probability: number;
  status: "strong" | "weak";
}

export interface HexCell {
  id: string;
  center_lat: number;
  center_lng: number;
  vertices: [number, number][];
  hsi_score: number;
  surface_temp_c: number;
  status: "critical" | "moderate" | "optimal";
}

export interface ActionPlanSummary {
  new_area_ha: number;
  seed_mix_kg: number;
  shrub_saplings_count: number;
  bee_hotels_count: number;
  annual_mowing_savings_mln_kzt: number;
  avg_cooling_effect_c: number;
}

export interface AnalyzeResponse {
  corridor_connected: boolean;
  backbone_path: string[];
  bottleneck_zone_ids: string[];
  connectivity_score: number;
  isolated_zones_count: number;
  total_cost_mln_kzt: number;
  edges: CorridorEdge[];
  monthly_nectar: NectarProfile;
  deficit_months: string[];
  hex_grid: HexCell[];
  custom_zones_resolved: Zone[];
  action_plan: ActionPlanSummary;
}

export interface OptimizeResponse {
  selected_candidate_ids: string[];
  analysis: AnalyzeResponse;
  summary: string;
}