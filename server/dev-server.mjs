/* 本地联调：同一个端口既托管 dist 静态页，又把 /interpret、/search 交给 SCF 处理函数。
   用法：ZHIHU_SECRET=... node server/dev-server.mjs
   打开：http://localhost:8123/lab.html?api=same */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { main_handler } = require("./scf/index.js");

const ROOT = fileURLToPath(new URL("../dist/", import.meta.url));
const PORT = Number(process.env.PORT || 8123);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);

  if (["/interpret", "/search", "/health"].includes(pathname)) {
    const event = {
      httpMethod: req.method,
      path: pathname,
      headers: req.headers,
      requestContext: { sourceIp: req.socket.remoteAddress || "local" },
      body: req.method === "POST" ? await readBody(req) : null,
      isBase64Encoded: false,
    };
    const result = await main_handler(event);
    res.writeHead(result.statusCode, result.headers || {});
    res.end(result.body || "");
    return;
  }

  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const file = normalize(join(ROOT, relative));
  if (!file.startsWith(normalize(ROOT))) {
    res.writeHead(403).end("forbidden");
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
  }
});

server.listen(PORT, () => {
  console.log(`dev server: http://localhost:${PORT}/lab.html?api=same`);
  console.log(`zhihu secret: ${process.env.ZHIHU_SECRET ? "已配置" : "未配置（实时接口会返回 503）"}`);
});
