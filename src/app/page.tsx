import { ConversationTutor } from "@/components/learning/ConversationTutor";
import { localTutorEnabled } from "@/lib/backend/deployment-mode";

export default function HomePage() {
  return <ConversationTutor geminiLocal={localTutorEnabled()} />;
}
