import { AdminGate } from "@/components/admin-ui";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
