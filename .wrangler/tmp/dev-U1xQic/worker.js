var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/feed.js
var NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  rsquo: "\u2019",
  lsquo: "\u2018",
  ldquo: "\u201C",
  rdquo: "\u201D"
};
function decodeXml(input = "") {
  return String(input).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}
__name(decodeXml, "decodeXml");
var stripTags = /* @__PURE__ */ __name((value) => decodeXml(value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), "stripTags");
function pick(block, tag) {
  const match = block.match(
    new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i")
  );
  return match ? match[1].trim() : "";
}
__name(pick, "pick");
function pickAttr(block, tag, attr) {
  const match = block.match(
    new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']*)["']`, "i")
  );
  return match ? match[1] : "";
}
__name(pickAttr, "pickAttr");
function squareArtwork(url, size = 500) {
  if (!url) return "";
  return url.replace(
    /-(t\d+x\d+|original|large|badge|crop|mini)\.(jpe?g|png|webp)$/i,
    `-t${size}x${size}.jpg`
  );
}
__name(squareArtwork, "squareArtwork");
function parseDuration(label) {
  const parts = String(label).trim().split(":").map(Number);
  if (!parts.length || parts.some((value) => !Number.isFinite(value))) return 0;
  return parts.reduce((total, value) => total * 60 + value, 0);
}
__name(parseDuration, "parseDuration");
function parseFeed(xml) {
  const channelBlock = (xml.match(/<channel>([\s\S]*?)(?:<item>|<\/channel>)/i) || [])[1] || "";
  const itemBlocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((match) => match[1]);
  const channelImage = squareArtwork(pickAttr(channelBlock, "itunes:image", "href"), 1e3);
  const channel = {
    title: stripTags(pick(channelBlock, "title")) || "IMPACT Radio Show",
    description: stripTags(pick(channelBlock, "description")),
    link: decodeXml(pick(channelBlock, "link")),
    image: channelImage
  };
  const episodes = itemBlocks.map((block) => {
    const title = stripTags(pick(block, "title"));
    const publishedAt = new Date(decodeXml(pick(block, "pubDate")));
    const duration = decodeXml(pick(block, "itunes:duration"));
    return {
      id: decodeXml(pick(block, "guid")) || decodeXml(pick(block, "link")),
      title,
      url: decodeXml(pick(block, "link")),
      publishedAt: Number.isNaN(publishedAt.getTime()) ? null : publishedAt.toISOString(),
      duration,
      durationSeconds: parseDuration(duration),
      artwork: squareArtwork(pickAttr(block, "itunes:image", "href")) || channelImage,
      show: /impact/i.test(title) ? "IMPACT" : "Mix"
    };
  }).filter((episode) => episode.url && episode.title).sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  return { channel, episodes };
}
__name(parseFeed, "parseFeed");

// worker.js
var FEED_URL = "https://feeds.soundcloud.com/users/soundcloud:users:339829584/sounds.rss";
var EPISODES_PATH = "/api/episodes";
var CACHE_SECONDS = 900;
var SESSION_COOKIE = "pablo_admin";
var SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var MAX_COVER_BYTES = 15e5;
var MAX_BODY_CHARS = 3e6;
var ADMIN = {
  username: "pablo",
  mode: "client-pbkdf2",
  salt: "GVSgw/zz3Dx5MY1enSn3yQ==",
  hash: "RuryeTDacUmdVabdYbrtqrxUlF+MSpvarC7FM69dy7c=",
  iterations: 21e4
};
var COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];
var encoder = new TextEncoder();
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}
__name(json, "json");
function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    cookies[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return cookies;
}
__name(parseCookies, "parseCookies");
function bytesFromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
__name(bytesFromBase64, "bytesFromBase64");
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
__name(bytesToBase64, "bytesToBase64");
async function sha256Base64(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bytesToBase64(new Uint8Array(digest));
}
__name(sha256Base64, "sha256Base64");
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
async function verifyCredentials(username, password, key) {
  if (typeof username !== "string" || !username || username.length > 80) {
    return false;
  }
  const usernameOk = constantTimeEqual(username, ADMIN.username) ? 1 : 0;
  if (ADMIN.mode === "client-pbkdf2") {
    if (typeof key !== "string" || !key || key.length > 100) return false;
    let bytes;
    try {
      bytes = bytesFromBase64(key);
    } catch {
      return false;
    }
    if (bytes.length !== 32) return false;
    const digest = await sha256Base64(bytes);
    return Boolean((constantTimeEqual(digest, ADMIN.hash) ? 1 : 0) & usernameOk);
  }
  if (typeof password !== "string" || !password || password.length > 200) {
    return false;
  }
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: bytesFromBase64(ADMIN.salt),
        iterations: ADMIN.iterations,
        hash: "SHA-256"
      },
      material,
      256
    )
  );
  const expected = bytesFromBase64(ADMIN.hash);
  let passwordOk = bits.length === expected.length ? 1 : 0;
  const length = Math.min(bits.length, expected.length);
  for (let i = 0; i < length; i += 1) {
    passwordOk &= bits[i] === expected[i] ? 1 : 0;
  }
  return Boolean(passwordOk & usernameOk);
}
__name(verifyCredentials, "verifyCredentials");
var __auth = { verifyCredentials, sha256Base64, coverBytes, ADMIN };
var schemaPromise = null;
function ensureSchema(env) {
  if (!env.DB) return Promise.reject(new Error("storage_unavailable"));
  if (!schemaPromise) {
    schemaPromise = env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS releases (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        slug TEXT NOT NULL DEFAULT '',
        label TEXT NOT NULL DEFAULT '',
        release_date TEXT NOT NULL DEFAULT '',
        links TEXT NOT NULL DEFAULT '[]',
        cover TEXT,
        cover_type TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS favourites (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        artist TEXT NOT NULL DEFAULT '',
        release_date TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        cover TEXT,
        cover_type TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      )`),
      env.DB.prepare(
        "CREATE INDEX IF NOT EXISTS releases_date_idx ON releases (release_date)"
      )
    ]).catch((error) => {
      schemaPromise = null;
      throw error;
    }).then(async () => {
      for (const column of ["slug", "label"]) {
        try {
          await env.DB.prepare(
            `ALTER TABLE releases ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`
          ).run();
        } catch {
        }
      }
    });
  }
  return schemaPromise;
}
__name(ensureSchema, "ensureSchema");
function publicRelease(row) {
  let links = [];
  try {
    links = JSON.parse(row.links || "[]");
  } catch {
    links = [];
  }
  return {
    id: row.id,
    title: row.title,
    slug: row.slug || "",
    label: row.label || "",
    releaseDate: row.release_date,
    links: Array.isArray(links) ? links : [],
    coverUrl: row.has_cover ? `/api/releases/${row.id}/cover?v=${row.updated_at}` : null,
    updatedAt: row.updated_at
  };
}
__name(publicRelease, "publicRelease");
function publicFavourite(row) {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    releaseDate: row.release_date,
    url: row.url,
    coverUrl: row.has_cover ? `/api/favourites/${row.id}/cover?v=${row.updated_at}` : null,
    updatedAt: row.updated_at
  };
}
__name(publicFavourite, "publicFavourite");
async function listFavourites(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, title, artist, release_date, url, updated_at,
            (cover IS NOT NULL) AS has_cover
     FROM favourites
     ORDER BY created_at ASC
     LIMIT 3`
  ).all();
  return (results || []).map(publicFavourite);
}
__name(listFavourites, "listFavourites");
async function readSession(request, env) {
  const cookies = parseCookies(request.headers.get("cookie") || "");
  const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
  const token = bearer ? bearer[1] : cookies[SESSION_COOKIE];
  if (!token || token.length > 200) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT expires_at FROM sessions WHERE token_hash = ?"
  ).bind(tokenHash).first();
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return { tokenHash };
}
__name(readSession, "readSession");
var loginAttempts = /* @__PURE__ */ new Map();
function clientKey(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "local";
}
__name(clientKey, "clientKey");
function tooManyAttempts(key) {
  const entry = loginAttempts.get(key);
  if (!entry || entry.reset < Date.now()) return false;
  return entry.count >= 6;
}
__name(tooManyAttempts, "tooManyAttempts");
function recordFailure(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.reset < now) {
    loginAttempts.set(key, { count: 1, reset: now + 10 * 60 * 1e3 });
  } else {
    entry.count += 1;
  }
  if (loginAttempts.size > 500) loginAttempts.clear();
}
__name(recordFailure, "recordFailure");
function sameOrigin(request, url) {
  if (request.headers.get("authorization")) return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const host = request.headers.get("host");
  return originHost === host || originHost === url.host;
}
__name(sameOrigin, "sameOrigin");
async function handleLogin(request, env, url) {
  const key = clientKey(request);
  if (tooManyAttempts(key)) {
    return json({ error: "Too many attempts. Try again in a few minutes." }, 429);
  }
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const ok = await verifyCredentials(
    parsed.data.username,
    parsed.data.password,
    parsed.data.key
  );
  if (!ok) {
    recordFailure(key);
    return json({ error: "Invalid username or password." }, 401);
  }
  const token = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
  const expires = Date.now() + SESSION_TTL_MS;
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)"
  ).bind(await sha256Hex(token), expires).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const cookie = `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(
    SESSION_TTL_MS / 1e3
  )}${isLocal ? "" : "; Secure"}`;
  return json({ ok: true, token }, 200, { "set-cookie": cookie });
}
__name(handleLogin, "handleLogin");
async function handleLogout(request, env) {
  const session = await readSession(request, env);
  if (session) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(session.tokenHash).run();
  }
  const cookie = `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
  return json({ ok: true }, 200, { "set-cookie": cookie });
}
__name(handleLogout, "handleLogout");
async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_CHARS) {
    return { error: json({ error: "Upload is too large." }, 413) };
  }
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) {
      return { error: json({ error: "Upload is too large." }, 413) };
    }
    return { data: JSON.parse(raw || "{}") };
  } catch {
    return { error: json({ error: "Invalid request body." }, 400) };
  }
}
__name(readBody, "readBody");
function cleanLinks(input) {
  if (!Array.isArray(input)) return [];
  return input.filter(
    (link) => link && typeof link.url === "string" && /^https?:\/\//i.test(link.url.trim())
  ).slice(0, 12).map((link) => ({
    platform: String(link.platform || "Link").slice(0, 40),
    url: link.url.trim().slice(0, 500)
  }));
}
__name(cleanLinks, "cleanLinks");
function decodeCover(input) {
  if (!input || !input.data) return { data: null, type: null };
  const type = String(input.type || "");
  if (!COVER_TYPES.includes(type)) {
    return { error: "Use a JPEG, PNG or WebP cover." };
  }
  try {
    const base64 = String(input.data).replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    const bytes = bytesFromBase64(base64);
    if (!bytes.length) return { data: null, type: null };
    if (bytes.length > MAX_COVER_BYTES) {
      return { error: "Cover is too large (max 1.5 MB after resizing)." };
    }
    return { data: bytesToBase64(bytes), type };
  } catch {
    return { error: "Cover could not be read." };
  }
}
__name(decodeCover, "decodeCover");
function coverBytes(stored) {
  if (typeof stored === "string") {
    const trimmed = stored.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("[")) {
      try {
        const list = JSON.parse(trimmed);
        return Array.isArray(list) ? Uint8Array.from(list) : null;
      } catch {
        return null;
      }
    }
    try {
      return bytesFromBase64(trimmed);
    } catch {
      return null;
    }
  }
  if (stored instanceof ArrayBuffer) return new Uint8Array(stored);
  if (ArrayBuffer.isView(stored)) {
    return new Uint8Array(stored.buffer, stored.byteOffset, stored.byteLength);
  }
  return null;
}
__name(coverBytes, "coverBytes");
function slugify(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}
__name(slugify, "slugify");
function releasePayload(body) {
  const title = String(body.title || "").trim().slice(0, 120);
  if (!title) return { error: "A title is required." };
  const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(body.releaseDate || "") ? body.releaseDate : "";
  const label = String(body.label || "").trim().slice(0, 120);
  const supplied = (Array.isArray(body.links) ? body.links : []).filter((link) => link && typeof link.url === "string" && link.url.trim()).slice(0, 12);
  const links = cleanLinks(body.links);
  if (links.length < supplied.length) {
    return {
      error: "Links must be full addresses starting with http:// or https://."
    };
  }
  const cover = decodeCover(body.cover);
  if (cover.error) return { error: cover.error };
  const slug = slugify(body.slug || title);
  if (!slug) return { error: "Could not build a page address from this title." };
  return { title, slug, label, releaseDate, links, cover };
}
__name(releasePayload, "releasePayload");
async function listPublicReleases(env) {
  try {
    await ensureSchema(env);
  } catch {
    return json({ releases: [] }, 200, { "cache-control": "no-store" });
  }
  const { results } = await env.DB.prepare(
    `SELECT id, title, slug, label, release_date, links, updated_at,
            (cover IS NOT NULL) AS has_cover
     FROM releases
     ORDER BY release_date DESC, created_at DESC`
  ).all();
  return json(
    { releases: (results || []).map(publicRelease) },
    200,
    { "cache-control": "public, max-age=30" }
  );
}
__name(listPublicReleases, "listPublicReleases");
async function getPublicRelease(env, slug) {
  try {
    await ensureSchema(env);
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  const row = await env.DB.prepare(
    `SELECT id, title, slug, label, release_date, links, updated_at,
            (cover IS NOT NULL) AS has_cover
     FROM releases
     WHERE lower(slug) = lower(?)
     LIMIT 1`
  ).bind(slug).first();
  if (!row) return json({ error: "release_not_found" }, 404);
  return json(
    { release: publicRelease(row) },
    200,
    { "cache-control": "public, max-age=30" }
  );
}
__name(getPublicRelease, "getPublicRelease");
async function listAllReleases(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, title, slug, label, release_date, links, updated_at,
            (cover IS NOT NULL) AS has_cover
     FROM releases
     ORDER BY release_date DESC, created_at DESC`
  ).all();
  return json({ releases: (results || []).map(publicRelease) });
}
__name(listAllReleases, "listAllReleases");
async function serveStoredCover(env, table, id) {
  try {
    await ensureSchema(env);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const row = await env.DB.prepare(
    `SELECT cover, cover_type FROM ${table} WHERE id = ?`
  ).bind(id).first();
  if (!row || !row.cover) return new Response("Not found", { status: 404 });
  const bytes = coverBytes(row.cover);
  if (!bytes || !bytes.length) return new Response("Not found", { status: 404 });
  return new Response(bytes, {
    headers: {
      "content-type": COVER_TYPES.includes(row.cover_type) ? row.cover_type : "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff"
    }
  });
}
__name(serveStoredCover, "serveStoredCover");
function serveCover(env, id) {
  return serveStoredCover(env, "releases", id);
}
__name(serveCover, "serveCover");
function serveFavouriteCover(env, id) {
  return serveStoredCover(env, "favourites", id);
}
__name(serveFavouriteCover, "serveFavouriteCover");
async function createRelease(request, env) {
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const payload = releasePayload(parsed.data);
  if (payload.error) return json({ error: payload.error }, 400);
  const id = crypto.randomUUID();
  const now = Date.now();
  const clash = await env.DB.prepare("SELECT id FROM releases WHERE slug = ?").bind(payload.slug).first();
  if (clash) {
    return json({ error: "That page address is already in use." }, 409);
  }
  await env.DB.prepare(
    `INSERT INTO releases
      (id, title, slug, label, release_date, links, cover, cover_type, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    payload.title,
    payload.slug,
    payload.label,
    payload.releaseDate,
    JSON.stringify(payload.links),
    payload.cover.data,
    payload.cover.type,
    now,
    now
  ).run();
  return json({ ok: true, id, slug: payload.slug }, 201);
}
__name(createRelease, "createRelease");
async function updateRelease(request, env, id) {
  const existing = await env.DB.prepare(
    "SELECT id FROM releases WHERE id = ?"
  ).bind(id).first();
  if (!existing) return json({ error: "Release not found." }, 404);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const payload = releasePayload(parsed.data);
  if (payload.error) return json({ error: payload.error }, 400);
  const now = Date.now();
  const clash = await env.DB.prepare(
    "SELECT id FROM releases WHERE slug = ? AND id != ?"
  ).bind(payload.slug, id).first();
  if (clash) {
    return json({ error: "That page address is already in use." }, 409);
  }
  const fields = [
    "title = ?",
    "slug = ?",
    "label = ?",
    "release_date = ?",
    "links = ?",
    "updated_at = ?"
  ];
  const values = [
    payload.title,
    payload.slug,
    payload.label,
    payload.releaseDate,
    JSON.stringify(payload.links),
    now
  ];
  if (payload.cover.data) {
    fields.push("cover = ?", "cover_type = ?");
    values.push(payload.cover.data, payload.cover.type);
  }
  values.push(id);
  await env.DB.prepare(
    `UPDATE releases SET ${fields.join(", ")} WHERE id = ?`
  ).bind(...values).run();
  return json({ ok: true });
}
__name(updateRelease, "updateRelease");
async function deleteRelease(env, id) {
  await env.DB.prepare("DELETE FROM releases WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
__name(deleteRelease, "deleteRelease");
function favouritePayload(body) {
  const title = String(body.title || "").trim().slice(0, 120);
  if (!title) return { error: "A title is required." };
  const artist = String(body.artist || "").trim().slice(0, 120);
  const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(body.releaseDate || "") ? body.releaseDate : "";
  const url = String(body.url || "").trim().slice(0, 500);
  if (!/^https?:\/\//i.test(url)) {
    return { error: "Add a link starting with http:// or https://." };
  }
  const cover = decodeCover(body.cover);
  if (cover.error) return { error: cover.error };
  return { title, artist, releaseDate, url, cover };
}
__name(favouritePayload, "favouritePayload");
async function listPublicFavourites(env) {
  try {
    await ensureSchema(env);
  } catch {
    return json({ favourites: [] }, 200, { "cache-control": "no-store" });
  }
  return json(
    { favourites: await listFavourites(env) },
    200,
    { "cache-control": "public, max-age=30" }
  );
}
__name(listPublicFavourites, "listPublicFavourites");
async function listAllFavourites(env) {
  return json({ favourites: await listFavourites(env) });
}
__name(listAllFavourites, "listAllFavourites");
async function createFavourite(request, env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM favourites").first();
  if (Number(row && row.n) >= 3) {
    return json({ error: "You can pin three favourites \u2014 remove one first." }, 400);
  }
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const payload = favouritePayload(parsed.data);
  if (payload.error) return json({ error: payload.error }, 400);
  if (!payload.cover.data) return json({ error: "Add a cover image." }, 400);
  const id = crypto.randomUUID();
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO favourites
      (id, title, artist, release_date, url, cover, cover_type, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    payload.title,
    payload.artist,
    payload.releaseDate,
    payload.url,
    payload.cover.data,
    payload.cover.type,
    now,
    now
  ).run();
  return json({ ok: true, id }, 201);
}
__name(createFavourite, "createFavourite");
async function updateFavourite(request, env, id) {
  const existing = await env.DB.prepare("SELECT id FROM favourites WHERE id = ?").bind(id).first();
  if (!existing) return json({ error: "Favourite not found." }, 404);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const payload = favouritePayload(parsed.data);
  if (payload.error) return json({ error: payload.error }, 400);
  const fields = ["title = ?", "artist = ?", "release_date = ?", "url = ?", "updated_at = ?"];
  const values = [
    payload.title,
    payload.artist,
    payload.releaseDate,
    payload.url,
    Date.now()
  ];
  if (payload.cover.data) {
    fields.push("cover = ?", "cover_type = ?");
    values.push(payload.cover.data, payload.cover.type);
  }
  values.push(id);
  await env.DB.prepare(`UPDATE favourites SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
  return json({ ok: true });
}
__name(updateFavourite, "updateFavourite");
async function deleteFavourite(env, id) {
  await env.DB.prepare("DELETE FROM favourites WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
__name(deleteFavourite, "deleteFavourite");
async function handleAdmin(request, env, url) {
  try {
    await ensureSchema(env);
  } catch {
    return json({ error: "Storage is not configured." }, 503);
  }
  const { pathname } = url;
  const method = request.method;
  if (pathname === "/api/admin/session" && method === "GET") {
    const session2 = await readSession(request, env);
    return json({ authenticated: Boolean(session2) });
  }
  if (pathname === "/api/admin/login-params" && method === "GET") {
    return json({
      mode: ADMIN.mode,
      salt: ADMIN.mode === "client-pbkdf2" ? ADMIN.salt : null,
      iterations: ADMIN.mode === "client-pbkdf2" ? ADMIN.iterations : null
    });
  }
  if (pathname === "/api/admin/login" && method === "POST") {
    return handleLogin(request, env, url);
  }
  if (pathname === "/api/admin/logout" && method === "POST") {
    return handleLogout(request, env);
  }
  if (method !== "GET" && !sameOrigin(request, url)) {
    return json({ error: "Forbidden." }, 403);
  }
  const session = await readSession(request, env);
  if (!session) return json({ error: "Unauthorized." }, 401);
  if (pathname === "/api/admin/releases") {
    if (method === "GET") return listAllReleases(env);
    if (method === "POST") return createRelease(request, env);
  }
  const match = pathname.match(/^\/api\/admin\/releases\/([\w-]+)$/);
  if (match) {
    if (method === "PUT") return updateRelease(request, env, match[1]);
    if (method === "DELETE") return deleteRelease(env, match[1]);
  }
  if (pathname === "/api/admin/favourites") {
    if (method === "GET") return listAllFavourites(env);
    if (method === "POST") return createFavourite(request, env);
  }
  const favouriteMatch = pathname.match(/^\/api\/admin\/favourites\/([\w-]+)$/);
  if (favouriteMatch) {
    if (method === "PUT") return updateFavourite(request, env, favouriteMatch[1]);
    if (method === "DELETE") return deleteFavourite(env, favouriteMatch[1]);
  }
  return json({ error: "Not found." }, 404);
}
__name(handleAdmin, "handleAdmin");
function episodesJson(body, status = 200, headers = {}) {
  return json(body, status, headers);
}
__name(episodesJson, "episodesJson");
async function loadEpisodes(ctx, request) {
  const cache = typeof caches !== "undefined" ? caches.default : void 0;
  const cacheKey = new Request(new URL(EPISODES_PATH, request.url).toString(), {
    method: "GET"
  });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  let upstream;
  try {
    upstream = await fetch(FEED_URL, {
      headers: {
        "user-agent": "PABLO-site/1.0",
        accept: "application/rss+xml, application/xml;q=0.9, */*;q=0.8"
      },
      cf: { cacheEverything: true, cacheTtl: CACHE_SECONDS }
    });
  } catch {
    return episodesJson({ error: "feed_unreachable" }, 502);
  }
  if (!upstream.ok) {
    return episodesJson({ error: "feed_error", status: upstream.status }, 502);
  }
  const feed = parseFeed(await upstream.text());
  const response = episodesJson(
    { ...feed, fetchedAt: (/* @__PURE__ */ new Date()).toISOString(), source: FEED_URL },
    200,
    {
      "cache-control": `public, max-age=300, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`
    }
  );
  if (cache && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return response;
}
__name(loadEpisodes, "loadEpisodes");
var worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === EPISODES_PATH) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, {
          allow: "GET, HEAD"
        });
      }
      return loadEpisodes(ctx, request);
    }
    if (pathname === "/api/releases" && request.method === "GET") {
      return listPublicReleases(env);
    }
    const apiReleaseMatch = pathname.match(/^\/api\/releases\/slug\/([\w-]+)$/);
    if (apiReleaseMatch && request.method === "GET") {
      return getPublicRelease(env, apiReleaseMatch[1]);
    }
    const pageMatch = pathname.match(/^\/release\/([a-z0-9-]+)\/?$/i);
    if (pageMatch && (request.method === "GET" || request.method === "HEAD")) {
      const asset = await env.ASSETS.fetch(
        new Request(new URL("/release.html", url), {
          method: "GET",
          redirect: "manual"
        })
      );
      const html = asset.status >= 300 && asset.status < 400 ? await env.ASSETS.fetch(
        new Request(new URL(asset.headers.get("location") || "/release.html", url), {
          method: "GET"
        })
      ) : asset;
      return new Response(html.body, {
        status: 200,
        headers: {
          "content-type": html.headers.get("content-type") || "text/html; charset=utf-8",
          "cache-control": "no-cache"
        }
      });
    }
    const coverMatch = pathname.match(/^\/api\/releases\/([\w-]+)\/cover$/);
    if (coverMatch && request.method === "GET") {
      return serveCover(env, coverMatch[1]);
    }
    if (pathname === "/api/favourites" && request.method === "GET") {
      return listPublicFavourites(env);
    }
    const favouriteCover = pathname.match(/^\/api\/favourites\/([\w-]+)\/cover$/);
    if (favouriteCover && request.method === "GET") {
      return serveFavouriteCover(env, favouriteCover[1]);
    }
    if (pathname.startsWith("/api/admin/")) {
      return handleAdmin(request, env, url);
    }
    return env.ASSETS.fetch(request);
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-jaDMsd/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-jaDMsd/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  __auth,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
