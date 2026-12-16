import { Button, Field, TextInput } from "@configurator/ui";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { messageOf, useSession } from "../session";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/app";
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <h1 className="m-0 text-2xl font-medium">{mode === "login" ? "Sign in" : "Create an account"}</h1>
      <p className="studio-note mt-2">
        {mode === "login" ? (
          <>
            New here? <Link to="/register">Create an account</Link>
          </>
        ) : (
          <>
            Already registered? <Link to="/login">Sign in</Link>
          </>
        )}
      </p>
      <form
        className="mt-6 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          const request =
            mode === "login"
              ? session.client.login(email, password)
              : session.client.register({ name, email, password, organizationName });
          request
            .then((payload) => {
              session.signIn(payload);
              navigate(from);
            })
            .catch((reason: unknown) => setError(messageOf(reason)))
            .finally(() => setPending(false));
        }}
      >
        {mode === "register" ? (
          <>
            <Field label="Your name">
              <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Organization">
              <TextInput value={organizationName} required onChange={(event) => setOrganizationName(event.target.value)} />
            </Field>
          </>
        ) : null}
        <Field label="Email">
          <TextInput type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password">
          <TextInput type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={10} value={password} required onChange={(event) => setPassword(event.target.value)} />
        </Field>
        {mode === "register" ? <p className="studio-note">Use at least 10 characters.</p> : null}
        {error ? <p className="studio-error">{error}</p> : null}
        <Button variant="primary" type="submit" disabled={pending}>
          {pending ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
        </Button>
      </form>
    </main>
  );
}
