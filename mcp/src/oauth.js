import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  InvalidGrantError,
  InvalidTokenError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { config } from "./config.js";

const ACCESS_TTL = 24 * 60 * 60 * 1000;
const REFRESH_TTL = 30 * 24 * 60 * 60 * 1000;
const CODE_TTL = 5 * 60 * 1000;
const LOGIN_TTL = 10 * 60 * 1000;
const MAX_FAILS = 10;
const LOCK_TIME = 15 * 60 * 1000;

const storeFile = path.join(config.dataDir, "oauth.json");
const state = loadState();
const codes = new Map();
const pendingLogins = new Map();
const failedLogins = new Map();

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(storeFile, "utf-8"));
  } catch {
    return { clients: {}, accessTokens: {}, refreshTokens: {} };
  }
}

function saveState() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${storeFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, storeFile);
}

function randomToken(bytes) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function hash(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function safeEqual(a, b) {
  return crypto.timingSafeEqual(
    Buffer.from(hash(a), "hex"),
    Buffer.from(hash(b), "hex"),
  );
}

function cleanup() {
  const now = Date.now();
  for (const store of [state.accessTokens, state.refreshTokens]) {
    for (const [key, entry] of Object.entries(store)) {
      if (entry.expiresAt < now) delete store[key];
    }
  }
  for (const [key, entry] of codes)
    if (entry.expiresAt < now) codes.delete(key);
  for (const [key, entry] of pendingLogins) {
    if (entry.expiresAt < now) pendingLogins.delete(key);
  }
}

function issueTokens(clientId, resource) {
  const accessToken = randomToken(32);
  const refreshToken = randomToken(32);
  const now = Date.now();

  state.accessTokens[hash(accessToken)] = {
    clientId,
    resource,
    expiresAt: now + ACCESS_TTL,
  };
  state.refreshTokens[hash(refreshToken)] = {
    clientId,
    resource,
    expiresAt: now + REFRESH_TTL,
  };
  cleanup();
  saveState();

  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: ACCESS_TTL / 1000,
    refresh_token: refreshToken,
  };
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function page(body) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>ЖКХ 24 — вход для Claude</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f6f8; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  form, .box { width: 100%; max-width: 360px; padding: 28px; border-radius: 16px; background: #fff; box-shadow: 0 8px 24px rgba(0,0,0,.08); box-sizing: border-box; }
  h1 { margin: 0 0 6px; font-size: 20px; }
  p { margin: 0 0 18px; color: #666; font-size: 14px; }
  label { display: block; margin: 12px 0 6px; font-size: 14px; }
  input { width: 100%; padding: 10px 12px; border: 1px solid #ccc; border-radius: 10px; font-size: 15px; box-sizing: border-box; }
  button { width: 100%; margin-top: 20px; padding: 12px; border: 0; border-radius: 10px; background: #003cff; color: #fff; font-size: 15px; cursor: pointer; }
  .error { margin: 12px 0 0; color: #c00; font-size: 14px; }
</style>
</head>
<body>${body}</body>
</html>`;
}

function loginPage(requestId, error) {
  return page(`<form method="post" action="/login">
  <h1>ЖКХ 24</h1>
  <p>Вход для подключения Claude</p>
  <input type="hidden" name="request_id" value="${escapeHtml(requestId)}">
  <label for="login">Логин</label>
  <input id="login" name="login" autocomplete="username" required>
  <label for="password">Пароль</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required>
  ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}
  <button type="submit">Войти</button>
</form>`);
}

export const provider = {
  clientsStore: {
    async getClient(clientId) {
      return state.clients[clientId];
    },
    async registerClient(client) {
      state.clients[client.client_id] = client;
      saveState();
      return client;
    },
  },

  async authorize(client, params, res) {
    cleanup();
    const requestId = randomToken(16);
    pendingLogins.set(requestId, {
      clientId: client.client_id,
      params,
      expiresAt: Date.now() + LOGIN_TTL,
    });
    res.status(200).type("html").send(loginPage(requestId, ""));
  },

  async challengeForAuthorizationCode(client, authorizationCode) {
    const entry = codes.get(authorizationCode);
    if (!entry || entry.clientId !== client.client_id) {
      throw new InvalidGrantError("Invalid authorization code");
    }
    return entry.codeChallenge;
  },

  async exchangeAuthorizationCode(
    client,
    authorizationCode,
    _codeVerifier,
    redirectUri,
  ) {
    const entry = codes.get(authorizationCode);
    if (
      !entry ||
      entry.clientId !== client.client_id ||
      entry.expiresAt < Date.now()
    ) {
      throw new InvalidGrantError("Invalid authorization code");
    }
    if (redirectUri && redirectUri !== entry.redirectUri) {
      throw new InvalidGrantError("redirect_uri mismatch");
    }
    codes.delete(authorizationCode);
    return issueTokens(client.client_id, entry.resource);
  },

  async exchangeRefreshToken(client, refreshToken) {
    const key = hash(refreshToken);
    const entry = state.refreshTokens[key];
    if (
      !entry ||
      entry.clientId !== client.client_id ||
      entry.expiresAt < Date.now()
    ) {
      throw new InvalidGrantError("Invalid refresh token");
    }
    delete state.refreshTokens[key];
    return issueTokens(client.client_id, entry.resource);
  },

  async verifyAccessToken(token) {
    const entry = state.accessTokens[hash(token)];
    if (!entry || entry.expiresAt < Date.now()) {
      throw new InvalidTokenError("Invalid or expired token");
    }
    return {
      token,
      clientId: entry.clientId,
      scopes: [],
      expiresAt: Math.floor(entry.expiresAt / 1000),
      ...(entry.resource ? { resource: new URL(entry.resource) } : {}),
    };
  },
};

export function loginHandler(req, res) {
  cleanup();
  const ip = req.ip;
  const fails = failedLogins.get(ip);
  if (fails && fails.count >= MAX_FAILS && fails.until > Date.now()) {
    return res
      .status(429)
      .type("html")
      .send(
        page(
          `<div class="box"><h1>Слишком много попыток</h1><p>Попробуйте через 15 минут.</p></div>`,
        ),
      );
  }

  const { request_id: requestId, login, password } = req.body || {};
  const pending = pendingLogins.get(requestId);
  if (!pending || pending.expiresAt < Date.now()) {
    return res
      .status(400)
      .type("html")
      .send(
        page(
          `<div class="box"><h1>Сессия входа устарела</h1><p>Начните подключение в Claude заново.</p></div>`,
        ),
      );
  }

  if (
    !safeEqual(login || "", config.login) ||
    !safeEqual(password || "", config.password)
  ) {
    const current = failedLogins.get(ip) || { count: 0, until: 0 };
    failedLogins.set(ip, {
      count: current.count + 1,
      until: Date.now() + LOCK_TIME,
    });
    return res
      .status(401)
      .type("html")
      .send(loginPage(requestId, "Неверный логин или пароль"));
  }

  failedLogins.delete(ip);
  pendingLogins.delete(requestId);

  const code = randomToken(24);
  codes.set(code, {
    clientId: pending.clientId,
    codeChallenge: pending.params.codeChallenge,
    redirectUri: pending.params.redirectUri,
    resource: pending.params.resource?.href,
    expiresAt: Date.now() + CODE_TTL,
  });

  const target = new URL(pending.params.redirectUri);
  target.searchParams.set("code", code);
  if (pending.params.state)
    target.searchParams.set("state", pending.params.state);
  res.redirect(302, target.href);
}
