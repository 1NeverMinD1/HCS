import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

const isBot = () =>
  typeof navigator === "undefined" ||
  navigator.webdriver ||
  /HeadlessChrome|Prerender|bot|crawl|spider|Lighthouse/i.test(
    navigator.userAgent,
  );

export default function LiveInternetCounter() {
  const location = useLocation();
  const [src, setSrc] = useState("");
  const prevUrl = useRef(document.referrer);

  useEffect(() => {
    if (isBot()) return;

    const timer = setTimeout(() => {
      const s = window.screen;
      const url = document.URL;
      setSrc(
        "https://counter.yadro.ru/hit?t26.6;r" +
          escape(prevUrl.current) +
          ";s" +
          s.width +
          "*" +
          s.height +
          "*" +
          (s.colorDepth || s.pixelDepth) +
          ";u" +
          escape(url) +
          ";h" +
          escape(document.title.substring(0, 150)) +
          ";" +
          Math.random(),
      );
      prevUrl.current = url;
    }, 300);

    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return (
    <a
      href="https://www.liveinternet.ru/click"
      target="_blank"
      rel="noopener nofollow"
      className="li-counter"
      style={{ display: "inline-block", width: 88, height: 31 }}
    >
      {src && (
        <img
          src={src}
          width="88"
          height="31"
          alt=""
          title="LiveInternet"
          style={{ border: 0 }}
        />
      )}
    </a>
  );
}
