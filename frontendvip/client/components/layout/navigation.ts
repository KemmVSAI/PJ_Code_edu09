import {
  FileDown,
  FileEdit,
  LayoutDashboard,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  /** i18n key — dịch tại chỗ render để UI reactive khi đổi ngôn ngữ. */
  labelKey: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { to: "/research-chat", labelKey: "nav.researchChat", icon: MessageSquareText },
  { to: "/draft-editor", labelKey: "nav.draftEditor", icon: FileEdit },
  { to: "/review-export", labelKey: "nav.reviewExport", icon: FileDown },
];
