import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";

const NotFound = () => {
  const { t } = useTranslation();
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname,
    );
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-6">
      <div className="text-center">
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          {t("notFound.title")}
        </h1>
        <p className="mt-3 text-muted-foreground">{t("notFound.description")}</p>
        <Button asChild className="mt-8">
          <Link to="/">{t("notFound.backToDashboard")}</Link>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
