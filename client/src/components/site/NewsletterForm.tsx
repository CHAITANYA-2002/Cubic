import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { api } from "@shared/routes";
import { useI18n } from "@/i18n";
import { useHydrated } from "@/hooks/use-hydrated";

/** Posts one address to /api/newsletter (stored in D1, listed in the admin Subscribers tab). */
async function subscribe(payload: { email: string; botcheck: string }): Promise<void> {
  const res = await fetch(api.newsletter.subscribe.path, {
    method: api.newsletter.subscribe.method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Newsletter signup failed with status ${res.status}`);
}

export function NewsletterForm() {
  const { t } = useI18n();
  const n = t.common.newsletter;
  const [invalid, setInvalid] = useState(false);
  const mutation = useMutation({ mutationFn: subscribe });
  const hydrated = useHydrated();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = api.newsletter.subscribe.input.safeParse({
      email: String(data.get("email") ?? ""),
      botcheck: String(data.get("botcheck") ?? ""),
    });
    setInvalid(!parsed.success);
    if (parsed.success) mutation.mutate({ email: parsed.data.email, botcheck: parsed.data.botcheck ?? "" });
  };

  return (
    <div className="newsletter">
      <div className="max-w-md">
        <h2 className="text-lg font-semibold tracking-tight t-primary">{n.title}</h2>
        <p className="mt-1.5 text-[0.95rem] leading-relaxed t-muted">{n.text}</p>
      </div>
      {mutation.isSuccess ? (
        <p role="status" className="flex items-center gap-2 font-medium t-primary">
          <CheckCircle2 className="h-5 w-5 text-[var(--success)]" aria-hidden="true" />
          {n.success}
        </p>
      ) : (
        <form method="post" onSubmit={onSubmit} noValidate className="newsletter-form">
          <label htmlFor="newsletter-email" className="sr-only">{n.label}</label>
          <input
            id="newsletter-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            dir="ltr"
            placeholder={n.placeholder}
            className="field"
            aria-invalid={invalid}
            aria-describedby={invalid || mutation.isError ? "newsletter-error" : undefined}
          />
          <div aria-hidden="true" className="sr-only">
            <label htmlFor="newsletter-botcheck">Leave empty</label>
            <input id="newsletter-botcheck" name="botcheck" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={!hydrated || mutation.isPending}>
            {mutation.isPending ? n.sending : n.submit}
          </button>
          {(invalid || mutation.isError) && (
            <p id="newsletter-error" role="alert" className="newsletter-error text-sm text-[hsl(var(--destructive))]">
              {invalid ? t.common.form.invalidEmail : n.error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
