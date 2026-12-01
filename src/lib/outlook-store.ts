import { promises as fs } from "fs";
import path from "path";
import type { StoredInstitutionOutlook } from "@/lib/types";

export type OutlookCacheFile = {
  outlooks: StoredInstitutionOutlook[];
  outlooksCheckedAt: string;
  outlooksUpdatedAt?: string;
};

const BUNDLE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
  "outlooks.json",
);

function runtimePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join("/tmp", "korea-macro-outlooks.json");
  }
  return BUNDLE_PATH;
}

export async function readOutlookCache(): Promise<OutlookCacheFile | null> {
  const runtime = runtimePath();
  if (runtime !== BUNDLE_PATH) {
    try {
      const raw = await fs.readFile(/*turbopackIgnore: true*/ runtime, "utf8");
      return JSON.parse(raw) as OutlookCacheFile;
    } catch {
      // fall through
    }
  }
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ BUNDLE_PATH, "utf8");
    return JSON.parse(raw) as OutlookCacheFile;
  } catch {
    return null;
  }
}

export async function writeOutlookCache(
  cache: OutlookCacheFile,
): Promise<boolean> {
  const target = runtimePath();
  const payload = `${JSON.stringify(cache, null, 2)}\n`;
  try {
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, payload, "utf8");
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[outlook-store] write failed (${target}): ${message}`);
    if (target !== path.join("/tmp", "korea-macro-outlooks.json")) {
      try {
        await fs.writeFile(
          path.join("/tmp", "korea-macro-outlooks.json"),
          payload,
          "utf8",
        );
        return true;
      } catch (inner) {
        const innerMessage =
          inner instanceof Error ? inner.message : String(inner);
        console.warn(`[outlook-store] /tmp write failed: ${innerMessage}`);
      }
    }
    return false;
  }
}
