import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { Fragment } from "react";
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
import ReadMore from "../readMore/ReadMore.jsx";
import Breadcrumbs from "../../../breadcrumbs/Breadcrumbs.jsx";
import NotFoundContent from "../../../notFound/NotFoundContent.jsx";
import "./_BlogsContent.scss";

const CONTENT_IMAGE_SIZES = "(max-width: 430px) 100vw, 900px";

export const BLOGS_POPULATE_QUERY =
  `populate[authors][fields][0]=name_ru` +
  `&populate[authors][fields][1]=name_kk` +
  `&populate[authors][fields][2]=name_en` +
  `&populate[authors][fields][3]=position_ru` +
  `&populate[authors][fields][4]=position_kk` +
  `&populate[authors][fields][5]=position_en` +
  `&populate[authors][fields][6]=slug` +
  `&populate[authors][fields][7]=isReal` +
  `&populate[authors][populate][profile_img][fields][0]=url` +
  `&populate[authors][populate][profile_img][fields][1]=formats` +
  `&populate[back_img][fields][0]=url` +
  `&populate[back_img][fields][1]=alternativeText` +
  `&populate[back_img][fields][2]=caption` +
  `&populate[back_img][fields][3]=formats` +
  `&populate[OG][populate][og_image][fields][0]=url` +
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
  `&populate[tags][fields][0]=name_ru` +
  `&populate[tags][fields][1]=name_kk` +
  `&populate[tags][fields][2]=name_en` +
  `&populate[categories][fields][0]=name_ru` +
  `&populate[categories][fields][1]=name_kk` +
  `&populate[categories][fields][2]=name_en` +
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
  `&populate[videos][fields][10]=slug`;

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

function findMidpointIndex(content) {
  if (!content || content.length === 0) return -1;
  if (content.length < 4) return -1;

  const weights = content.map((block) => {
    if (block.type === "paragraph" || block.type === "quote") {
      const text = (block.children || []).map((c) => c.text || "").join("");
      return Math.max(text.length, 20);
    }
    if (block.type === "heading") return 10;
    if (block.type === "image") return 150;
    if (block.type === "list") return 100;
    return 20;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  let idx = content.length - 1;

  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (acc >= total / 2) {
      idx = i;
      break;
    }
  }

  while (
    idx < content.length - 1 &&
    (content[idx].type === "heading" || content[idx].type === "list")
  ) {
    idx++;
  }

  if (idx === 0 && content.length > 1) idx = 1;
  if (idx >= content.length - 1) return -1;

  return idx;
}

export function BlogItem({ item, locale, t, isFirst, registerRef }) {
  const title = getLangField(item, "title", locale);
  const desc = getLangField(item, "desc", locale);
  const content = item?.[`content_${locale}`] || item?.content_ru || [];
  const author = getLangField(item?.authors?.[0], "name", locale);
  const position = getLangField(item?.authors?.[0], "position", locale);
  const category = getLangField(item?.categories?.[0], "name", locale);
  const scripts = item?.scripts || [];
  const videos = item?.videos || [];

  const breadcrumbItems = [
    { name: t("home"), url: `/${locale}` },
    { name: t("blogs"), url: `/${locale}/blogs` },
    { name: title },
  ];

  const midpointIndex = findMidpointIndex(content);

  const cover = getResponsiveImage(item?.back_img, "large");

  const profileImg = getImageUrl(
    item?.authors?.[0]?.profile_img?.formats?.medium?.url ||
      item?.authors?.[0]?.profile_img?.formats?.small?.url ||
      item?.authors?.[0]?.profile_img?.url,
  );

  return (
    <div className="blogscontent" ref={(el) => registerRef(item.id, el)}>
      {isFirst && (
        <Link to={`/${locale}/blogs`} className="back">
          <svg className="arrow_reverse" viewBox="0 0 5 9">
            <path d="M0.419,9.000 L0.003,8.606 L4.164,4.500 L0.003,0.394 L0.419,0.000 L4.997,4.500 L0.419,9.000 Z"></path>
          </svg>
          {t("allBlogs")}
        </Link>
      )}
      <Breadcrumbs items={breadcrumbItems} />
      <div className="blogscontent__header">
        {item?.categories?.[0] && (
          <Link
            to={`/${locale}/category/${item.categories[0].documentId}`}
            className="cat"
          >
            {category}
          </Link>
        )}
        <p className="blogscontent__header-date">
          {formatLocalizedDate(item.publishDate, locale)}
        </p>
      </div>
      {item.authors?.[0] && (
        <div className="authorsHeader">
          <AuthorsHeader
            profileImg={profileImg}
            author={author}
            position={position}
            authorSlug={item?.authors?.[0]?.slug}
          />
        </div>
      )}

      {isFirst ? (
        <h1 className="blogscontent__title">{title}</h1>
      ) : (
        <h2 className="blogscontent__title">{title}</h2>
      )}
      <figure className="blogscontent__cover">
        <img
          src={cover.src}
          srcSet={cover.srcSet}
          sizes={CONTENT_IMAGE_SIZES}
          alt={
            parseMultilangField(
              item.back_img?.alternativeText?.trim(),
              locale,
            ) || title
          }
          className="blogscontent__img"
          fetchPriority={isFirst ? "high" : "auto"}
          decoding="async"
        />
        {parseMultilangField(item.back_img?.caption?.trim(), locale) && (
          <figcaption className="img_source">
            {t("source")}:{" "}
            {(() => {
              const c = parseMultilangField(
                item.back_img?.caption?.trim(),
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
      <div className="blogscontent__main">
        {content?.map((block, i) => {
          const rendered = renderBlock(block, i, locale, t, scripts, videos);

          if (i === midpointIndex) {
            return (
              <Fragment key={`block-wrap-${i}`}>
                {rendered}
                <ReadMore item={item} locale={locale} contentType="blog" />
              </Fragment>
            );
          }

          return rendered;
        })}
        {midpointIndex === -1 && (
          <ReadMore item={item} locale={locale} contentType="blog" />
        )}
      </div>
      <Tags item={item} locale={locale} />
    </div>
  );
}

export default function BlogsContent() {
  const { locale } = useLocale();
  const { slug } = useParams();
  const { t } = useTranslation();
  const [blogsList, setBlogsList] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const loaderRef = useRef(null);
  const itemRefs = useRef(new Map());

  useEffect(() => {
    setBlogsList([]);
    setHasMore(true);
    setActiveId(null);
    itemRefs.current.clear();
    setNotFound(false);

    fetch(
      `https://api.zhkh24.kz/api/blogs?filters[slug][$eq]=${slug}&${BLOGS_POPULATE_QUERY}`,
    )
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const first = data.data?.[0];
        if (!first) {
          setNotFound(true);
          return;
        }
        setBlogsList([first]);
        setActiveId(first.id);
      })
      .catch((err) => console.error("Failed to fetch blog:", err));
  }, [slug]);

  const loadNext = useCallback(async () => {
    if (blogsList.length === 0) return;

    const last = blogsList[blogsList.length - 1];

    const res = await fetch(
      `https://api.zhkh24.kz/api/blogs?sort=publishDate:desc&pagination[pageSize]=1&filters[publishDate][$lt]=${last.publishDate}&${BLOGS_POPULATE_QUERY}`,
    );
    const data = await res.json();
    const next = data.data?.[0];

    if (next) {
      setBlogsList((prev) => [...prev, next]);
    } else {
      setHasMore(false);
    }
  }, [blogsList]);

  useEffect(() => {
    if (!loaderRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore) {
          loadNext();
        }
      },
      { threshold: 0.1, rootMargin: "800px" },
    );

    observer.observe(loaderRef.current);
    return () => observer.disconnect();
  }, [loadNext, hasMore]);

  const registerRef = useCallback((id, el) => {
    if (el) {
      itemRefs.current.set(id, el);
    } else {
      itemRefs.current.delete(id);
    }
  }, []);

  useEffect(() => {
    if (blogsList.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.dataset.blogId;
            setActiveId((prev) =>
              String(prev) === id ? prev : Number(id) || id,
            );
          }
        });
      },
      { threshold: 0, rootMargin: "0px 0px -70% 0px" },
    );

    blogsList.forEach((item) => {
      const el = itemRefs.current.get(item.id);
      if (el) {
        el.dataset.blogId = item.id;
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [blogsList]);

  const activeItem =
    blogsList.find((item) => item.id === activeId) || blogsList[0];

  useEffect(() => {
    if (!activeItem) return;

    const newUrl = `/${locale}/blogs/${activeItem.slug}`;
    if (window.location.pathname !== newUrl) {
      window.history.replaceState(null, "", newUrl);

      if (window.ym) {
        window.ym(110367191, "hit", newUrl);
      }
      if (window.gtag) {
        window.gtag("event", "page_view", {
          page_path: newUrl,
          page_title: getLangField(activeItem, "title", locale),
        });
      }
      if (window.fbq) {
        window.fbq("track", "PageView");
      }
    }
  }, [activeItem, locale]);

  if (notFound) return <NotFoundContent />;

  if (blogsList.length === 0)
    return <h2 className="loading wrapper">{t("loading")}</h2>;

  const activeItemBreadcrumbs = activeItem
    ? [
        { name: t("home"), url: `/${locale}` },
        { name: t("blogs"), url: `/${locale}/blogs` },
        { name: getLangField(activeItem, "title", locale) },
      ]
    : [];

  return (
    <div className="blogscontent__layout">
      <SEO
        seo={activeItem.SEO}
        og={activeItem.OG}
        title={getLangField(activeItem, "title", locale)}
        description={getLangField(activeItem, "desc", locale)}
        image={getImageUrl(
          activeItem.OG?.og_image?.formats?.large?.url ||
            activeItem.OG?.og_image?.url ||
            activeItem.back_img?.formats?.large?.url ||
            activeItem.back_img?.formats?.medium?.url ||
            activeItem.back_img?.url,
        )}
        type="blog"
        datePublished={activeItem.publishDate}
        dateModified={activeItem.updatedAt}
        authorName={
          activeItem.authors?.[0] && activeItem.authors[0].isReal !== false
            ? getLangField(activeItem.authors[0], "name", locale)
            : undefined
        }
        authorSlug={
          activeItem.authors?.[0]?.isReal !== false
            ? activeItem.authors?.[0]?.slug
            : undefined
        }
        translationSourceItem={activeItem}
        translationField="title"
        breadcrumbs={activeItemBreadcrumbs}
      />
      <div className="blogscontent__layout-main">
        {blogsList
          .filter(
            (item, index, arr) =>
              arr.findIndex((i) => i.id === item.id) === index,
          )
          .map((item, index) => (
            <BlogItem
              key={item.id}
              item={item}
              locale={locale}
              t={t}
              isFirst={index === 0}
              registerRef={registerRef}
            />
          ))}

        {hasMore && <div ref={loaderRef} className="blogscontent__loader" />}

        {!hasMore && <p className="blogscontent__end">{t("noMoreBlogs")}</p>}
      </div>
      <div className="blogscontent__layout-sidemenu">
        <SideMenu currentId={activeItem.slug} />
      </div>
    </div>
  );
}
