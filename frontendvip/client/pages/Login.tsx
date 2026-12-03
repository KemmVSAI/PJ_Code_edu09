import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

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

      <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-6 shadow-[0_24px_80px_-40px_hsl(var(--navy)/0.38)] sm:p-9 [@media(max-height:780px)]:p-5 sm:[@media(max-height:780px)]:p-6">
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
          className="mt-8 space-y-5 [@media(max-height:780px)]:mt-5 [@media(max-height:780px)]:space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="email" className="font-semibold text-foreground">
              {t("auth.email")}
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              aria-invalid={!!errors.email}
              className="h-12 rounded-xl border-input bg-background/70 px-4 text-sm focus-visible:ring-2"
              {...register("email")}
            />
            {errors.email && (
              <p
                className="text-sm text-destructive-soft-foreground"
                role="alert"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label
                htmlFor="password"
                className="font-semibold text-foreground"
              >
                {t("auth.password")}
              </Label>
              <Link
                to="/forgot-password"
                className="rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("auth.forgotPassword")}
              </Link>
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder={t("auth.passwordPlaceholder")}
                aria-invalid={!!errors.password}
                className="h-12 rounded-xl border-input bg-background/70 px-4 pr-12 text-sm focus-visible:ring-2"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword ? t("auth.hidePassword") : t("auth.showPassword")
                }
                aria-pressed={showPassword}
                className="absolute right-1 top-1 flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p
                className="text-sm text-destructive-soft-foreground"
                role="alert"
              >
                {errors.password.message}
              </p>
            )}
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

          <Button
            type="submit"
            size="lg"
            className="group h-12 w-full justify-between rounded-xl px-5 text-sm font-semibold shadow-lg shadow-primary/15 transition-[background-color,box-shadow] hover:shadow-xl hover:shadow-primary/20"
            disabled={isSubmitting}
          >
            {isSubmitting ? t("auth.signingIn") : t("auth.signIn")}
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Button>
        </form>
      </div>

      <p className="mt-7 text-center text-sm text-muted-foreground [@media(max-height:780px)]:mt-4">
        {t("auth.newToApp")}{" "}
        <Link
          to="/register"
          className="rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}
