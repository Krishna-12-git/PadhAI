import { cookies, headers } from "next/headers";
import { betaConfig, betaCookie, betaIdentity, betaRegion } from "@/lib/backend/hosted-beta/access";
import { ConversationTutor } from "@/components/learning/ConversationTutor";
import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { CodingTutorApp } from "@/components/learning/CodingTutorApp";

async function BetaHome() {
  const requestHeaders = await headers();
  const config = betaConfig(requestHeaders);
  if (!config || !betaRegion(requestHeaders, config)) return <ConversationTutor />;
  const authorized = betaIdentity((await cookies()).get(betaCookie)?.value, config, undefined, requestHeaders);
  return <ConversationTutor hostedBeta={authorized ? "ready" : "locked"}
    publicBetaSiteKey={config.publicBeta ? config.siteKey : undefined} privacyEmail={config.privacyEmail} />;
}

export default function HomePage() {
  if (localTutorEnabled()) return <CodingTutorApp localAI />;
  if ((process.env.VERCEL_ENV === "preview" && process.env.PADHAI_BETA_ENABLED === "1") ||
      (process.env.VERCEL_ENV === "production" && process.env.PADHAI_PUBLIC_BETA_ENABLED === "1")) return <BetaHome />;
  return <ConversationTutor />;
}
