// Serves dist/ the way GitHub Pages does, including the 404 page.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const dist = path.resolve(
  import.meta.dirname,
  "..",
  process.env.SITE || "dist",
);
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  // URL parsing has already resolved any "..", so this stays inside dist/.
  const file = path.join(
    dist,
    pathname.endsWith("/") ? `${pathname}index.html` : pathname,
  );
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type": types[path.extname(file)] ?? "text/plain",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": types[".html"] });
    response.end(await readFile(path.join(dist, "404.html")));
  }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
