export type WeeklyBriefingBlock = {
  title: string;
  bullets: string[];
};

export type WeeklyBriefingSource = {
  title: string;
  url: string;
};

export type WeeklyBriefing = {
  weekLabel: string;
  updatedAt: string;
  headline: string;
  domestic: WeeklyBriefingBlock;
  overseas: WeeklyBriefingBlock;
  strategy: WeeklyBriefingBlock;
  sources: WeeklyBriefingSource[];
  generatedBy: "heuristic" | "gemini" | "openai" | "seed";
};

export type WeeklyBriefingCache = {
  briefing: WeeklyBriefing;
};
