import Header from "@/components/Header";
import MenuView from "@/components/MenuView";
import { listProducts, listServices } from "@/lib/phorest";

export default async function Page() {
  try {
    const [services, products] = await Promise.all([listServices(), listProducts()]);
    return (
      <>
        <Header title="Menu" sub="Services and products" />
        <main><MenuView services={services} products={products} /></main>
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
