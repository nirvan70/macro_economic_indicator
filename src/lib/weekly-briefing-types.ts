export type WeeklyBriefingBlock = {
  title: string;
  /** 뉴스·통계를 종합한 서술형 문단 (기사 제목 나열 금지). */
  paragraphs: string[];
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
