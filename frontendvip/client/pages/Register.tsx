import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "@/lib/auth";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {t("auth.createAccountTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("auth.registerSubtitle")}
        </p>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit(async (values) => {
          try {
            await registerAccount(values.email, values.fullName, values.password);
            navigate("/", { replace: true });
          } catch (err) {
            const message = err instanceof Error ? err.message : "Đăng ký thất bại";
            setError("email", { type: "server", message });
          }
        })}
        className="mt-8 space-y-5"
      >
        <div className="space-y-2">
          <Label htmlFor="full-name">{t("auth.fullName")}</Label>
          <Input
            id="full-name"
            autoComplete="name"
            placeholder={t("auth.fullNamePlaceholder")}
            aria-invalid={!!errors.fullName}
            {...register("fullName")}
          />
          {errors.fullName && (
            <p className="text-sm text-destructive">
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t("auth.emailPlaceholder")}
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-sm text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder={t("auth.passwordHint")}
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {errors.password && (
            <p className="text-sm text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">{t("auth.confirmPassword")}</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            placeholder={t("auth.confirmPlaceholder")}
            aria-invalid={!!errors.confirmPassword}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-sm text-destructive">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t("auth.creatingAccount") : t("auth.createAccountButton")}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        {t("auth.haveAccount")}{" "}
        <Link
          to="/login"
          className="font-semibold text-primary hover:underline"
        >
          {t("auth.signInLink")}
        </Link>
      </p>
    </>
  );
}
