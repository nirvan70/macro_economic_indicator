import { WeeklyBriefingBanner } from "@/components/WeeklyBriefingBanner";
import { getWeeklyBriefingForDisplay } from "@/lib/weekly-briefing";

export async function WeeklyBriefingSection() {
  try {
    const briefing = await getWeeklyBriefingForDisplay();
    return <WeeklyBriefingBanner briefing={briefing} />;
  } catch (error) {
    console.error("[WeeklyBriefingSection]", error);
    return <WeeklyBriefingFallback />;
  }
}

export function WeeklyBriefingFallback() {
  return (
    <section
      aria-label="금주 금융시장 브리핑 로딩"
      className="rounded-sm border border-amber-900/10 bg-[#fffaf0] px-4 py-5 sm:px-5"
    >
      <h2 className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-slate-900">
        금주 국내외 금융시장 변화와 대응 전략
      </h2>
      <p className="mt-2 text-sm text-slate-500">브리핑을 불러오는 중…</p>
    </section>
  );
}
