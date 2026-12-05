"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const AnimatedLink = motion.create(Link);

export function MotionLink({ href, className, label, lift = false, children }: {
  href: string;
  className: string;
  label?: string;
  lift?: boolean;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  return <AnimatedLink href={href} className={className} aria-label={label} tabIndex={0}
    whileHover={!reduceMotion && lift ? { y: -4 } : undefined}
    whileTap={reduceMotion ? undefined : { scale: 0.98 }} transition={{ duration: 0.18 }}>
    {children}
  </AnimatedLink>;
}
