import { ConversationTutor } from "@/components/learning/ConversationTutor";
import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { CodingTutorApp } from "@/components/learning/CodingTutorApp";

export default function HomePage() {
  return localTutorEnabled() ? <CodingTutorApp localAI /> : <ConversationTutor />;
}
