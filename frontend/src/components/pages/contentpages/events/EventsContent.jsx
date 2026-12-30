import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Link } from "react-router-dom";
import SideMenu from "../sidemenu/SideMenu";
import SEO from "../../../SEO/SEO.jsx";
import RenderHtml from "../../../renderHtml/RenderHtml.jsx";
import VideoEmbed from "../../../videoEmbed/VideoEmbed.jsx";
import { useLocale } from "../../../../context/LocaleContext.jsx";
import {
  getLangField,
  parseMultilangField,
} from "../../../../utils/getLangField.js";
import { getImageUrl } from "../../../../utils/getImageUrl.js";
import { getResponsiveImage } from "../../../../utils/getResponsiveImage.js";
import { formatLocalizedDate } from "../../../../utils/dateLocale.js";
import { useTranslation } from "../../../../utils/useTranslation.js";
import AuthorsHeader from "../../../authorsHeader/AuthorsHeader.jsx";
import Tags from "../tags/Tags.jsx";
import Breadcrumbs from "../../../breadcrumbs/Breadcrumbs.jsx";
import NotFoundContent from "../../../notFound/NotFoundContent.jsx";
import "./_EventsContent.scss";

const CONTENT_IMAGE_SIZES = "(max-width: 430px) 100vw, 900px";

export const EVENTS_POPULATE_QUERY =
  `populate[OG][populate][og_image][fields][0]=url` +
  `&populate[OG][populate][og_image][fields][1]=formats` +
  `&populate[SEO][fields][0]=seo_title_ru` +
  `&populate[SEO][fields][1]=seo_desc_ru` +
  `&populate[SEO][fields][2]=seo_title_kk` +
  `&populate[SEO][fields][3]=seo_desc_kk` +
  `&populate[SEO][fields][4]=seo_title_en` +
  `&populate[SEO][fields][5]=seo_desc_en` +
  `&populate[SEO][fields][6]=seo_keywords_ru` +
  `&populate[SEO][fields][7]=seo_keywords_kk` +
  `&populate[SEO][fields][8]=seo_keywords_en` +
  `&populate[SEO][populate][seo_image][fields][0]=url` +
  `&populate[SEO][populate][seo_image][fields][1]=formats` +
  `&populate[SEO][populate][seo_image_16x9][fields][0]=url` +
  `&populate[SEO][populate][seo_image_4x3][fields][0]=url` +
  `&populate[SEO][populate][seo_image_1x1][fields][0]=url` +
  `&populate[desc_img][fields][0]=url` +
  `&populate[desc_img][fields][1]=alternativeText` +
  `&populate[desc_img][fields][2]=caption` +
  `&populate[desc_img][fields][3]=formats` +
  `&populate[authors][fields][0]=name_ru` +
  `&populate[authors][fields][1]=name_kk` +
  `&populate[authors][fields][2]=name_en` +
  `&populate[authors][fields][3]=position_ru` +
  `&populate[authors][fields][4]=position_kk` +
  `&populate[authors][fields][5]=position_en` +
  `&populate[authors][fields][6]=slug` +
  `&populate[authors][fields][7]=isReal` +
  `&populate[authors][populate][profile_img][fields][0]=url` +
  `&populate[authors][populate][profile_img][fields][1]=formats` +
  `&populate[categories][fields][0]=name_ru` +
  `&populate[categories][fields][1]=name_kk` +
  `&populate[categories][fields][2]=name_en` +
  `&populate[tags][fields][0]=name_ru` +
  `&populate[tags][fields][1]=name_kk` +
  `&populate[tags][fields][2]=name_en` +
  `&populate[scripts][fields][0]=name` +
  `&populate[scripts][fields][1]=script` +
  `&populate[videos][fields][0]=title_ru` +
  `&populate[videos][fields][1]=title_kk` +
  `&populate[videos][fields][2]=title_en` +
  `&populate[videos][fields][3]=desc_ru` +
  `&populate[videos][fields][4]=desc_kk` +
  `&populate[videos][fields][5]=desc_en` +
  `&populate[videos][fields][6]=youtube_id` +
  `&populate[videos][fields][7]=upload_date` +
  `&populate[videos][fields][8]=is_short` +
  `&populate[videos][fields][9]=ai_generated` +
  `&populate[videos][fields][10]=slug` +
  `&populate[cities][fields][0]=city_ru` +
  `&populate[cities][fields][1]=city_kk` +
  `&populate[cities][fields][2]=city_en`;

function renderBlock(block, i, locale, t, scripts = [], videos = []) {
  const renderChildren = (children = []) =>
    children.map((child, j) => {
      let content = child.text || "";

      if (child.bold) {
        content = <strong>{content}</strong>;
      }

      if (child.italic) {
        content = <em>{content}</em>;
      }

      if (child.underline) {
        content = <u>{content}</u>;
      }

      if (child.strikethrough) {
        content = <s>{content}</s>;
      }

      if (child.code) {
        content = <code>{content}</code>;
      }

      if (child.type === "link") {
        return (
          <a key={j} href={child.url} target="_blank" rel="noopener noreferrer">
            {renderChildren(child.children)}
          </a>
        );
      }

      return <span key={j}>{content}</span>;
    });

  switch (block.type) {
    case "paragraph":
      return <p key={i}>{renderChildren(block.children)}</p>;

    case "heading": {
      const Tag = `h${Math.min(Math.max(block.level || 2, 2), 6)}`;
      return <Tag key={i}>{renderChildren(block.children)}</Tag>;
    }

    case "quote":
      return <blockquote key={i}>{renderChildren(block.children)}</blockquote>;

    case "image": {
      const rawCaption = block.image.caption?.trim();
      const caption = parseMultilangField(rawCaption, locale);
      const isUrl = caption && /^(https?:\/\/|www\.)/i.test(caption);
      const rawAlt = block.image.alternativeText?.trim();
      const alt = parseMultilangField(rawAlt, locale);
      const { src, srcSet } = getResponsiveImage(block.image, "large");

      return (
        <figure key={i} className="richtext-image">
          <img
            loading="lazy"
            decoding="async"
            src={src}
            srcSet={srcSet}
            sizes={CONTENT_IMAGE_SIZES}
            alt={alt || ""}
          />
          {caption && (
            <figcaption className="img_source">
              {t("source")}:{" "}
              {isUrl ? (
                <a
                  href={
                    caption.startsWith("http") ? caption : `https://${caption}`
                  }
                  target="_blank"
                  rel="nofollow noopener"
                >
                  {caption.replace(/^https?:\/\//, "")}
                </a>
              ) : (
                caption
              )}
            </figcaption>
          )}
        </figure>
      );
    }

    case "list": {
      const ListTag = block.format === "ordered" ? "ol" : "ul";

      return (
        <ListTag key={i}>
          {block.children?.map((item, j) => (
            <li key={j}>{renderChildren(item.children)}</li>
          ))}
        </ListTag>
      );
    }

    case "code": {
      const codeword = block.children?.[0]?.text?.trim() || "";
      if (codeword.startsWith("video:")) {
        const videoSlug = codeword.slice(6).trim();
        const video = videos.find((v) => v.slug === videoSlug);
        return video ? (
          <VideoEmbed key={i} video={video} locale={locale} />
        ) : null;
      }
      const matchedScript = scripts.find((s) => s.name?.trim() === codeword);
      const scriptHtml = matchedScript ? matchedScript.script : codeword;
      return <RenderHtml key={i} html={scriptHtml} locale={locale} />;
    }

    case "table": {
      return (
        <table key={i} className="richtext-table">
          <tbody>
            {block.children?.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.children?.map((cell, cIdx) => {
                  const CellTag =
                    cell.type === "table-header-cell" ? "th" : "td";
                  return (
                    <CellTag key={cIdx}>
                      {renderChildren(cell.children)}
                    </CellTag>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    default:
      return null;
  }
}

export function EventView({ item: events, children }) {
  const { locale } = useLocale();
  const { t } = useTranslation();
  const title = getLangField(events, "title", locale);
  const desc = getLangField(events, "desc", locale);
  const content = getLangField(events, "content", locale);
  const place = getLangField(events, "place", locale);
  const category = getLangField(events?.categories?.[0], "name", locale);
  const scripts = events?.scripts || [];
  const videos = events?.videos || [];

  const breadcrumbItems = [
    { name: t("home") || "Главная", url: `/${locale}` },
    { name: t("events") || "События", url: `/${locale}/events` },
    { name: title },
  ];

  const formatDate = (dateStr) => formatLocalizedDate(dateStr, locale);

  const isSameDay = (a, b) =>
    a && b && new Date(a).toDateString() === new Date(b).toDateString();

  const cover = getResponsiveImage(events.desc_img, "large");

  return (
    <div className="eventscontent__layout">
      {children}
      <div className="eventscontent">
        <Link to={`/${locale}/events`} className="back">
          <svg className="arrow_reverse" viewBox="0 0 5 9">
            <path d="M0.419,9.000 L0.003,8.606 L4.164,4.500 L0.003,0.394 L0.419,0.000 L4.997,4.500 L0.419,9.000 Z"></path>
          </svg>
          {t("allEvents")}
        </Link>
        <Breadcrumbs items={breadcrumbItems} />
        {events?.categories?.[0] && (
          <Link
            to={`/${locale}/category/${events.categories[0].documentId}`}
            className="cat"
          >
            {category}
          </Link>
        )}

        {events.authors?.[0] && (
          <div className="authorsHeader">
            <AuthorsHeader
              profileImg={getImageUrl(
                events.authors?.[0]?.profile_img?.formats?.medium?.url ||
                  events.authors?.[0]?.profile_img?.formats?.small?.url ||
                  events.authors?.[0]?.profile_img?.url,
              )}
              author={getLangField(events.authors?.[0], "name", locale)}
              position={getLangField(events.authors?.[0], "position", locale)}
              authorSlug={events.authors?.[0]?.slug}
            />
          </div>
        )}
        <div className="eventscontent__intro">
          <div className="eventscontent__header">
            <h1 className="eventscontent__title">{title}</h1>
            <p className="eventscontent__desc">{desc}</p>
          </div>
          <div className="eventscontent__info-blocks">
            <div className="eventscontent__blocks">
              <div className="eventscontent__block">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
                  <path d="M85.1,18.5H77v-4.5c0-1.9-1.6-3.5-3.5-3.5h-5c-1.9,0-3.5,1.6-3.5,3.5v4.5H35.3v-4.5c0-1.9-1.6-3.5-3.5-3.5h-5  c-1.9,0-3.5,1.6-3.5,3.5v4.5h-8.5c-3.4,0-6.2,2.8-6.2,6.2v55.9c0,3.4,2.8,6.2,6.2,6.2h70.3c3.4,0,6.2-2.8,6.2-6.2V24.7  C91.3,21.3,88.5,18.5,85.1,18.5z M68.7,14.3h4.6v6.1v4.9h-4.6v-4.9V14.3z M27,14.3h4.6v6.1v4.9H27v-4.9V14.3z M14.9,22.2h8.5v3.3  c0,1.9,1.6,3.5,3.5,3.5h5c1.9,0,3.5-1.6,3.5-3.5v-3.3H65v3.3c0,1.9,1.6,3.5,3.5,3.5h5c1.9,0,3.5-1.6,3.5-3.5v-3.3h8.2  c1.4,0,2.5,1.1,2.5,2.5v10H12.4v-10C12.4,23.3,13.5,22.2,14.9,22.2z M85.1,83.1H14.9c-1.4,0-2.5-1.1-2.5-2.5V38.4h75.2v42.2  C87.6,82,86.5,83.1,85.1,83.1z" />
                </svg>
                <div className="info">
                  <p>{t("eventDate")}</p>
                  <p className="text">
                    {formatDate(events.start)}
                    {events.end && !isSameDay(events.start, events.end)
                      ? ` — ${formatDate(events.end)}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="eventscontent__block">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                  <path d="M 12 2 C 6.4889971 2 2 6.4889971 2 12 C 2 17.511003 6.4889971 22 12 22 C 17.511003 22 22 17.511003 22 12 C 22 6.4889971 17.511003 2 12 2 z M 12 4 C 16.430123 4 20 7.5698774 20 12 C 20 16.430123 16.430123 20 12 20 C 7.5698774 20 4 16.430123 4 12 C 4 7.5698774 7.5698774 4 12 4 z M 11 6 L 11 12.414062 L 15.292969 16.707031 L 16.707031 15.292969 L 13 11.585938 L 13 6 L 11 6 z"></path>
                </svg>
                <div className="info">
                  <p>{t("eventTime")}</p>
                  <p className="text">
                    {events.start_time
                      ? events.start_time.slice(0, 5)
                      : t("notSpecified")}
                  </p>
                </div>
              </div>
              <div className="eventscontent__block">
                <svg
                  fill="#000000"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path d="M.221 16.268a15.064 15.064 0 0 0 1.789 1.9C2.008 18.111 2 18.057 2 18a5.029 5.029 0 0 1 3.233-4.678 1 1 0 0 0 .175-1.784A2.968 2.968 0 0 1 4 9a2.988 2.988 0 0 1 5.022-2.2 5.951 5.951 0 0 1 2.022-.715 4.994 4.994 0 1 0-7.913 6.085 7.07 7.07 0 0 0-2.91 4.098z" />
                  <path d="M18.954 20.284a7.051 7.051 0 0 0-3.085-5.114A4.956 4.956 0 0 0 17 12a5 5 0 1 0-8.869 3.17 7.051 7.051 0 0 0-3.085 5.114 14.923 14.923 0 0 0 1.968.849C7.012 21.088 7 21.046 7 21a5.031 5.031 0 0 1 3.233-4.678 1 1 0 0 0 .175-1.785A2.964 2.964 0 0 1 9 12a3 3 0 1 1 6 0 2.964 2.964 0 0 1-1.408 2.537 1 1 0 0 0 .175 1.785A5.031 5.031 0 0 1 17 21c0 .046-.012.088-.013.133a14.919 14.919 0 0 0 1.967-.849z" />
                </svg>
                <div className="info">
                  <p>{t("participantsCount")}</p>
                  <p className="text">
                    {events.amount != null
                      ? events.amount.toLocaleString()
                      : t("notSpecified")}
                  </p>
                </div>
              </div>
              <div className="eventscontent__block eventscontent__block--place">
                <svg
                  fill="#000000"
                  viewBox="0 0 32 32"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g data-name="Layer 12" id="Layer_12">
                    <path d="M16,17a5,5,0,1,0-5-5A5,5,0,0,0,16,17Zm0-8a3,3,0,1,1-3,3A3,3,0,0,1,16,9Z" />
                    <path d="M22.72,20.57C24.89,16.78,26,13.89,26,12A10,10,0,0,0,6,12c0,1.89,1.11,4.78,3.28,8.57C6.33,21.09,2,22.32,2,25c0,3.44,7.26,5,14,5s14-1.56,14-5C30,22.32,25.67,21.09,22.72,20.57ZM16,4a8,8,0,0,1,8,8c0,1.68-1.33,4.81-3.74,8.82-.18.3-.36.6-.55.9,0,.08-.09.15-.13.22l-.45.71a1.74,1.74,0,0,1-.11.18c-.37.58-.74,1.15-1.09,1.67l-.08.12-.45.67-.07.1c-.33.49-.64.94-.91,1.32l-.06.08-.32.46,0,.05,0-.05c-.49-.68-1.14-1.61-1.87-2.7h0c-.35-.54-.73-1.11-1.11-1.71l-.12-.19L12.44,22l-.17-.27-.42-.7-.11-.18h0C9.33,16.81,8,13.68,8,12A8,8,0,0,1,16,4ZM4,25c0-.59,1.88-1.91,6.36-2.59l0,.05.42.67.07.12.46.73,0,0c.32.51.65,1,1,1.48l0,0,.43.64.08.11.35.52.07.1.34.5.05.06L14,28C7.75,27.65,4,26,4,25ZM18,28l.34-.48.05-.08.34-.49.07-.1.34-.5.1-.14.35-.53.1-.15c.31-.46.62-.94.94-1.45l.11-.16.37-.59.16-.26.32-.52.06-.09c4.48.68,6.36,2,6.36,2.59C28,26,24.25,27.65,18,28Z" />
                  </g>
                </svg>
                <div className="info">
                  <p>{t("eventPlace")}</p>
                  <p className="text">{place}</p>
                </div>
              </div>
            </div>
            <a
              href={events?.register_link}
              className="register_top"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("register")}
            </a>
          </div>
        </div>
        <figure className="eventscontent__cover">
          <img
            src={cover.src}
            srcSet={cover.srcSet}
            sizes={CONTENT_IMAGE_SIZES}
            alt={
              parseMultilangField(
                events.desc_img?.alternativeText?.trim(),
                locale,
              ) || title
            }
            className="eventscontent__img"
            decoding="async"
          />
          {parseMultilangField(events.desc_img?.caption?.trim(), locale) && (
            <figcaption className="img_source">
              {t("source")}:{" "}
              {(() => {
                const c = parseMultilangField(
                  events.desc_img?.caption?.trim(),
                  locale,
                );
                const isUrl = /^(https?:\/\/|www\.)/i.test(c);
                return isUrl ? (
                  <a
                    href={c.startsWith("http") ? c : `https://${c}`}
                    target="_blank"
                    rel="nofollow noopener"
                  >
                    {c.replace(/^https?:\/\//, "")}
                  </a>
                ) : (
                  c
                );
              })()}
            </figcaption>
          )}
        </figure>
        <hr />
        <div className="eventscontent__main">
          {content?.map((block, i) =>
            renderBlock(block, i, locale, t, scripts, videos),
          )}
        </div>
        <a
          href={events?.register_link}
          className="register_bottom"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("register")}
        </a>
        <Tags item={events} locale={locale} />
      </div>
      <div className="eventscontent__layout-sidemenu">
        <SideMenu currentId={events.slug} />
      </div>
    </div>
  );
}

export default function EventsContent() {
  const { locale } = useLocale();
  const { slug } = useParams();
  const { t } = useTranslation();
  const [events, setEvents] = useState(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setEvents(null);
    setNotFound(false);

    fetch(
      `https://api.zhkh24.kz/api/events?filters[slug][$eq]=${slug}&${EVENTS_POPULATE_QUERY}`,
    )
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const first = data.data?.[0];
        if (first) setEvents(first);
        else setNotFound(true);
      })
      .catch((err) => console.error("Failed to fetch event:", err));
  }, [slug]);

  if (notFound) return <NotFoundContent />;
  if (!events) return <h2 className="loading wrapper">{t("loading")}</h2>;

  const title = getLangField(events, "title", locale);
  const place = getLangField(events, "place", locale);
  const city = getLangField(events?.cities?.[0], "city", locale);

  const breadcrumbItems = [
    { name: t("home") || "Главная", url: `/${locale}` },
    { name: t("events") || "События", url: `/${locale}/events` },
    { name: title },
  ];

  return (
    <EventView item={events}>
      <SEO
        seo={events.SEO}
        og={events.OG}
        title={title}
        description={getLangField(events, "desc", locale)}
        image={getImageUrl(
          events.OG?.og_image?.formats?.large?.url ||
            events.OG?.og_image?.url ||
            events.desc_img?.formats?.large?.url ||
            events.desc_img?.formats?.medium?.url ||
            events.desc_img?.url,
        )}
        type="event"
        startDate={
          events.start_time
            ? `${events.start}T${events.start_time.slice(0, 8)}+05:00`
            : events.start
        }
        endDate={events.end}
        datePublished={events.publishDate}
        authorName={
          events.authors?.[0] && events.authors[0].isReal !== false
            ? getLangField(events.authors[0], "name", locale)
            : undefined
        }
        authorSlug={
          events.authors?.[0]?.isReal !== false
            ? events.authors?.[0]?.slug
            : undefined
        }
        location={place}
        city={city || undefined}
        price={events.price ?? 0}
        registerLink={events.register_link || undefined}
        translationSourceItem={events}
        translationField="title"
        breadcrumbs={breadcrumbItems}
      />
    </EventView>
  );
}
