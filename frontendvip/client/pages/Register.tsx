import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { useAuth } from "@/lib/auth";

export default function Register() {
  const { t } = useTranslation();
  const { register: registerAccount } = useAuth();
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

  const fieldClass =
    "h-11 rounded-xl border-input bg-background/70 px-4 text-sm focus-visible:ring-2";

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
        <span className="size-2 rounded-full bg-primary shadow-[0_0_0_5px_hsl(var(--primary)/0.12)]" />
        {t("auth.registerEyebrow")}
      </div>

      <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-6 shadow-[0_24px_80px_-40px_hsl(var(--navy)/0.38)] sm:p-8">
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

          <div className="space-y-1.5">
            <Label
              htmlFor="register-password"
              className="font-semibold text-foreground"
            >
              {t("auth.password")}
            </Label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              placeholder={t("auth.passwordHint")}
              aria-invalid={!!errors.password}
              className={fieldClass}
              {...register("password")}
            />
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
            className="group mt-2 h-11 w-full justify-between rounded-xl px-5 text-sm font-semibold shadow-lg shadow-primary/15 transition-[background-color,box-shadow] hover:shadow-xl hover:shadow-primary/20"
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
