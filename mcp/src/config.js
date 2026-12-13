import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env variable ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT || 3100),
  publicUrl: required("MCP_PUBLIC_URL").replace(/\/+$/, ""),
  login: required("MCP_LOGIN"),
  password: required("MCP_PASSWORD"),
  strapiUrl: (process.env.STRAPI_URL || "http://127.0.0.1:1337").replace(
    /\/+$/,
    "",
  ),
  strapiToken: required("STRAPI_TOKEN"),
  siteUrl: "https://zhkh24.kz",
  adminUrl: (
    process.env.STRAPI_ADMIN_URL || "https://api.zhkh24.kz/admin"
  ).replace(/\/+$/, ""),
  dataDir: fileURLToPath(new URL("../data/", import.meta.url)),
};

export const TYPES = {
  articles: {
    endpoint: "articles",
    path: "articles",
    categories: "categories",
    image: "desc_img",
  },
  news: {
    endpoint: "news",
    path: "news",
    categories: "header_cats",
    image: "desc_img",
  },
  blogs: {
    endpoint: "blogs",
    path: "blogs",
    categories: "categories",
    image: "back_img",
  },
  events: {
    endpoint: "events",
    path: "events",
    categories: "categories",
    image: "desc_img",
  },
};
