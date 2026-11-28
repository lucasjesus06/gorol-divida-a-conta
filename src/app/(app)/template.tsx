import { ScreenEnter } from "@/components/motion/ScreenEnter";

/** Remounted on every navigation, so each screen of the app arrives with the same entrance. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <ScreenEnter>{children}</ScreenEnter>;
}
