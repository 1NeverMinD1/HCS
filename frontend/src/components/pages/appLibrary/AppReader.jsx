import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useLocale } from "../../../context/LocaleContext.jsx";
import { getLangField } from "../../../utils/getLangField.js";
import { getImageUrl } from "../../../utils/getImageUrl.js";
import { formatLocalizedDate } from "../../../utils/dateLocale.js";
import { useTranslation } from "../../../utils/useTranslation.js";
import SEO from "../../SEO/SEO.jsx";
import { renderBlock } from "../contentpages/articles/ArticlesContent.jsx";
import {
  API,
  APP_TEXTS,
  APP_TYPES,
  AppAuthor,
  AppLangSwitch,
} from "./AppLibrary.jsx";
import "./_AppLibrary.scss";

export default function AppReader() {
  const { locale } = useLocale();
  const { type, slug } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const texts = APP_TEXTS[locale] || APP_TEXTS.ru;
  const cfg = APP_TYPES[type];

  const [item, setItem] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!cfg) {
      setStatus("empty");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    fetch(
      `${API}/${cfg.endpoint}?filters[slug][$eq]=${encodeURIComponent(slug)}` +
        `&populate[${cfg.image}][fields][0]=url` +
        `&populate[${cfg.image}][fields][1]=formats` +
        `&populate[authors][fields][0]=name_ru` +
        `&populate[authors][fields][1]=name_kk` +
        `&populate[authors][fields][2]=name_en` +
        `&populate[authors][fields][3]=position_ru` +
        `&populate[authors][fields][4]=position_kk` +
        `&populate[authors][fields][5]=position_en` +
        `&populate[authors][populate][profile_img][fields][0]=url` +
        `&populate[authors][populate][profile_img][fields][1]=formats` +
        `&populate[scripts][fields][0]=name` +
        `&populate[scripts][fields][1]=script` +
        `&populate[videos]=true`,
    )
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const first = data.data?.[0];
        setItem(first || null);
        setStatus(first ? "ready" : "empty");
      })
      .catch(() => {
        if (!cancelled) setStatus("empty");
      });

    return () => {
      cancelled = true;
    };
  }, [cfg, slug]);

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(`/${locale}/app`);
  };

  const header = (
    <header className="applib__top">
      <button type="button" className="applib__back" onClick={goBack}>
        ← {texts.back}
      </button>
      <AppLangSwitch />
    </header>
  );

  if (status !== "ready") {
    return (
      <div className="applib">
        {header}
        <p className="applib__status">
          {status === "loading" ? texts.loading : texts.empty}
        </p>
      </div>
    );
  }

  const title = getLangField(item, "title", locale);
  const desc = getLangField(item, "desc", locale);
  const img = item[cfg.image];
  const cover = getImageUrl(
    img?.formats?.large?.url || img?.formats?.medium?.url || img?.url,
  );
  const content = item[`content_${locale}`] || item.content_ru || [];
  const scripts = item.scripts || [];
  const videos = item.videos || [];

  return (
    <div className="applib">
      <SEO title={title} description={desc} noIndex />
      {header}
      <h1 className="applib__reader-title">{title}</h1>
      <AppAuthor author={item.authors?.[0]} locale={locale} />
      <p className="applib__reader-meta">
        {formatLocalizedDate(item.publishDate, locale)}
      </p>
      {cover && <img className="applib__reader-cover" src={cover} alt="" />}
      {desc && <p className="applib__reader-desc">{desc}</p>}
      <div className="applib__reader-content">
        {content.map((block, i) =>
          renderBlock(block, i, locale, t, scripts, videos),
        )}
      </div>
    </div>
  );
}
