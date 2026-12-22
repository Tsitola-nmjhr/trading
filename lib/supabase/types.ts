export type PlanStatus = "a_plus" | "b_setup" | "off_plan";
export type EmotionTag = "calm" | "fomo" | "revenge" | "tired" | "confident";
export type ResourceCategory =
  | "course"
  | "tutorial"
  | "playbook"
  | "psychology"
  | "risk"
  | "other";

export type SessionTag = "asian" | "london" | "ny" | "overlap" | "other";
export type Outcome = "win" | "loss" | "be";

export interface ProfileSummary {
  display_name: string;
  handle: string;
  accent_color: string;
}

export interface TradeFeedItem {
  id: string;
  team_id: string;
  author_id: string;
  instrument: string;
  market_type: "forex" | "cfd" | "futures" | "crypto" | "indices";
  direction: "long" | "short";
  session_tag: SessionTag;
  setup_name: string | null;
  trade_status?: "pending" | "in_progress" | "completed" | "cancelled" | null;
  planned_rr: number;
  r_result: number;
  outcome: Outcome;
  plan_status: PlanStatus;
  emotion_tag: EmotionTag;
  notes: string | null;
  chart_image_url: string | null;
  traded_at: string;
  profiles: ProfileSummary | ProfileSummary[] | null;
}

export interface LeaderboardRow {
  team_id: string;
  user_id: string;
  display_name: string;
  handle: string;
  accent_color: string;
  total_trades: number;
  cumulative_r: number;
  expectancy_r: number;
  winrate_pct: number;
  a_plus_pct: number;
}

export interface TeamResource {
  id: string;
  team_id: string;
  author_id: string;
  title: string;
  category: ResourceCategory;
  resource_type: "pdf" | "video_link";
  file_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  external_url: string | null;
  created_at?: string;
}

type GenericTable = {
  Row: Record<string, unknown>;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
};

type GenericView = {
  Row: Record<string, unknown>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      [key: string]: GenericTable;
    };
    Views: {
      [key: string]: GenericView;
    };
    Functions: {
      [key: string]: {
        Args: Record<string, unknown>;
        Returns: unknown;
      };
    };
    Enums: {
      [key: string]: string;
    };
    CompositeTypes: {
      [key: string]: Record<string, unknown>;
    };
  };
}
