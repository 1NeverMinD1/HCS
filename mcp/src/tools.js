import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config, TYPES } from "./config.js";
import { strapi, query } from "./strapi.js";
import { blocksToMarkdown } from "./blocks.js";
import { registerDraftTools } from "./drafts.js";

const typeSchema = z
  .enum(["articles", "news", "blogs", "events"])
  .describe(
    "Тип материала: articles — статьи, news — новости, blogs — блоги, events — события",
  );

const statusSchema = z
  .enum(["published", "draft"])
  .default("published")
  .describe("published — опубликованные, draft — черновики");

function json(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function safe(handler) {
  return async (args) => {
    try {
      return await handler(args);
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: `Ошибка: ${err.message}` }],
      };
    }
  };
}

function siteUrl(type, slug) {
  return `${config.siteUrl}/ru/${TYPES[type].path}/${slug}`;
}

function names(list = []) {
  return list.map((item) => ({
    documentId: item.documentId,
    name: item.name_ru,
  }));
}

export function createServer() {
  const server = new McpServer({ name: "zhkh24", version: "1.0.0" });

  server.registerTool(
    "list_taxonomies",
    {
      title: "Справочники ЖКХ 24",
      description:
        "Возвращает теги, категории (статьи, блоги, события), рубрики новостей и авторов с их documentId, а также скрипты (name для вставки [[embed:name]]) и видео (slug для вставки [[video:slug]]). Используй перед поиском по тегу или перед созданием черновика, чтобы выбрать существующие теги, категории, автора, скрипты и видео.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(async () => {
      const [tags, categories, rubrics, authors, scripts, videos] =
        await Promise.all([
          strapi(
            `tags?${query({ "fields[0]": "name_ru", "pagination[pageSize]": 200 })}`,
          ),
          strapi(
            `categories?${query({ "fields[0]": "name_ru", "pagination[pageSize]": 200 })}`,
          ),
          strapi(
            `header-cats?${query({ "fields[0]": "name_ru", "pagination[pageSize]": 200 })}`,
          ),
          strapi(
            `authors?${query({
              "fields[0]": "name_ru",
              "fields[1]": "position_ru",
              "fields[2]": "slug",
              "fields[3]": "isReal",
              "pagination[pageSize]": 200,
            })}`,
          ),
          strapi(
            `scripts?${query({ "fields[0]": "name", "fields[1]": "script_desc", "pagination[pageSize]": 200 })}`,
          ),
          strapi(
            `videos?${query({
              status: "draft",
              sort: "upload_date:desc",
              "fields[0]": "slug",
              "fields[1]": "title_ru",
              "fields[2]": "is_short",
              "pagination[pageSize]": 100,
            })}`,
          ),
        ]);

      return json({
        tags: names(tags.data),
        categories: names(categories.data),
        newsRubrics: names(rubrics.data),
        authors: (authors.data || []).map((author) => ({
          documentId: author.documentId,
          name: author.name_ru,
          position: author.position_ru,
          slug: author.slug,
          isReal: author.isReal !== false,
        })),
        scripts: (scripts.data || []).map((item) => ({
          name: item.name,
          description: item.script_desc,
        })),
        videos: (videos.data || []).map((item) => ({
          slug: item.slug,
          title: item.title_ru,
          isShort: Boolean(item.is_short),
        })),
      });
    }),
  );

  server.registerTool(
    "search_materials",
    {
      title: "Поиск материалов",
      description:
        "Ищет статьи, новости, блоги или события ЖКХ 24 по тексту в заголовке и описании и/или по тегу. Возвращает список с documentId, slug, заголовком, датой и ссылкой на сайт, отсортированный от новых к старым.",
      inputSchema: {
        type: typeSchema,
        text: z
          .string()
          .optional()
          .describe("Текст для поиска в заголовке и описании (на русском)"),
        tagId: z
          .string()
          .optional()
          .describe("documentId тега из list_taxonomies"),
        status: statusSchema,
        limit: z.number().int().min(1).max(50).default(20),
      },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ type, text, tagId, status, limit }) => {
      const cfg = TYPES[type];
      const params = {
        sort: "publishDate:desc",
        status,
        "pagination[pageSize]": limit,
        "fields[0]": "title_ru",
        "fields[1]": "title_kk",
        "fields[2]": "title_en",
        "fields[3]": "slug",
        "fields[4]": "publishDate",
        "fields[5]": "desc_ru",
      };
      if (text) {
        params["filters[$or][0][title_ru][$containsi]"] = text;
        params["filters[$or][1][desc_ru][$containsi]"] = text;
      }
      if (tagId) params["filters[tags][documentId][$eq]"] = tagId;

      const res = await strapi(`${cfg.endpoint}?${query(params)}`);
      return json({
        total: res.meta?.pagination?.total ?? 0,
        items: (res.data || []).map((item) => ({
          documentId: item.documentId,
          slug: item.slug,
          title: item.title_ru,
          hasKk: Boolean(item.title_kk),
          hasEn: Boolean(item.title_en),
          publishDate: item.publishDate,
          desc: item.desc_ru,
          url: siteUrl(type, item.slug),
        })),
      });
    }),
  );

  server.registerTool(
    "get_material",
    {
      title: "Прочитать материал",
      description:
        "Возвращает материал целиком: заголовки и описания на трёх языках, теги, категории, авторов, текст в Markdown на каждом языке и FAQ (у статей). Укажи slug или documentId.",
      inputSchema: {
        type: typeSchema,
        slug: z.string().optional(),
        documentId: z.string().optional(),
        status: statusSchema,
      },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ type, slug, documentId, status }) => {
      if (!slug && !documentId) throw new Error("Нужен slug или documentId");

      const cfg = TYPES[type];
      const params = {
        status,
        "populate[tags][fields][0]": "name_ru",
        [`populate[${cfg.categories}][fields][0]`]: "name_ru",
        "populate[authors][fields][0]": "name_ru",
        "populate[SEO]": true,
        "populate[OG][populate][0]": "og_image",
        [`populate[${cfg.image}][fields][0]`]: "url",
        [`populate[${cfg.image}][fields][1]`]: "alternativeText",
        [`populate[${cfg.image}][fields][2]`]: "caption",
      };

      let item;
      if (documentId) {
        item = (await strapi(`${cfg.endpoint}/${documentId}?${query(params)}`))
          .data;
      } else {
        params["filters[slug][$eq]"] = slug;
        item = (await strapi(`${cfg.endpoint}?${query(params)}`)).data?.[0];
      }
      if (!item) throw new Error("Материал не найден");

      return json({
        documentId: item.documentId,
        slug: item.slug,
        url: siteUrl(type, item.slug),
        publishDate: item.publishDate,
        updatedAt: item.updatedAt,
        title: { ru: item.title_ru, kk: item.title_kk, en: item.title_en },
        desc: { ru: item.desc_ru, kk: item.desc_kk, en: item.desc_en },
        tags: (item.tags || []).map((tag) => tag.name_ru),
        categories: (item[cfg.categories] || []).map((cat) => cat.name_ru),
        authors: (item.authors || []).map((author) => author.name_ru),
        cover: item[cfg.image]
          ? {
              url: item[cfg.image].url,
              alt: item[cfg.image].alternativeText,
              caption: item[cfg.image].caption,
            }
          : null,
        seo: item.SEO || null,
        og: item.OG
          ? {
              title: {
                ru: item.OG.og_title_ru,
                kk: item.OG.og_title_kk,
                en: item.OG.og_title_en,
              },
              description: {
                ru: item.OG.og_desc_ru,
                kk: item.OG.og_desc_kk,
                en: item.OG.og_desc_en,
              },
              image: item.OG.og_image?.url || null,
            }
          : null,
        content: {
          ru: blocksToMarkdown(item.content_ru),
          kk: blocksToMarkdown(item.content_kk),
          en: blocksToMarkdown(item.content_en),
        },
        ...(type === "articles"
          ? {
              faq: {
                ru: blocksToMarkdown(item.qanda_ru),
                kk: blocksToMarkdown(item.qanda_kz),
                en: blocksToMarkdown(item.qanda_en),
              },
            }
          : {}),
      });
    }),
  );

  registerDraftTools(server);
  return server;
}
