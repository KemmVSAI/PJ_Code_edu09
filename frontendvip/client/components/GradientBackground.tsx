// Adapted from Animate UI Gradient Background (MIT): https://animate-ui.com/docs/backgrounds/gradient
import {
  ReducedMotionConfig,
  useShouldReduceMotion,
} from "@animate-ui/react/utils/motion";
import { usePageVisible } from "@animate-ui/react/utils/use-page-visible";
import { motion, useInView } from "motion/react";
import { useRef } from "react";

function GradientBackgroundContent({ className }: { className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const pageVisible = usePageVisible();
  const reduceMotion = useShouldReduceMotion();
  const playing = inView && pageVisible && !reduceMotion;

  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      className={className}
      animate={{
        backgroundPosition: playing
          ? ["0% 50%", "100% 50%", "0% 50%"]
          : "0% 50%",
      }}
      transition={
        playing
          ? { duration: 16, ease: "easeInOut", repeat: Infinity }
          : { duration: 0 }
      }
    />
  );
}

export function GradientBackground({ className }: { className: string }) {
  return (
    <ReducedMotionConfig>
      <GradientBackgroundContent className={className} />
    </ReducedMotionConfig>
  );
}
