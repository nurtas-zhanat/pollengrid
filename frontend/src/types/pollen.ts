export type ZoneCategory = "existing" | "candidate";

export type ZoneType =
  | "botanical_garden"
  | "park"
  | "boulevard"
  | "river_corridor"
  | "green_roof"
  | "roadside_meadow"
  | "campus_garden"
  | "pocket_park";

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

export interface AnalyzeResponse {
  corridor_connected: boolean;
  backbone_path: string[];
  connectivity_score: number;
  isolated_zones_count: number;
  total_cost_mln_kzt: number;
  edges: CorridorEdge[];
  monthly_nectar: NectarProfile;
  deficit_months: string[];
}

export interface OptimizeResponse {
  selected_candidate_ids: string[];
  analysis: AnalyzeResponse;
  summary: string;
}