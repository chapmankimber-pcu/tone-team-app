"use client";
import { useActionState } from "react";
import { makeSigninCode, setStaffEmail, type CodeState } from "@/app/signin-code-actions";

/** Managers: make a sign-in code for a teammate and tell it to them (no email needed). */
export default function SigninCode({ team }: { team: { id: string; first_name: string; last_name: string }[] }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(makeSigninCode, {});
  const [eState, eAction, ePending] = useActionState<CodeState, FormData>(setStaffEmail, {});
  return (
    <section className="card">
      <p className="label">Sign-in code for a teammate (managers only)</p>
      <p style={{ marginTop: 0 }}>When code emails hit the hourly limit, make a code here and tell it to them in person or in a Slack DM. On the sign-in screen they tap &quot;I have a code from Kimber.&quot;</p>
      <form action={action}>
        <select name="staff_id" required>{team.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select>
        <button className="btn" disabled={pending}>{pending ? "Making a code…" : "Make a sign-in code"}</button>
      </form>
      {state.code && <p className="warn">Code for <b>{state.name}</b>: <b style={{ fontSize: 22, letterSpacing: ".12em" }}>{state.code}</b><br />On the sign-in screen they tap &quot;I have a code from Kimber&quot; and type just this code (no email). Works once, for 30 minutes. Making a new one cancels this one.</p>}
      {state.error && <p className="warn">{state.error}</p>}
      <details style={{ marginTop: 10 }}>
        <summary className="note" style={{ margin: 0 }}>Fix someone&apos;s email</summary>
        <form action={eAction}>
          <select name="staff_id" required>{team.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select>
          <input name="email" type="email" required placeholder="Correct email" style={{ marginTop: 6 }} />
          <button className="minibtn dark" disabled={ePending}>Save email</button>
        </form>
        {eState.saved && <p className="warn">{eState.saved}</p>}
        {eState.error && <p className="warn">{eState.error}</p>}
      </details>
    </section>
  );
}
