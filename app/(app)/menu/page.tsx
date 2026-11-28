import Header from "@/components/Header";
import MenuView from "@/components/MenuView";
import { listProducts, listServices } from "@/lib/phorest";
import { getMe } from "@/lib/supabase/server";

export default async function Page() {
  try {
    const [services, products, me] = await Promise.all([listServices(), listProducts(), getMe()]);
    return (
      <>
        <Header title="Menu" sub="Services and products" />
        <main><MenuView services={services} products={products} isManager={me?.role === "manager"} /></main>
      </>
    );
  } catch {
    return (
      <>
        <Header title="Menu" sub="Services and products" />
        <main><p className="warn">Couldn&apos;t reach Phorest just now. Try again in a minute.</p></main>
      </>
    );
  }
}
