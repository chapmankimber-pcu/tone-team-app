import { backToMe } from "@/app/viewas-actions";
import ViewAsBack from "@/components/ViewAsBack";

export default function ViewAsBar({ name, back }: { name: string; back: string }) {
  return (
    <form action={backToMe} className="viewas-bar">
      <span>Viewing as <b>{name}</b>. Anything you do counts as them.</span>
      <ViewAsBack back={back} />
    </form>
  );
}
