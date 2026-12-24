import { LoginForm } from "./login-form";
import { AuthFrame } from "@/components/auth-frame";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  return (
    <AuthFrame>
      <section className="auth-card">
        <LoginForm errorCode={typeof error === "string" ? error : undefined} />
      </section>
    </AuthFrame>
  );
}
