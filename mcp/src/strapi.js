import { config } from "./config.js";

export async function strapi(pathAndQuery, options = {}) {
  const res = await fetch(`${config.strapiUrl}/api/${pathAndQuery}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.strapiToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!res.ok) {
    const details =
      typeof body === "string" ? body : JSON.stringify(body?.error || body);
    throw new Error(`Strapi ${res.status}: ${details}`);
  }

  return body;
}

export async function uploadFromUrl(url, name, info = {}) {
  let target;
  try {
    target = new URL(url);
  } catch {
    throw new Error("Обложка: некорректная ссылка");
  }
  if (target.protocol !== "https:") {
    throw new Error("Обложка: нужна ссылка https");
  }
  if (
    target.hostname === "localhost" ||
    /^[\d.]+$/.test(target.hostname) ||
    target.hostname.startsWith("[")
  ) {
    throw new Error("Обложка: ссылка на IP-адрес не допускается");
  }

  const res = await fetch(target, { redirect: "error" });
  if (!res.ok) throw new Error(`Обложка: сайт ответил ${res.status}`);
  const type = (res.headers.get("content-type") || "").split(";")[0].trim();
  if (!type.startsWith("image/")) {
    throw new Error("Обложка: ссылка ведёт не на изображение");
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Обложка больше 10 МБ");
  }

  const ext = type.split("/")[1].replace("jpeg", "jpg").replace("+xml", "");
  const form = new FormData();
  form.append(
    "fileInfo",
    JSON.stringify({
      name,
      alternativeText: info.alternativeText || "",
      caption: info.caption || "",
    }),
  );
  form.append("files", new Blob([buffer], { type }), `${name}.${ext}`);

  const upload = await fetch(`${config.strapiUrl}/api/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.strapiToken}` },
    body: form,
  });
  const body = await upload.json().catch(() => null);
  if (!upload.ok) {
    throw new Error(
      `Strapi upload ${upload.status}: ${JSON.stringify(body?.error || body)}`,
    );
  }
  return body[0].id;
}

export function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}
