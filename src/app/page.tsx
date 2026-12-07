import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { CodingTutorApp } from "@/components/learning/CodingTutorApp";

export default function HomePage() {
  return <CodingTutorApp localAI={localTutorEnabled()} />;
}
