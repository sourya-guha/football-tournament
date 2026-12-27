import { useEffect, useRef } from "react";

/** Lets a running animation call the newest callback without restarting when the parent re-renders. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
