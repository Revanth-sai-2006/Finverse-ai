"use client";
import { motion, useReducedMotion } from "framer-motion";

/** Re-mounted on every route change: spring-eased rise + fade (transform/opacity only).
 *  No filter / will-change here: either would trap position:fixed modals inside the page. */
export default function Template({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}
