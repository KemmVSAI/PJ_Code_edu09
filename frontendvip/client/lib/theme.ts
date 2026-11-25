/**
 * Theme — Light/Dark bằng CSS variables trong global.css + class "dark" trên <html>.
 *
 * Chọn next-themes (đã có sẵn trong deps — shadcn pattern):
 * - persist localStorage + prefers-color-scheme tự động;
 * - chống flash bằng script blocking trước khi render (suppressHydrationWarning).
 * - Toaster (sonner) đọc theme từ useTheme().
 * Trong khi đó i18n tự viết (translate module + provider), vì text xuất hiện
 * cả trong hooks/services chạy ngoài React context.
 */
export { ThemeProvider, useTheme } from "next-themes";
