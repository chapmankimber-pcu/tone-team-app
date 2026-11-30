"use client";
import { useFormStatus } from "react-dom";

/** Greys out after the first tap so a second tap can't sign the manager out (Kimber 2026-11-30). */
export default function ViewAsBack({ back }: { back: string }) {
  const { pending } = useFormStatus();
  return <button className="minibtn dark" disabled={pending}>{pending ? "Switching back…" : `Back to ${back}`}</button>;
}
