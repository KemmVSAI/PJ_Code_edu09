import { EllipsisVertical, FileDown, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "@/i18n";
import type { ResearchSession, SessionStatus } from "@/lib/research-data";
import { STATUS_CHIP_STYLES } from "@/components/research/research-ui";
import { cn } from "@/lib/utils";

const STATUS_LABEL_KEYS: Record<SessionStatus, string> = {
  Draft: "status.draft",
  Collecting: "status.collecting",
  "Pending review": "status.pendingReview",
  Completed: "status.completed",
};

const STATUS_STYLES: Record<SessionStatus, string> = {
  Draft: STATUS_CHIP_STYLES.neutral,
  Collecting: STATUS_CHIP_STYLES.info,
  "Pending review": STATUS_CHIP_STYLES.warning,
  Completed: STATUS_CHIP_STYLES.success,
};

interface SessionsTableProps {
  sessions: ResearchSession[];
  isFiltered: boolean;
  onDelete: (id: string) => void;
}

export function SessionsTable({
  sessions,
  isFiltered,
  onDelete,
}: SessionsTableProps) {
  const { t } = useTranslation();

  return (
    <section
      aria-labelledby="sessions-heading"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
    >
      <div className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2
          id="sessions-heading"
          className="text-base font-semibold text-foreground"
        >
          {t("dashboard.researchSessions")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("dashboard.trackProgress")}
        </p>
      </div>

      <Table className="min-w-[760px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-[36%]">
              {t("sessionsTable.topic")}
            </TableHead>
            <TableHead className="w-24">
              {t("sessionsTable.papers")}
            </TableHead>
            <TableHead className="w-56">
              {t("sessionsTable.progress")}
            </TableHead>
            <TableHead className="w-40">
              {t("sessionsTable.status")}
            </TableHead>
            <TableHead className="w-44 text-right">
              {t("sessionsTable.actions")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={5}
                className="py-12 text-center text-sm text-muted-foreground"
              >
                {isFiltered
                  ? t("sessionsTable.noMatchSearch")
                  : t("sessionsTable.noSessionsYet")}
              </TableCell>
            </TableRow>
          )}
          {sessions.map((session) => (
            <TableRow key={session.id}>
              <TableCell>
                <p className="font-medium text-foreground">{session.topic}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {session.domain} · {session.objective}
                </p>
              </TableCell>
              <TableCell className="tabular-nums text-foreground">
                {session.papers.toLocaleString()}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Progress
                    value={session.progress}
                    aria-label={t("sessionsTable.progressLabel", {
                      topic: session.topic,
                    })}
                    className="h-2 w-full bg-muted"
                  />
                  <span className="w-12 shrink-0 whitespace-nowrap text-right text-sm tabular-nums text-muted-foreground">
                    {session.progress}%
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={cn(
                    "gap-1.5 border-transparent px-2.5 ring-1 ring-inset",
                    STATUS_STYLES[session.status],
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {t(STATUS_LABEL_KEYS[session.status])}
                </Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to={`/research-chat?session=${session.id}`}
                      state={{ session }}
                    >
                      {t("sessionsTable.open")}
                    </Link>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label={t("sessionsTable.moreActions", {
                          topic: session.topic,
                        })}
                      >
                        <EllipsisVertical className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem asChild>
                        <Link to={`/review-export?session=${session.id}`}>
                          <FileDown className="size-4" />
                          {t("sessionsTable.exportReview")}
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                        onSelect={() => onDelete(session.id)}
                      >
                        <Trash2 className="size-4" />
                        {t("sessionsTable.deleteSession")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
