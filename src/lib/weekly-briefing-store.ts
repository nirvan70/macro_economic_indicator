import { promises as fs } from "fs";
import path from "path";
import type { WeeklyBriefing, WeeklyBriefingCache } from "@/lib/weekly-briefing-types";

const BUNDLE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
  "weekly-briefing.json",
);

function runtimePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join("/tmp", "korea-macro-weekly-briefing.json");
  }
  return BUNDLE_PATH;
}

export async function readWeeklyBriefingCache(): Promise<WeeklyBriefingCache | null> {
  const runtime = runtimePath();
  if (runtime !== BUNDLE_PATH) {
    try {
      const raw = await fs.readFile(/*turbopackIgnore: true*/ runtime, "utf8");
      return JSON.parse(raw) as WeeklyBriefingCache;
    } catch {
      // fall through
    }
  }
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ BUNDLE_PATH, "utf8");
    return JSON.parse(raw) as WeeklyBriefingCache;
  } catch {
    return null;
  }
}

export async function writeWeeklyBriefingCache(
  briefing: WeeklyBriefing,
): Promise<boolean> {
  const payload = `${JSON.stringify({ briefing }, null, 2)}\n`;
  const target = runtimePath();
  try {
    await fs.writeFile(target, payload, "utf8");
    return true;
  } catch (error) {
    console.warn("[weekly-briefing] write failed", error);
    if (target !== path.join("/tmp", "korea-macro-weekly-briefing.json")) {
      try {
        await fs.writeFile(
          path.join("/tmp", "korea-macro-weekly-briefing.json"),
          payload,
          "utf8",
        );
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
