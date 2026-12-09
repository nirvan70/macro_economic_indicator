import { buildSnapshots, type IndicatorSnapshot } from "@/lib/analysis";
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
import { indexNewsArticles } from "@/lib/vector/index-docs";
import {
  semanticSearch,
  semanticSearchConfigured,
} from "@/lib/vector/search";
import type { VectorSearchHit } from "@/lib/vector/types";

function seoulNow(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }),
  );
}

function weekLabelFor(date: Date): string {
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + mondayOffset);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const fmt = (d: Date) =>
    `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  return `${fmt(monday)}–${fmt(friday)}`;
}

type SnapInfo = {
  name: string;
  value: string;
  deltaText: string;
  delta?: number;
};

function snapInfo(
  snapshots: IndicatorSnapshot[],
  id: string,
): SnapInfo | null {
  const row = snapshots.find((s) => s.id === id);
  if (!row || row.value === undefined) return null;
  const unit = row.unit.split(" ")[0] ?? "";
  return {
    name: row.nameKo,
    value: `${formatValue(row.value, row.valueDigits)}${unit}`,
    deltaText:
      row.delta === undefined
        ? ""
        : `전일대비 ${formatSigned(row.delta, row.valueDigits)}`,
    delta: row.delta,
  };
}

function moveClause(delta?: number): string {
  if (delta == null || delta === 0) return "보합권에서 등락했습니다";
  if (delta > 0) return "상승했습니다";
  return "하락했습니다";
}

function joinThemes(themes: string[]): string {
  if (themes.length === 0) return "정책 이벤트와 수급 변화";
  if (themes.length === 1) return themes[0];
  if (themes.length === 2) return `${themes[0]}과 ${themes[1]}`;
  return `${themes.slice(0, -1).join(", ")}, ${themes[themes.length - 1]}`;
}

/** Infer market themes from headlines — never paste titles into the body. */
function inferThemes(
  titles: string[],
  scope: "domestic" | "overseas",
): string[] {
  const text = titles.join(" ");
  const found: string[] = [];
  const rules: Array<{ re: RegExp; label: string }> =
    scope === "domestic"
      ? [
          { re: /FOMC|연준|Fed|연방/i, label: "미국 통화정책(FOMC) 경계" },
          { re: /환율|원.?달러|외환/i, label: "원·달러 환율 변동" },
          { re: /반도체|AI|엔비디아|브로드컴/i, label: "반도체·AI 수급" },
          { re: /외국인|수급|매도|매수/i, label: "외국인 수급" },
          { re: /국고|채권|금리/i, label: "국내 금리·채권 흐름" },
          { re: /수출|네고/i, label: "수출 네고·실물 수요" },
          { re: /코스피|코스닥|증시/i, label: "국내 증시 변동성" },
        ]
      : [
          { re: /FOMC|연준|Fed|연방|점도표|dot\s*plot/i, label: "연준 금리 경로·점도표" },
          { re: /CPI|물가|인플레/i, label: "미국 물가 지표" },
          { re: /고용|payroll|실업/i, label: "미국 고용 지표" },
          { re: /나스닥|Nasdaq|S&P|다우|증시|주식/i, label: "미국 증시 흐름" },
          { re: /국채|Treasury|yield|금리/i, label: "미국채 금리" },
          { re: /달러|DXY|dollar/i, label: "달러화 움직임" },
          { re: /반도체|AI|기술주/i, label: "기술주·AI 테마 조정" },
        ];

  for (const rule of rules) {
    if (rule.re.test(text) && !found.includes(rule.label)) {
      found.push(rule.label);
    }
    if (found.length >= 4) break;
  }
  return found;
}

function synthesizeDomestic(opts: {
  kospi: SnapInfo | null;
  kosdaq: SnapInfo | null;
  usdkrw: SnapInfo | null;
  ktb10y: SnapInfo | null;
  themes: string[];
}): string[] {
  const { kospi, kosdaq, usdkrw, ktb10y, themes } = opts;
  const themeText = joinThemes(themes);
  const paragraphs: string[] = [];

  if (kospi || kosdaq) {
    const equityBits = [
      kospi
        ? `${kospi.name}는 ${kospi.value} 수준에서 ${moveClause(kospi.delta)}${kospi.deltaText ? `(${kospi.deltaText})` : ""}`
        : null,
      kosdaq
        ? `${kosdaq.name}는 ${kosdaq.value}${kosdaq.deltaText ? `(${kosdaq.deltaText})` : ""}로 움직였습니다`
        : null,
    ].filter(Boolean);
    paragraphs.push(
      `국내 주식시장에서는 ${equityBits.join(" ")}. 최근 국내외 보도를 종합하면 ${themeText} 요인이 동시에 작용하면서 장중 방향이 자주 바뀌는 모습입니다.`,
    );
  } else {
    paragraphs.push(
      `국내 주식시장은 ${themeText}을 중심으로 관망 심리가 이어지고 있으며, 단기적으로는 수급과 대외 이벤트에 민감하게 반응하고 있습니다.`,
    );
  }

  if (usdkrw) {
    paragraphs.push(
      `외환시장에서 ${usdkrw.name}는 ${usdkrw.value}${usdkrw.deltaText ? `(${usdkrw.deltaText})` : ""}를 기록했습니다. 외국인 주식 수급, 수출업체 네고, 달러 강세 기대가 맞물리며 박스권 공방이 이어지는 가운데, 대외 정책 발표를 앞두고는 변동성 확대에 유의할 필요가 있습니다.`,
    );
  }

  if (ktb10y) {
    paragraphs.push(
      `채권시장에서는 ${ktb10y.name}가 ${ktb10y.value}${ktb10y.deltaText ? `(${ktb10y.deltaText})` : ""} 부근에서 등락했습니다. 대외금리 연동과 국내 수급이 함께 영향을 미치고 있어, 해외 통화정책 메시지가 매파적으로 읽히면 금리 재상승 압력도 점검할 필요가 있습니다.`,
    );
  }

  if (paragraphs.length === 0) {
    paragraphs.push(
      "국내 시황 통계와 관련 보도를 종합하면, 정책 이벤트와 수급 변화에 따른 변동성 확대 구간에 있는 것으로 판단됩니다.",
    );
  }

  return paragraphs.slice(0, 3);
}

function synthesizeOverseas(opts: {
  nasdaq: SnapInfo | null;
  ust10y: SnapInfo | null;
  dxy: SnapInfo | null;
  themes: string[];
}): string[] {
  const { nasdaq, ust10y, dxy, themes } = opts;
  const themeText = joinThemes(themes);
  const paragraphs: string[] = [];

  paragraphs.push(
    `해외 금융시장은 ${themeText}을 축으로 재편되고 있습니다. 금리 결정 자체보다 이후 정책 경로와 물가·고용 해석이 자산가격에 더 큰 영향을 주는 국면입니다.`,
  );

  if (nasdaq) {
    paragraphs.push(
      `미국 주식시장에서 ${nasdaq.name}는 ${nasdaq.value} 수준으로 ${moveClause(nasdaq.delta)}${nasdaq.deltaText ? `(${nasdaq.deltaText})` : ""}. 기술주·AI 관련 테마의 조정과 일부 업종 반등이 교차하면서, 발표 전후로는 상승·하락 폭이 제한되는 모습이 반복되고 있습니다.`,
    );
  }

  const rateFx: string[] = [];
  if (ust10y) {
    rateFx.push(
      `${ust10y.name}는 ${ust10y.value}${ust10y.deltaText ? `(${ust10y.deltaText})` : ""} 부근`,
    );
  }
  if (dxy) {
    rateFx.push(
      `${dxy.name}는 ${dxy.value}${dxy.deltaText ? `(${dxy.deltaText})` : ""}`,
    );
  }
  if (rateFx.length > 0) {
    paragraphs.push(
      `금리·환율 측면에서는 ${rateFx.join(", ")}로 움직였습니다. 실질금리와 달러 방향이 위험자산 선호도를 좌우하는 만큼, 지표 서프라이즈 시 연쇄 변동에 대비하는 것이 바람직합니다.`,
    );
  }

  return paragraphs.slice(0, 3);
}

function synthesizeStrategy(themes: string[]): string[] {
  const hasFed = themes.some((t) => /연준|FOMC|물가|고용/.test(t));
  const hasFx = themes.some((t) => /환율|달러/.test(t));
  const hasTech = themes.some((t) => /반도체|AI|기술/.test(t));

  return [
    hasFed
      ? "연준·물가 등 핵심 발표 전후에는 레버리지와 집중 포지션을 축소하고, 결과 확인 후 분할로 대응하는 편이 안정적입니다."
      : "주간 핵심 지표·정책 이벤트 전후에는 포지션 규모를 줄여 변동성 확대에 대비합니다.",
    hasFx
      ? "환율 급변 구간에서는 수출 네고와 수입 결제 시점을 분산하고, 헤지 비율을 재점검하는 것이 우선입니다."
      : "환율·금리 급변 시에는 결제 시점 분산과 헤지 비율 점검을 우선합니다.",
    hasTech
      ? "반도체·AI 테마는 수급 진폭이 크므로 분할 접근하고, 금리 민감 자산은 듀레이션을 짧게 유지합니다."
      : "테마성 자산은 분할 접근하고, 금리 민감 자산은 듀레이션을 짧게 유지합니다.",
  ];
}

async function buildHeuristicBriefing(): Promise<WeeklyBriefing> {
  const [store, domesticNews, overseasNews] = await Promise.all([
    readStore(),
    fetchRelatedNews(10).catch(() => ({
      updatedAt: new Date().toISOString(),
      sourceNote: "",
      articles: [],
    })),
    fetchOverseasNews(10).catch(() => ({
      updatedAt: new Date().toISOString(),
      sourceNote: "",
      articles: [],
    })),
  ]);

  await Promise.all([
    indexNewsArticles(domesticNews.articles, "domestic"),
    indexNewsArticles(overseasNews.articles, "overseas"),
  ]);

  const snapshots = buildSnapshots(store);
  const now = seoulNow();
  const domesticTitles = domesticNews.articles.map((a) => a.title);
  const overseasTitles = overseasNews.articles.map((a) => a.title);
  const domesticThemes = inferThemes(domesticTitles, "domestic");
  const overseasThemes = inferThemes(overseasTitles, "overseas");
  const allThemes = [...new Set([...domesticThemes, ...overseasThemes])];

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

  const headlineFocus = joinThemes(allThemes.slice(0, 3));

  return {
    weekLabel: weekLabelFor(now),
    updatedAt: new Date().toISOString(),
    headline: `금주 국내외 금융시장은 ${headlineFocus}을 중심으로 움직이고 있습니다.`,
    domestic: {
      title: "국내 금융시장",
      paragraphs: synthesizeDomestic({
        kospi: snapInfo(snapshots, "kospi"),
        kosdaq: snapInfo(snapshots, "kosdaq"),
        usdkrw: snapInfo(snapshots, "usdkrw"),
        ktb10y: snapInfo(snapshots, "ktb10y"),
        themes: domesticThemes,
      }),
    },
    overseas: {
      title: "해외 금융시장",
      paragraphs: synthesizeOverseas({
        nasdaq: snapInfo(snapshots, "usnasdaq"),
        ust10y: snapInfo(snapshots, "ust10y"),
        dxy: snapInfo(snapshots, "usdIndex"),
        themes: overseasThemes,
      }),
    },
    strategy: {
      title: "대응 전략",
      paragraphs: synthesizeStrategy(allThemes),
    },
    sources,
    generatedBy: "heuristic",
  };
}

function isNarrativeBriefing(briefing: WeeklyBriefing): boolean {
  return (
    Array.isArray(briefing.domestic?.paragraphs) &&
    briefing.domestic.paragraphs.length > 0 &&
    Array.isArray(briefing.overseas?.paragraphs) &&
    briefing.overseas.paragraphs.length > 0
  );
}

function mergeEvidenceSources(
  base: WeeklyBriefingSource[],
  hits: VectorSearchHit[],
): WeeklyBriefingSource[] {
  const seen = new Set(base.map((s) => s.url));
  const extra: WeeklyBriefingSource[] = [];
  for (const hit of hits) {
    if (!hit.url || seen.has(hit.url)) continue;
    seen.add(hit.url);
    extra.push({
      title: hit.title || hit.text.slice(0, 80) || hit.url,
      url: hit.url,
    });
  }
  return [...base, ...extra].slice(0, 8);
}

async function retrieveBriefingEvidence(
  base: WeeklyBriefing,
): Promise<VectorSearchHit[]> {
  if (!semanticSearchConfigured()) return [];
  try {
    const query = [
      base.headline,
      ...base.domestic.paragraphs.slice(0, 1),
      ...base.overseas.paragraphs.slice(0, 1),
    ]
      .join(" ")
      .slice(0, 1200);
    return await semanticSearch({ query, namespace: "news", topK: 6 });
  } catch (error) {
    console.warn("[weekly-briefing] vector evidence skipped", error);
    return [];
  }
}

async function tryLlmPolish(
  base: WeeklyBriefing,
  evidence: VectorSearchHit[],
): Promise<WeeklyBriefing | null> {
  const geminiKey = env("GEMINI_API_KEY", "");
  const openaiKey = env("OPENAI_API_KEY", "");
  const evidenceBlock =
    evidence.length > 0
      ? evidence
          .map(
            (hit, i) =>
              `${i + 1}. ${hit.title ?? hit.text.slice(0, 100)}${
                hit.scope ? ` [${hit.scope}]` : ""
              }${hit.url ? ` (${hit.url})` : ""}`,
          )
          .join("\n")
      : "(검색 근거 없음 — 초안 테마만 사용)";

  const prompt = `당신은 한국 금융·외환 시황을 종합하는 브리핑 작성자입니다.
아래 JSON 초안과 벡터 검색으로 고른 참고 기사 근거를 바탕으로, 국내·해외 금융시장을 '서술형 종합 설명'으로 다시 쓰세요.

필수 규칙:
- 기사 제목을 그대로 나열하거나 "뉴스:"로 시작하지 말 것
- 통계 수치와 근거 기사에서 읽히는 테마를 하나의 문단 흐름으로 통합
- domestic/overseas/strategy 각각 paragraphs 배열에 2~3개 문단
- 각 문단은 2~4문장, 평이한 한국어, 과장·단정적 투자권유 금지
- JSON만 반환 (headline, domestic, overseas, strategy)

벡터 검색 근거:
${evidenceBlock}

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
          generationConfig: { temperature: 0.35 },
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
      const next: WeeklyBriefing = {
        ...base,
        headline: parsed.headline ?? base.headline,
        domestic: parsed.domestic ?? base.domestic,
        overseas: parsed.overseas ?? base.overseas,
        strategy: parsed.strategy ?? base.strategy,
        sources: mergeEvidenceSources(base.sources, evidence),
        generatedBy: "gemini",
        updatedAt: new Date().toISOString(),
      };
      return isNarrativeBriefing(next) ? next : null;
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
          temperature: 0.35,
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
      const next: WeeklyBriefing = {
        ...base,
        headline: parsed.headline ?? base.headline,
        domestic: parsed.domestic ?? base.domestic,
        overseas: parsed.overseas ?? base.overseas,
        strategy: parsed.strategy ?? base.strategy,
        sources: mergeEvidenceSources(base.sources, evidence),
        generatedBy: "openai",
        updatedAt: new Date().toISOString(),
      };
      return isNarrativeBriefing(next) ? next : null;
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
  const evidence = await retrieveBriefingEvidence(base);
  const polished =
    opts?.forceLlm === false ? null : await tryLlmPolish(base, evidence);
  const briefing = polished
    ? polished
    : {
        ...base,
        sources: mergeEvidenceSources(base.sources, evidence),
      };
  const persisted = await writeWeeklyBriefingCache(briefing);
  return { briefing, persisted };
}

export async function getWeeklyBriefingForDisplay(): Promise<WeeklyBriefing> {
  const cached = await readWeeklyBriefingCache();
  if (cached?.briefing && isNarrativeBriefing(cached.briefing)) {
    return cached.briefing;
  }
  const { briefing } = await refreshWeeklyBriefing({ forceLlm: false });
  return briefing;
}
