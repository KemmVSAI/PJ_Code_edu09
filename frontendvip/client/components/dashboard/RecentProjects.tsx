import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/i18n";
import type { ResearchProject } from "@/lib/research-data";

export function RecentProjects({ projects }: { projects: ResearchProject[] }) {
  const { t } = useTranslation();

  return (
    <section aria-labelledby="recent-projects-heading" className="space-y-4">
      <div>
        <h2
          id="recent-projects-heading"
          className="text-base font-semibold text-foreground"
        >
          {t("dashboard.recentProjects")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("dashboard.pickUpWhereYouLeft")}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <Link
            key={project.id}
            to={`/research-chat?session=${project.id}`}
            className="dashboard-project-card group flex flex-col rounded-2xl border border-border bg-card p-5 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="min-w-0 font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
                {project.name}
              </h3>
              <Badge
                variant="outline"
                className="shrink-0 border-border font-medium text-muted-foreground"
              >
                {project.objective}
              </Badge>
            </div>
            <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
              {project.description}
            </p>

            <div className="mt-auto border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                {t("dashboard.papersUnit", { count: project.papers })} ·{" "}
                {project.updatedAt}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
