import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import TabBar from "@/components/TabBar";
import SwListener from "@/components/SwListener";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/login");
  return (
    <div className="app">
      {children}
      <TabBar />
      <SwListener />
    </div>
  );
}
