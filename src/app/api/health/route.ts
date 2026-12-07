import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { getGeminiStatus } from "@/lib/backend/gemini";
import { jsonOk } from "@/lib/backend/response";
import { APP_NAME } from "@/lib/shared/constants";
import type { HealthCheckResponse } from "@/types/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const localAI = localTutorEnabled();
  const gemini = localAI ? getGeminiStatus() : { configured: false, phase: "disabled" };

  const payload: Omit<HealthCheckResponse, "gemini"> & { gemini: typeof gemini } = {
    ok: true,
    status: !localAI || gemini.configured ? "ok" : "degraded",
    service: APP_NAME,
    timestamp: new Date().toISOString(),
    gemini,
  };

  return jsonOk(payload);
}
