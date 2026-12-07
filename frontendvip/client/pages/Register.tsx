// Lucian UX/UI Prompt #404 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#404
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import "./lucian-auth.css";

export default function Register() {
  const { t } = useTranslation();
  const { register: registerAccount } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const registerSchema = z
    .object({
      fullName: z.string().trim().min(2, t("auth.fullNameError")),
      email: z.email(t("auth.emailInvalid")),
      password: z.string().min(8, t("auth.passwordMinError")),
      confirmPassword: z.string().min(1, t("auth.confirmRequired")),
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ["confirmPassword"],
      message: t("auth.passwordsNoMatch"),
    });

  type RegisterValues = z.infer<typeof registerSchema>;
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });
  const passwordValue = watch("password") ?? "";
  const passwordRules = [
    { label: t("auth.passwordMinError"), valid: passwordValue.length >= 8 },
    { label: t("auth.passwordHasNumber"), valid: /\d/.test(passwordValue) },
    {
      label: t("auth.passwordHasSymbol"),
      valid: /[^A-Za-z0-9\s]/.test(passwordValue),
    },
  ];
  const passwordStrength = passwordValue
    ? Math.max(
        1,
        Number(passwordRules[0].valid) +
          Number(passwordRules[1].valid) +
          Number(passwordRules[2].valid) +
          Number(
            passwordValue.length >= 12 ||
              (/[a-z]/.test(passwordValue) && /[A-Z]/.test(passwordValue)),
          ),
      )
    : 0;

  const fieldClass =
    "h-11 rounded-xl border-input bg-background/70 px-4 text-sm focus-visible:ring-2";

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
        <span className="size-2 rounded-full bg-primary shadow-[0_0_0_5px_hsl(var(--primary)/0.12)]" />
        {t("auth.registerEyebrow")}
      </div>

      <div className="lucian-auth-card ux relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-indigo-400 to-transparent"
        />
        <p className="font-mono text-xs tracking-[0.18em] text-muted-foreground">
          LRA / JOIN
        </p>
        <h1 className="mt-3 font-sans text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
          {t("auth.createAccountTitle")}
        </h1>
        <p className="mt-2 text-sm leading-5 text-muted-foreground">
          {t("auth.registerSubtitle")}
        </p>

        <form
          noValidate
          onSubmit={handleSubmit(async (values) => {
            try {
              await registerAccount(
                values.email,
                values.fullName,
                values.password,
              );
              navigate("/", { replace: true });
            } catch (err) {
              const message =
                err instanceof TypeError
                  ? t("auth.networkError")
                  : err instanceof Error
                    ? err.message
                    : t("auth.registerFailed");
              setError("email", { type: "server", message });
            }
          })}
          className="mt-5 space-y-3"
        >
          <div className="space-y-1.5">
            <Label
              htmlFor="full-name"
              className="font-semibold text-foreground"
            >
              {t("auth.fullName")}
            </Label>
            <Input
              id="full-name"
              autoComplete="name"
              placeholder={t("auth.fullNamePlaceholder")}
              aria-invalid={!!errors.fullName}
              className={fieldClass}
              {...register("fullName")}
            />
            {errors.fullName && (
              <p
                className="text-xs text-destructive-soft-foreground"
                role="alert"
              >
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="register-email"
              className="font-semibold text-foreground"
            >
              {t("auth.email")}
            </Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              aria-invalid={!!errors.email}
              className={fieldClass}
              {...register("email")}
            />
            {errors.email && (
              <p
                className="text-xs text-destructive-soft-foreground"
                role="alert"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="u404 space-y-1.5" data-lv={passwordStrength}>
            <div className={cn("u404-f", passwordValue && "is-up")}>
              <Input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder=" "
                aria-invalid={!!errors.password}
                aria-describedby="register-password-rules"
                className="u404-in"
                {...register("password")}
              />
              <label htmlFor="register-password">{t("auth.password")}</label>
              <button
                type="button"
                className="u404-eye"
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
            <div className="u404-st">
              <div
                className="u404-bars"
                role="meter"
                aria-label={t("auth.passwordStrengthLabel")}
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={passwordStrength}
              >
                {[0, 1, 2, 3].map((index) => (
                  <i
                    key={index}
                    className={index < passwordStrength ? "is-on" : ""}
                  />
                ))}
              </div>
              <em>{t(`auth.passwordStrength${passwordStrength}`)}</em>
            </div>
            <ul id="register-password-rules" className="u404-rules">
              {passwordRules.map((rule) => (
                <li key={rule.label} className={rule.valid ? "is-ok" : ""}>
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="8" />
                    <path d="M5.6 9.3l2.3 2.3 4.6-4.8" />
                  </svg>
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>
            {errors.password && (
              <p
                className="text-xs text-destructive-soft-foreground"
                role="alert"
              >
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="confirm-password"
              className="font-semibold text-foreground"
            >
              {t("auth.confirmPassword")}
            </Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder={t("auth.confirmPlaceholder")}
              aria-invalid={!!errors.confirmPassword}
              className={fieldClass}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <p
                className="text-xs text-destructive-soft-foreground"
                role="alert"
              >
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="register-create-button group mt-2 h-11 w-full justify-between rounded-xl px-5 text-sm font-semibold transition-[background-color,box-shadow,transform]"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? t("auth.creatingAccount")
              : t("auth.createAccountButton")}
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Button>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        {t("auth.haveAccount")}{" "}
        <Link
          to="/login"
          className="rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("auth.signInLink")}
        </Link>
      </p>
    </div>
  );
}
