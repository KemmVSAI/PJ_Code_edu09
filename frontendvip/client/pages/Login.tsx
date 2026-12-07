// Lucian UX/UI Prompt #403 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#403
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";

import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import "./lucian-auth.css";

export default function Login() {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const loginSchema = z.object({
    email: z.email(t("auth.emailInvalid")),
    password: z.string().min(1, t("auth.passwordRequired")),
    rememberMe: z.boolean(),
  });

  type LoginValues = z.infer<typeof loginSchema>;

  const {
    register,
    control,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });
  const emailValue = watch("email");
  const passwordValue = watch("password");

  async function onSubmit(values: LoginValues) {
    try {
      await login(values.email, values.password);
      const from = (location.state as { from?: { pathname: string } } | null)
        ?.from?.pathname;
      navigate(from ?? "/", { replace: true });
    } catch (err) {
      setError("password", {
        type: "server",
        message:
          err instanceof TypeError
            ? t("auth.networkError")
            : err instanceof ApiError && err.status === 401
              ? t("auth.invalidCredentials")
              : err instanceof Error
                ? err.message
                : t("auth.signInFailed"),
      });
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-primary [@media(max-height:780px)]:mb-3">
        <span className="size-2 rounded-full bg-primary shadow-[0_0_0_5px_hsl(var(--primary)/0.12)]" />
        {t("auth.signInEyebrow")}
      </div>

      <div className="lucian-auth-card ux u403 relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-6 sm:p-9 [@media(max-height:780px)]:p-5 sm:[@media(max-height:780px)]:p-6">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-indigo-400 to-transparent"
        />
        <div>
          <p className="font-mono text-xs tracking-[0.18em] text-muted-foreground">
            LRA / ACCESS
          </p>
          <h1 className="mt-5 font-sans text-[clamp(2rem,2.5vw,2.5rem)] font-bold leading-[1.08] tracking-tight text-foreground [@media(max-height:780px)]:mt-3">
            {t("auth.welcomeBack")}
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground [@media(max-height:780px)]:mt-2">
            {t("auth.signInSubtitle")}
          </p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="u403-form mt-8 space-y-4 [@media(max-height:780px)]:mt-5"
        >
          <div
            className={cn(
              "u403-f",
              emailValue && "is-up",
              errors.email && "is-err",
            )}
          >
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder=" "
              aria-invalid={!!errors.email}
              className="u403-in"
              {...register("email")}
            />
            <label htmlFor="email">{t("auth.email")}</label>
          </div>
          {errors.email && (
            <p className="u403-msg is-on" role="alert">
              {errors.email.message}
            </p>
          )}

          <div
            className={cn(
              "u403-f u403-pw",
              passwordValue && "is-up",
              errors.password && "is-err",
            )}
          >
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder=" "
              aria-invalid={!!errors.password}
              className="u403-in"
              {...register("password")}
            />
            <label htmlFor="password">{t("auth.password")}</label>
            <button
              type="button"
              className="u403-eye"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={
                showPassword ? t("auth.hidePassword") : t("auth.showPassword")
              }
              aria-pressed={showPassword}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <g className="lid">
                  <path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" />
                  <circle cx="10" cy="10" r="2.4" />
                </g>
                <g className="lash">
                  <path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" />
                </g>
              </svg>
            </button>
          </div>
          {errors.password && (
            <p className="u403-msg is-on" role="alert">
              {errors.password.message}
            </p>
          )}
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("auth.forgotPassword")}
            </Link>
          </div>

          <div className="flex items-center gap-2 py-1">
            <Controller
              name="rememberMe"
              control={control}
              render={({ field }) => (
                <Checkbox
                  id="remember-me"
                  checked={field.value}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
            <Label
              htmlFor="remember-me"
              className="cursor-pointer font-medium text-foreground"
            >
              {t("auth.rememberMe")}
            </Label>
          </div>

          <button
            type="submit"
            className={cn("u403-go", isSubmitting && "is-busy")}
            disabled={isSubmitting}
          >
            <span>{isSubmitting ? t("auth.signingIn") : t("auth.signIn")}</span>
            <i aria-hidden="true" />
          </button>
        </form>
      </div>

      <p className="mt-7 text-center text-sm text-muted-foreground [@media(max-height:780px)]:mt-4">
        {t("auth.newToApp")}{" "}
        <Link
          to="/register"
          className="login-create-link inline-flex min-h-10 items-center rounded-xl border px-4 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}
