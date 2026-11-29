import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export function useMetaPixel() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window.fbq === "function") {
      window.fbq("track", "PageView");
    }
  }, [pathname]);
}
