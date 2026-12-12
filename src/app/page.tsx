import { headers } from "next/headers";
import { ConversationTutor } from "@/components/learning/ConversationTutor";
import { localTutorEnabled, publicGeminiEnabled, publicGeminiRegion } from "@/lib/backend/deployment-mode";

export default async function HomePage() {
  if (publicGeminiEnabled()) {
    const eligible = publicGeminiRegion(await headers());
    return <ConversationTutor geminiLocal publicGemini={eligible ? "eligible" : "unavailable"} />;
  }
  return <ConversationTutor geminiLocal={localTutorEnabled()} />;
}
