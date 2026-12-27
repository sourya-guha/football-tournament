"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const media = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null);

export const prefersReducedMotion = () => media()?.matches ?? false;

const subscribe = (onChange: () => void) => {
  const query = media();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
};

export const usePrefersReducedMotion = () => useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
