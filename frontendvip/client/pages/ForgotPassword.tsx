import { Link } from "react-router-dom";

import { PlaceholderPage } from "@/components/PlaceholderPage";
import { useTranslation } from "@/i18n";

export default function ForgotPassword() {
  const { t } = useTranslation();
  return (
    <>
      <PlaceholderPage
        title="Coming soon to bigupdate =))"
        description={t("auth.forgotComingSoon")}
      />
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.rememberedIt")}{" "}
        <Link
          to="/login"
          className="font-semibold text-primary hover:underline"
        >
          {t("auth.backToSignIn")}
        </Link>
      </p>
    </>
  );
}
