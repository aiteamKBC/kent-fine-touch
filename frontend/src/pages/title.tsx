import { useEffect } from "react";

// The browser tab's title on moves inside the app (Django writes it on a
// full page load).
export function Title({ value }: { value: string }) {
  useEffect(() => {
    document.title = value;
  }, [value]);
  return null;
}
