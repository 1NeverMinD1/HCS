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

export function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}
