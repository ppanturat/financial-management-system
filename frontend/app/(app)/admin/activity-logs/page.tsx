import { ActivityLogsScreen } from "@/components/activity-logs/activity-logs-screen";
import { AdminOnly } from "@/components/admin-only";

export default function Page() {
  return (
    <AdminOnly>
      <ActivityLogsScreen />
    </AdminOnly>
  );
}
