import {
  FileDown,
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

// Draft Editor ĐÃ GỘP vào Review & Export (yêu cầu 30/11): sửa nội dung +
// duyệt + export ở cùng 1 trang. Route /draft-editor giữ redirect tương thích.
export const NAV_ITEMS: NavItem[] = [
  { to: "/", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { to: "/research-chat", labelKey: "nav.researchChat", icon: MessageSquareText },
  { to: "/review-export", labelKey: "nav.reviewExport", icon: FileDown },
];
