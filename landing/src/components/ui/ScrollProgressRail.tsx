import { motion, useScroll, useSpring } from "framer-motion";

export function ScrollProgressRail() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: "0% 50%" }}
      className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-[2px] bg-[var(--accent)]"
    />
  );
}
