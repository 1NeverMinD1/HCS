import { z } from "zod";
import { config } from "./config.js";
import { strapi, query, uploadFromUrl } from "./strapi.js";
import { markdownToBlocks } from "./blocks.js";

const LANGS = ["ru", "kk", "en"];

const DRAFT_TYPES = {
  articles: {
    endpoint: "articles",
    uid: "api::article.article",
    categories: "categories",
    image: "desc_img",
    faq: true,
  },
  news: {
    endpoint: "news",
    uid: "api::new.new",
    categories: "header_cats",
    image: "desc_img",
    faq: false,
  },
  blogs: {
    endpoint: "blogs",
    uid: "api::blog.blog",
    categories: "categories",
    image: "back_img",
    faq: false,
  },
};

const TRANSLIT = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ә: "a",
  ғ: "g",
  қ: "k",
  ң: "n",
  ө: "o",
  ұ: "u",
  ү: "u",
  һ: "h",
  і: "i",
};

const MARKDOWN_HELP =
  "Текст в Markdown: ## и ### заголовки, абзацы, списки (- и 1.), > цитата, таблицы через | со строкой | --- |, **жирный**, *курсив*, [текст](https://...), --- разделитель. Вставка существующего скрипта отдельной строкой [[embed:имя_скрипта]], видео отдельной строкой [[video:slug]]. Имена скриптов и slug видео бери из list_taxonomies. HTML и картинки внутри текста не поддерживаются.";

const OG_HELP =
  "OG (превью при репосте в соцсети и мессенджеры): если og не передан, при создании берутся заголовок и описание материала, а OG-картинкой становится обложка. Передавай og, если нужен отдельный, более цепляющий текст для соцсетей.";

const documentIdSchema = z
  .string()
  .regex(/^[a-z0-9]+$/i, "Некорректный documentId");

const langRequired = (description) =>
  z
    .object({
      ru: z.string().min(1),
      kk: z.string().optional(),
      en: z.string().optional(),
    })
    .describe(description);

const langOptional = (description) =>
  z
    .object({
      ru: z.string().optional(),
      kk: z.string().optional(),
      en: z.string().optional(),
    })
    .describe(description);

const faqItems = z.array(
  z.object({
    question: z.string().min(1),
    answer: z.string().min(1).describe("Ответ в Markdown"),
  }),
);

const seoSchema = z
  .object({
    title: langOptional("SEO-заголовок").optional(),
    description: langOptional("SEO-описание").optional(),
    keywords: langOptional("Ключевые слова через запятую").optional(),
  })
  .optional()
  .describe("SEO-поля, необязательно");

const ogSchema = z
  .object({
    title: langOptional("OG-заголовок для соцсетей").optional(),
    description: langOptional("OG-описание для соцсетей").optional(),
  })
  .optional()
  .describe("OG-поля для превью в соцсетях");

const relationIds = (description) =>
  z.array(documentIdSchema).optional().describe(description);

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

function slugify(text) {
  return String(text)
    .toLowerCase()
    .split("")
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^(.{0,80})(-.*)?$/, "$1")
    .replace(/-+$/, "");
}

async function slugTaken(endpoint, slug) {
  const res = await strapi(
    `${endpoint}?${query({ status: "draft", "filters[slug][$eq]": slug, "fields[0]": "slug" })}`,
  );
  return Boolean(res.data?.length);
}

async function uniqueSlug(endpoint, base) {
  const root = base || `material-${Date.now()}`;
  let slug = root;
  for (let n = 2; await slugTaken(endpoint, slug); n++) slug = `${root}-${n}`;
  return slug;
}

function toIso(value) {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Некорректная дата: ${value}`);
  }
  return date.toISOString();
}

function adminLink(uid, documentId) {
  return `${config.adminUrl}/content-manager/collection-types/${uid}/${documentId}`;
}

function draftResult(uid, item, extra = {}) {
  return json({
    status: "draft",
    documentId: item.documentId,
    slug: item.slug,
    adminUrl: adminLink(uid, item.documentId),
    note: "Сохранено как черновик, на сайте не опубликовано. Публикует редактор в админке.",
    ...extra,
  });
}

async function isPublished(endpoint, documentId) {
  try {
    const res = await strapi(
      `${endpoint}/${documentId}?${query({ status: "published", "fields[0]": "slug" })}`,
    );
    return Boolean(res?.data);
  } catch (err) {
    if (String(err.message).startsWith("Strapi 404")) return false;
    throw err;
  }
}

async function findIds(endpoint, field, values, label) {
  const ids = [];
  for (const value of values) {
    const res = await strapi(
      `${endpoint}?${query({ status: "draft", [`filters[${field}][$eq]`]: value, "fields[0]": field })}`,
    );
    if (!res.data?.length) {
      throw new Error(
        `${label} «${value}» не найден. Список есть в list_taxonomies`,
      );
    }
    ids.push(res.data[0].documentId);
  }
  return ids;
}

async function resolveEmbeds(texts) {
  const all = texts.filter(Boolean).join("\n");
  const unique = (regex) => [
    ...new Set([...all.matchAll(regex)].map((m) => m[1].trim())),
  ];
  const scripts = unique(/\[\[embed:\s*([^\]]+?)\s*\]\]/g);
  const videos = unique(/\[\[video:\s*([^\]]+?)\s*\]\]/g);
  return {
    scriptIds: await findIds("scripts", "name", scripts, "Скрипт"),
    videoIds: await findIds("videos", "slug", videos, "Видео"),
  };
}

function faqToBlocks(items) {
  return items.flatMap((item) => [
    {
      type: "heading",
      level: 3,
      children: [{ type: "text", text: item.question.trim() }],
    },
    ...markdownToBlocks(item.answer),
  ]);
}

function seoData(seo) {
  const data = {};
  for (const lang of LANGS) {
    if (seo.title?.[lang]) data[`seo_title_${lang}`] = seo.title[lang];
    if (seo.description?.[lang])
      data[`seo_desc_${lang}`] = seo.description[lang];
    if (seo.keywords?.[lang]) data[`seo_keywords_${lang}`] = seo.keywords[lang];
  }
  return data;
}

function multilang(value) {
  if (!value) return "";
  const parts = LANGS.map((lang) =>
    (value[lang] || "").replace(/\|/g, "/").trim(),
  );
  while (parts.length && !parts[parts.length - 1]) parts.pop();
  return parts.join("|");
}

function ogData(og) {
  const data = {};
  for (const lang of LANGS) {
    if (og.title?.[lang]) data[`og_title_${lang}`] = og.title[lang];
    if (og.description?.[lang]) data[`og_desc_${lang}`] = og.description[lang];
  }
  return data;
}

async function currentOg(endpoint, documentId) {
  const res = await strapi(
    `${endpoint}/${documentId}?${query({ status: "draft", "populate[OG][populate][0]": "og_image" })}`,
  );
  return res.data?.OG || null;
}

async function buildMaterialData(cfg, args, fileName, options = {}) {
  if (args.faq && !cfg.faq) {
    throw new Error("FAQ есть только у статей (articles)");
  }
  if (args.desc?.ru && args.desc.ru.length > 200) {
    throw new Error(`desc.ru длиннее 200 символов (${args.desc.ru.length})`);
  }

  const data = {};
  for (const lang of LANGS) {
    if (args.title?.[lang] !== undefined)
      data[`title_${lang}`] = args.title[lang];
    if (args.desc?.[lang] !== undefined) data[`desc_${lang}`] = args.desc[lang];
    if (args.content?.[lang] !== undefined) {
      data[`content_${lang}`] = markdownToBlocks(args.content[lang]);
    }
    if (args.faq?.[lang]) {
      data[`qanda_${lang === "kk" ? "kz" : lang}`] = faqToBlocks(
        args.faq[lang],
      );
    }
  }

  if (args.tagIds) data.tags = args.tagIds;
  if (args.categoryIds) data[cfg.categories] = args.categoryIds;
  if (args.authorIds) data.authors = args.authorIds;
  if (args.publishDate) data.publishDate = toIso(args.publishDate);
  if (args.seo) data.SEO = seoData(args.seo);

  const embeds = await resolveEmbeds([
    ...Object.values(args.content || {}),
    ...Object.values(args.faq || {})
      .flat()
      .map((item) => item.answer),
  ]);
  if (embeds.scriptIds.length) data.scripts = embeds.scriptIds;
  if (embeds.videoIds.length) data.videos = embeds.videoIds;

  let coverId;
  if (args.coverUrl) {
    coverId = await uploadFromUrl(args.coverUrl, fileName, {
      alternativeText:
        multilang(args.coverAlt) ||
        multilang(args.title) ||
        multilang(options.currentTitle),
      caption: multilang(args.coverCaption),
    });
    data[cfg.image] = coverId;
  }

  const og = options.isCreate
    ? {
        title: { ...args.title, ...args.og?.title },
        description: { ...args.desc, ...args.og?.description },
      }
    : args.og;

  if (og || (coverId && options.existingOg !== undefined)) {
    const existing = options.existingOg || {};
    const kept = {};
    for (const lang of LANGS) {
      for (const key of [`og_title_${lang}`, `og_desc_${lang}`]) {
        if (existing[key]) kept[key] = existing[key];
      }
    }
    data.OG = { ...kept, ...ogData(og || {}) };
    const ogImage = coverId ?? existing.og_image?.id;
    if (ogImage) data.OG.og_image = ogImage;
  }

  return data;
}

const materialFields = {
  tagIds: relationIds("documentId тегов из list_taxonomies"),
  categoryIds: relationIds(
    "documentId категорий (для news — рубрик newsRubrics) из list_taxonomies",
  ),
  authorIds: relationIds("documentId авторов из list_taxonomies"),
  publishDate: z
    .string()
    .optional()
    .describe(
      "Дата публикации ISO, например 2026-12-15T09:00:00+05:00. По умолчанию сейчас",
    ),
  coverUrl: z
    .string()
    .optional()
    .describe("Прямая https-ссылка на картинку обложки"),
  coverAlt: langOptional(
    "Описание обложки (alt) на каждом языке; по умолчанию заголовок",
  ).optional(),
  coverCaption: langOptional(
    "Подпись к обложке на каждом языке, обычно источник фото или ссылка на него",
  ).optional(),
  seo: seoSchema,
  og: ogSchema,
};

export function registerDraftTools(server) {
  server.registerTool(
    "create_draft",
    {
      title: "Создать черновик материала",
      description: `Создаёт ЧЕРНОВИК статьи, новости или блога ЖКХ 24. Ничего не публикует: публикует редактор в админке. Русская версия обязательна, казахская и английская — по возможности. FAQ (вопрос-ответ) только у статей. ${OG_HELP} ${MARKDOWN_HELP}`,
      inputSchema: {
        type: z.enum(["articles", "news", "blogs"]),
        title: langRequired("Заголовок"),
        desc: langRequired("Краткое описание, ru до 200 символов"),
        content: langRequired("Текст в Markdown"),
        faq: z
          .object({
            ru: faqItems.optional(),
            kk: faqItems.optional(),
            en: faqItems.optional(),
          })
          .optional()
          .describe(
            "FAQ для статей: список вопросов и ответов на каждом языке",
          ),
        slug: z
          .string()
          .optional()
          .describe("Латиницей; по умолчанию из title.ru"),
        ...materialFields,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    safe(async (args) => {
      const cfg = DRAFT_TYPES[args.type];
      const slug = await uniqueSlug(
        cfg.endpoint,
        slugify(args.slug || args.title.ru),
      );
      const data = await buildMaterialData(cfg, args, slug, { isCreate: true });
      data.slug = slug;
      data.publishDate ??= toIso();
      data.send_to_tg = false;

      const res = await strapi(`${cfg.endpoint}?status=draft`, {
        method: "POST",
        body: JSON.stringify({ data }),
      });
      return draftResult(cfg.uid, res.data);
    }),
  );

  server.registerTool(
    "update_draft",
    {
      title: "Изменить черновик материала",
      description: `Меняет черновую версию статьи, новости или блога. Передавай только поля, которые нужно изменить: переданное поле заменяется целиком (например, content.ru — весь текст, og — все OG-поля). Если материал уже опубликован, правка сохраняется только в черновой версии и попадёт на сайт после публикации редактором в админке. ${OG_HELP} ${MARKDOWN_HELP}`,
      inputSchema: {
        type: z.enum(["articles", "news", "blogs"]),
        documentId: documentIdSchema,
        title: langOptional("Заголовок").optional(),
        desc: langOptional("Краткое описание").optional(),
        content: langOptional("Текст в Markdown").optional(),
        faq: z
          .object({
            ru: faqItems.optional(),
            kk: faqItems.optional(),
            en: faqItems.optional(),
          })
          .optional(),
        ...materialFields,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    safe(async (args) => {
      const cfg = DRAFT_TYPES[args.type];
      const current = (
        await strapi(
          `${cfg.endpoint}/${args.documentId}?${query({
            status: "draft",
            "fields[0]": "slug",
            "fields[1]": "title_ru",
            "fields[2]": "title_kk",
            "fields[3]": "title_en",
          })}`,
        )
      ).data;
      if (!current) throw new Error("Материал не найден");

      const existingOg =
        args.og || args.coverUrl
          ? await currentOg(cfg.endpoint, args.documentId)
          : undefined;

      const data = await buildMaterialData(cfg, args, current.slug, {
        existingOg,
        currentTitle: {
          ru: current.title_ru,
          kk: current.title_kk,
          en: current.title_en,
        },
      });
      if (Object.keys(data).length === 0) {
        throw new Error("Не передано ни одного поля");
      }

      const published = await isPublished(cfg.endpoint, args.documentId);
      const res = await strapi(
        `${cfg.endpoint}/${args.documentId}?status=draft`,
        { method: "PUT", body: JSON.stringify({ data }) },
      );
      return draftResult(
        cfg.uid,
        res.data,
        published
          ? {
              note: "Материал уже опубликован. Изменения сохранены в черновой версии и появятся на сайте только после того, как редактор нажмёт Publish в админке.",
            }
          : {},
      );
    }),
  );

  server.registerTool(
    "create_video_draft",
    {
      title: "Создать черновик видео",
      description:
        "Создаёт ЧЕРНОВИК видео с YouTube в коллекции видео ЖКХ 24. После создания видео можно вставить в текст материала строкой [[video:slug]]. Чтобы видео показалось на сайте, редактор должен опубликовать и его, и материал.",
      inputSchema: {
        title: langRequired("Название видео"),
        desc: langOptional("Описание").optional(),
        youtube: z.string().describe("Ссылка на YouTube или id ролика"),
        uploadDate: z
          .string()
          .optional()
          .describe("Дата загрузки на YouTube, ISO"),
        isShort: z.boolean().optional(),
        aiGenerated: z.boolean().optional(),
        slug: z.string().optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    safe(async (args) => {
      const match = args.youtube.match(
        /(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/,
      );
      const youtubeId =
        match?.[1] || (/^[\w-]{11}$/.test(args.youtube) ? args.youtube : null);
      if (!youtubeId)
        throw new Error("Не удалось определить id ролика YouTube");

      const slug = await uniqueSlug(
        "videos",
        slugify(args.slug || args.title.ru),
      );
      const data = {
        slug,
        youtube_id: youtubeId,
        upload_date: toIso(args.uploadDate),
        is_short: args.isShort ?? /shorts\//.test(args.youtube),
        ai_generated: args.aiGenerated ?? false,
      };
      for (const lang of LANGS) {
        if (args.title[lang]) data[`title_${lang}`] = args.title[lang];
        if (args.desc?.[lang]) data[`desc_${lang}`] = args.desc[lang];
      }

      const res = await strapi("videos?status=draft", {
        method: "POST",
        body: JSON.stringify({ data }),
      });
      return draftResult("api::video.video", res.data, {
        embed: `[[video:${res.data.slug}]]`,
      });
    }),
  );

  server.registerTool(
    "create_qna_draft",
    {
      title: "Создать черновик «Вопрос-ответ»",
      description:
        "Создаёт ЧЕРНОВИК страницы раздела «Вопрос-ответ» ЖКХ 24. Заголовок — это сам вопрос. Разделы: shortAnswer — короткий ответ, practice — как это работает на практике, law — что говорит закон (со ссылками на статьи). Каждый раздел в Markdown, но без таблиц, разделителей и вставок. OG по умолчанию берётся из вопроса и короткого ответа.",
      inputSchema: {
        title: langRequired("Вопрос"),
        shortAnswer: langOptional("Короткий ответ").optional(),
        practice: langOptional("Практика").optional(),
        law: langOptional("Закон").optional(),
        tagIds: relationIds("documentId тегов"),
        categoryIds: relationIds("documentId категорий"),
        authorIds: relationIds("documentId авторов"),
        publishDate: z
          .string()
          .optional()
          .describe("Дата YYYY-MM-DD, по умолчанию сегодня"),
        seo: seoSchema,
        og: ogSchema,
        slug: z.string().optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    safe(async (args) => {
      const sections = [
        ["shortAnswer", "qand-a.short-answer", "shortanswer_content"],
        ["practice", "qand-a.practice", "practice_content"],
        ["law", "qand-a.law", "law_content"],
      ];

      const content = [];
      for (const [key, component, prefix] of sections) {
        const section = args[key];
        if (!section) continue;
        const item = { __component: component };
        for (const lang of LANGS) {
          if (section[lang]) {
            item[`${prefix}_${lang}`] = markdownToBlocks(section[lang], {
              extended: false,
            });
          }
        }
        content.push(item);
      }
      if (content.length === 0) {
        throw new Error("Нужен хотя бы один раздел ответа");
      }

      const shortDesc = {};
      for (const lang of LANGS) {
        const text = args.shortAnswer?.[lang];
        if (text) {
          shortDesc[lang] = text
            .replace(/[#*>`_\[\]]/g, "")
            .trim()
            .slice(0, 200);
        }
      }

      const slug = await uniqueSlug(
        "q-and-as",
        slugify(args.slug || args.title.ru),
      );
      const data = {
        slug,
        publishDate: toIso(args.publishDate).slice(0, 10),
        Content: content,
        send_to_tg: false,
        OG: ogData({
          title: { ...args.title, ...args.og?.title },
          description: { ...shortDesc, ...args.og?.description },
        }),
      };
      for (const lang of LANGS) {
        if (args.title[lang]) data[`title_${lang}`] = args.title[lang];
      }
      if (args.tagIds) data.tags = args.tagIds;
      if (args.categoryIds) data.categories = args.categoryIds;
      if (args.authorIds) data.authors = args.authorIds;
      if (args.seo) data.SEO = seoData(args.seo);

      const res = await strapi("q-and-as?status=draft", {
        method: "POST",
        body: JSON.stringify({ data }),
      });
      return draftResult("api::q-and-a.q-and-a", res.data);
    }),
  );
}
