import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useLocale } from "../../../context/LocaleContext.jsx";
import { getLangField } from "../../../utils/getLangField.js";
import { getImageUrl } from "../../../utils/getImageUrl.js";
import { formatLocalizedDate } from "../../../utils/dateLocale.js";
import SEO from "../../SEO/SEO.jsx";
import logo from "../../../assets/logo.svg";
import "./_AppLibrary.scss";

export const API = "https://api.zhkh24.kz/api";
const PAGE_SIZE = 12;
const LOCALES = ["ru", "kk", "en"];

export const APP_TEXTS = {
  ru: {
    title: "Статьи и блоги ЖКХ 24",
    search: "Поиск по статьям",
    all: "Все",
    articles: "Статьи",
    blogs: "Блоги",
    more: "Показать ещё",
    empty: "Ничего не найдено",
    loading: "Загрузка…",
    back: "Назад",
  },
  kk: {
    title: "ЖКХ 24 мақалалары мен блогтары",
    search: "Мақалалар бойынша іздеу",
    all: "Барлығы",
    articles: "Мақалалар",
    blogs: "Блогтар",
    more: "Тағы көрсету",
    empty: "Ештеңе табылмады",
    loading: "Жүктелуде…",
    back: "Артқа",
  },
  en: {
    title: "ZhKH 24 articles and blogs",
    search: "Search articles",
    all: "All",
    articles: "Articles",
    blogs: "Blogs",
    more: "Show more",
    empty: "Nothing found",
    loading: "Loading…",
    back: "Back",
  },
};

export const APP_TYPES = {
  articles: { endpoint: "articles", image: "desc_img" },
  blogs: { endpoint: "blogs", image: "back_img" },
};

export function AppLangSwitch() {
  const { locale } = useLocale();
  const { pathname, search } = useLocation();

  return (
    <div className="applib__langs">
      {LOCALES.map((code) => (
        <Link
          key={code}
          to={pathname.replace(/^\/(ru|kk|en)/, `/${code}`) + search}
          className={`applib__lang${code === locale ? " applib__lang--active" : ""}`}
        >
          {code.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}

export function AppAuthor({ author, locale }) {
  if (!author) return null;

  const img = author.profile_img;
  const photo = getImageUrl(
    img?.formats?.thumbnail?.url || img?.formats?.small?.url || img?.url,
  );
  const name = getLangField(author, "name", locale);
  const position = getLangField(author, "position", locale);

  return (
    <div className="applib__author">
      {photo ? (
        <img
          className="applib__author-photo"
          src={photo}
          alt=""
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="applib__author-photo applib__author-photo--empty">
          {(name || "?").charAt(0)}
        </span>
      )}
      <div className="applib__author-info">
        <span className="applib__author-name">{name}</span>
        {position && (
          <span className="applib__author-position">{position}</span>
        )}
      </div>
    </div>
  );
}

export default function AppLibrary() {
  const { locale } = useLocale();
  const texts = APP_TEXTS[locale] || APP_TEXTS.ru;
  const [searchParams, setSearchParams] = useSearchParams();

  const type = APP_TYPES[searchParams.get("type")]
    ? searchParams.get("type")
    : "articles";
  const cat = searchParams.get("cat") || "";
  const query = searchParams.get("q") || "";

  const [input, setInput] = useState(query);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const setParam = (key, value) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (input.trim() !== query) setParam("q", input.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    fetch(
      `${API}/categories?fields[0]=name_ru&fields[1]=name_kk&fields[2]=name_en` +
        `&sort=name_ru:asc&pagination[pageSize]=100`,
    )
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((data) => setCategories(data.data || []))
      .catch(() => setCategories([]));
  }, []);

  const fetchPage = async (pageToLoad, signal) => {
    const cfg = APP_TYPES[type];
    const titleField = `title_${locale}`;
    const descField = `desc_${locale}`;
    let url =
      `${API}/${cfg.endpoint}?sort=publishDate:desc` +
      `&pagination[page]=${pageToLoad}&pagination[pageSize]=${PAGE_SIZE}` +
      `&fields[0]=title_ru&fields[1]=title_kk&fields[2]=title_en` +
      `&fields[3]=desc_ru&fields[4]=desc_kk&fields[5]=desc_en` +
      `&fields[6]=slug&fields[7]=publishDate` +
      `&populate[${cfg.image}][fields][0]=url` +
      `&populate[${cfg.image}][fields][1]=formats` +
      (type === "blogs"
        ? `&populate[authors][fields][0]=name_ru&populate[authors][fields][1]=name_kk&populate[authors][fields][2]=name_en` +
          `&populate[authors][fields][3]=position_ru&populate[authors][fields][4]=position_kk&populate[authors][fields][5]=position_en` +
          `&populate[authors][populate][profile_img][fields][0]=url&populate[authors][populate][profile_img][fields][1]=formats`
        : "");

    if (cat) url += `&filters[categories][documentId][$eq]=${cat}`;
    if (locale !== "ru") url += `&filters[${titleField}][$notNull]=true`;
    if (query) {
      const q = encodeURIComponent(query);
      url +=
        `&filters[$or][0][${titleField}][$containsi]=${q}` +
        `&filters[$or][1][${descField}][$containsi]=${q}`;
    }

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      data: data.data || [],
      pageCount: data.meta?.pagination?.pageCount || 1,
    };
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setItems([]);

    fetchPage(1, controller.signal)
      .then(({ data, pageCount }) => {
        setItems(data);
        setPage(1);
        setHasMore(pageCount > 1);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [type, cat, query, locale]);

  const loadMore = () => {
    const nextPage = page + 1;
    setLoading(true);
    fetchPage(nextPage)
      .then(({ data, pageCount }) => {
        setItems((prev) => [...prev, ...data]);
        setPage(nextPage);
        setHasMore(nextPage < pageCount);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const imageField = APP_TYPES[type].image;

  return (
    <div className="applib">
      <SEO title={texts.title} description={texts.title} noIndex />

      <h1 className="visually-hidden">{texts.title}</h1>

      <div className="applib__head">
        <header className="applib__top">
          <img
            src={logo}
            alt="ЖКХ 24"
            className="applib__logo"
            width="452"
            height="103"
          />
          <AppLangSwitch />
        </header>

        <input
          type="search"
          className="applib__search"
          placeholder={texts.search}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </div>

      <div className="applib__tabs">
        {Object.keys(APP_TYPES).map((key) => (
          <button
            key={key}
            type="button"
            className={`applib__tab${key === type ? " applib__tab--active" : ""}`}
            onClick={() => setParam("type", key === "articles" ? "" : key)}
          >
            {texts[key]}
          </button>
        ))}
      </div>

      {categories.length > 0 && (
        <div className="applib__cats">
          <button
            type="button"
            className={`applib__cat${!cat ? " applib__cat--active" : ""}`}
            onClick={() => setParam("cat", "")}
          >
            {texts.all}
          </button>
          {categories.map((category) => (
            <button
              key={category.documentId}
              type="button"
              className={`applib__cat${cat === category.documentId ? " applib__cat--active" : ""}`}
              onClick={() => setParam("cat", category.documentId)}
            >
              {getLangField(category, "name", locale)}
            </button>
          ))}
        </div>
      )}

      <div className="applib__list">
        {items.map((item) => {
          const img = item[imageField];
          const photo = getImageUrl(
            img?.formats?.medium?.url || img?.formats?.small?.url || img?.url,
          );
          const desc = getLangField(item, "desc", locale);
          return (
            <Link
              key={item.id}
              to={`/${locale}/app/${type}/${item.slug}`}
              className="applib__card"
            >
              {photo && (
                <img
                  className="applib__card-img"
                  src={photo}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              )}
              <div className="applib__card-body">
                {type === "blogs" && (
                  <AppAuthor author={item.authors?.[0]} locale={locale} />
                )}
                <p className="applib__card-title">
                  {getLangField(item, "title", locale)}
                </p>
                {desc && <p className="applib__card-desc">{desc}</p>}
                <p className="applib__card-date">
                  {formatLocalizedDate(item.publishDate, locale)}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {loading && <p className="applib__status">{texts.loading}</p>}
      {!loading && items.length === 0 && (
        <p className="applib__status">{texts.empty}</p>
      )}
      {!loading && hasMore && (
        <button type="button" className="applib__more" onClick={loadMore}>
          {texts.more}
        </button>
      )}
    </div>
  );
}
