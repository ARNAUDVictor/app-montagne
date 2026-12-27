"use client";

import { useActionState, type ReactNode } from "react";
import type { State } from "@/lib/state";

export function ActionForm({ action, label, busy, disabled, children }: {
  action: (state: State, form: FormData) => Promise<State>; label: string; busy: string; disabled?: boolean; children?: ReactNode;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run}>
      {children}
      <button disabled={pending || disabled}>{pending ? busy : label}</button>
      <div role="status">
        {state?.message && <p>{state.message}</p>}
        {!!state?.errors.length && <ul className="errors">{state.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      </div>
    </form>
  );
}
