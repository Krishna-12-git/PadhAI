import { getGeminiStatus } from "@/lib/backend/gemini";
import { jsonOk } from "@/lib/backend/response";
import { APP_NAME } from "@/lib/shared/constants";
import type { HealthCheckResponse } from "@/types/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const gemini = getGeminiStatus();

  const payload: HealthCheckResponse = {
    ok: true,
    status: gemini.configured ? "ok" : "degraded",
    service: APP_NAME,
    timestamp: new Date().toISOString(),
    gemini,
  };

  return jsonOk(payload);
}
