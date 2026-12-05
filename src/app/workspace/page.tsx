import { redirect } from "next/navigation";
import { APP_ROUTES } from "@/lib/shared/constants";

export default function WorkspacePage() {
  redirect(APP_ROUTES.home);
}
