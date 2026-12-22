import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import TabBar from "@/components/TabBar";
import SwListener from "@/components/SwListener";
import SurveyGate from "@/components/SurveyGate";
import ViewAsBar from "@/components/ViewAsBar";
import { viewAsReturnId } from "@/lib/viewAs";
import { supabaseAdmin } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/login");
  const backId = await viewAsReturnId();
  const back = backId && backId !== me.id ? (await supabaseAdmin().from("staff").select("first_name").eq("id", backId).maybeSingle()).data : null;
  return (
    <div className="app">
      {back && <ViewAsBar name={me.first_name} back={back.first_name} />}
      {children}
      <TabBar />
      <SwListener />
      <Suspense fallback={null}><SurveyGate me={me} /></Suspense>
    </div>
  );
}
