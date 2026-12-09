import { buildSnapshots } from "@/lib/analysis";
import { formatSigned, formatValue } from "@/lib/format";
import { env, loadEnvFiles } from "@/lib/env";
import { fetchRelatedNews } from "@/lib/sources/news";
import { fetchOverseasNews } from "@/lib/sources/overseas-news";
import { readStore } from "@/lib/store";
import {
  readWeeklyBriefingCache,
  writeWeeklyBriefingCache,
} from "@/lib/weekly-briefing-store";
import type {
  WeeklyBriefing,
  WeeklyBriefingSource,
} from "@/lib/weekly-briefing-types";

function seoulNow(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }),
  );
}

function weekLabelFor(date: Date): string {
  const day = date.getDay(); // 0 Sun
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + mondayOffset);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const fmt = (d: Date) =>
    `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  return `${fmt(monday)}–${fmt(friday)}`;
}

function snapshotLine(
  snapshots: ReturnType<typeof buildSnapshots>,
  id: string,
): string | null {
  const row = snapshots.find((s) => s.id === id);
  if (!row || row.value === undefined) return null;
  const delta =
    row.delta === undefined
      ? ""
      : ` (전일대비 ${formatSigned(row.delta, row.valueDigits)})`;
  return `${row.nameKo} ${formatValue(row.value, row.valueDigits)}${row.unit.split(" ")[0]}${delta}`;
}

function topHeadlines(
  titles: string[],
  limit = 3,
): string[] {
  return titles
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, limit);
}

async function buildHeuristicBriefing(): Promise<WeeklyBriefing> {
  const [store, domesticNews, overseasNews] = await Promise.all([
    readStore(),
    fetchRelatedNews(8).catch(() => ({
      updatedAt: new Date().toISOString(),
      sourceNote: "",
      articles: [],
    })),
    fetchOverseasNews(8).catch(() => ({
      updatedAt: new Date().toISOString(),
      sourceNote: "",
      articles: [],
    })),
  ]);

  const snapshots = buildSnapshots(store);
  const now = seoulNow();
  const kospi = snapshotLine(snapshots, "kospi");
  const kosdaq = snapshotLine(snapshots, "kosdaq");
  const usdkrw = snapshotLine(snapshots, "usdkrw");
  const ktb10y = snapshotLine(snapshots, "ktb10y");
  const nasdaq = snapshotLine(snapshots, "usnasdaq");
  const ust10y = snapshotLine(snapshots, "ust10y");
  const dxy = snapshotLine(snapshots, "usdIndex");

  const domesticHeads = topHeadlines(
    domesticNews.articles.map((a) => a.title),
  );
  const overseasHeads = topHeadlines(
    overseasNews.articles.map((a) => a.title),
  );

  const domesticBullets = [
    kospi && kosdaq
      ? `국내 증시: ${kospi}, ${kosdaq}.`
      : kospi
        ? `국내 증시: ${kospi}.`
        : null,
    usdkrw ? `원·달러: ${usdkrw}.` : null,
    ktb10y ? `국고채: ${ktb10y}.` : null,
    ...domesticHeads.map((t) => `뉴스: ${t}`),
  ].filter((x): x is string => Boolean(x));

  const overseasBullets = [
    nasdaq ? `미국 증시: ${nasdaq}.` : null,
    ust10y ? `미국채: ${ust10y}.` : null,
    dxy ? `달러: ${dxy}.` : null,
    ...overseasHeads.map((t) => `뉴스: ${t}`),
  ].filter((x): x is string => Boolean(x));

  const strategyBullets = [
    "주간 핵심 이벤트(연준·물가·실적) 전후에는 포지션 규모를 줄이고 변동성 확대에 대비한다.",
    "환율·금리 급변 시에는 수출 네고·수입 결제 시점 분산과 헤지 비율 점검을 우선한다.",
    "반도체·AI 관련 테마는 수급 변동이 크므로 분할 접근하고, 금리 민감 자산은 듀레이션을 짧게 유지한다.",
  ];

  const sources: WeeklyBriefingSource[] = [
    ...domesticNews.articles.slice(0, 3).map((a) => ({
      title: a.title,
      url: a.link,
    })),
    ...overseasNews.articles.slice(0, 3).map((a) => ({
      title: a.title,
      url: a.link,
    })),
  ];

  return {
    weekLabel: weekLabelFor(now),
    updatedAt: new Date().toISOString(),
    headline: "금주 국내외 금융시장은 정책·물가 이벤트와 수급 변화에 민감하게 반응하고 있습니다.",
    domestic: {
      title: "국내 금융시장",
      bullets:
        domesticBullets.length > 0
          ? domesticBullets.slice(0, 5)
          : ["국내 시황·기사 수집이 제한되어 요약을 생략합니다."],
    },
    overseas: {
      title: "해외 금융시장",
      bullets:
        overseasBullets.length > 0
          ? overseasBullets.slice(0, 5)
          : ["해외 시황·기사 수집이 제한되어 요약을 생략합니다."],
    },
    strategy: {
      title: "대응 전략",
      bullets: strategyBullets,
    },
    sources,
    generatedBy: "heuristic",
  };
}

async function tryLlmPolish(
  base: WeeklyBriefing,
): Promise<WeeklyBriefing | null> {
  const geminiKey = env("GEMINI_API_KEY", "");
  const openaiKey = env("OPENAI_API_KEY", "");
  const prompt = `당신은 한국 금융시장 브리핑 담당자입니다. 아래 JSON 초안을 바탕으로
'금주 국내외 금융시장 변화와 대응 전략'을 더 자연스러운 한국어 개조식으로 다듬으세요.
규칙은 다음과 같습니다.
- 사실 수치와 뉴스 제목의 핵심은 유지
- 각 bullets는 1~2문장, 과장·투자권유 단정 금지
- 투자 판단은 '점검·유의·분산' 수준으로
- JSON만 반환 (headline, domestic, overseas, strategy 구조 유지)

초안:
${JSON.stringify(base, null, 2)}`;

  try {
    if (geminiKey) {
      const url =
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3 },
        }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
        "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]) as Partial<WeeklyBriefing>;
      return {
        ...base,
        headline: parsed.headline ?? base.headline,
        domestic: parsed.domestic ?? base.domestic,
        overseas: parsed.overseas ?? base.overseas,
        strategy: parsed.strategy ?? base.strategy,
        generatedBy: "gemini",
        updatedAt: new Date().toISOString(),
      };
    }

    if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4.1-mini",
          temperature: 0.3,
          messages: [
            { role: "system", content: "Return JSON only." },
            { role: "user", content: prompt },
          ],
        }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]) as Partial<WeeklyBriefing>;
      return {
        ...base,
        headline: parsed.headline ?? base.headline,
        domestic: parsed.domestic ?? base.domestic,
        overseas: parsed.overseas ?? base.overseas,
        strategy: parsed.strategy ?? base.strategy,
        generatedBy: "openai",
        updatedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    console.warn("[weekly-briefing] LLM polish skipped", error);
  }
  return null;
}

export async function refreshWeeklyBriefing(opts?: {
  forceLlm?: boolean;
}): Promise<{ briefing: WeeklyBriefing; persisted: boolean }> {
  await loadEnvFiles();
  const base = await buildHeuristicBriefing();
  const polished =
    opts?.forceLlm === false ? null : await tryLlmPolish(base);
  const briefing = polished ?? base;
  const persisted = await writeWeeklyBriefingCache(briefing);
  return { briefing, persisted };
}

export async function getWeeklyBriefingForDisplay(): Promise<WeeklyBriefing> {
  const cached = await readWeeklyBriefingCache();
  if (cached?.briefing) return cached.briefing;
  const { briefing } = await refreshWeeklyBriefing({ forceLlm: false });
  return briefing;
}
