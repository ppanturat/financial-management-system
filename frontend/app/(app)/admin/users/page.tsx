import { AdminOnly } from "@/components/admin-only";
import { UsersScreen } from "@/components/users/users-screen";

export default function Page() {
  return (
    <AdminOnly>
      <UsersScreen />
    </AdminOnly>
  );
}
