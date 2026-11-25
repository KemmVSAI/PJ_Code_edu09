import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {t("auth.welcomeBack")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("auth.signInSubtitle")}
        </p>
        {/* MVP PRD không có backend auth — nút này chỉ điều hướng, không xác thực */}
        <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
          {t("auth.demoNoteLogin")}
        </p>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit(() => navigate("/"))}
        className="mt-8 space-y-5"
      >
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-primary hover:underline"
            >
              {t("auth.forgotPassword")}
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder={t("auth.passwordPlaceholder")}
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {errors.password && (
            <p className="text-sm text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Controller
            name="rememberMe"
            control={control}
            render={({ field }) => (
              <Checkbox
                id="remember-me"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
          <Label htmlFor="remember-me" className="font-medium">
            {t("auth.rememberMe")}
          </Label>
        </div>

        <Button type="submit" size="lg" className="w-full">
          {t("auth.signIn")}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        {t("auth.newToApp")}{" "}
        <Link
          to="/register"
          className="font-semibold text-primary hover:underline"
        >
          {t("auth.createAccount")}
        </Link>
      </p>
    </>
  );
}
