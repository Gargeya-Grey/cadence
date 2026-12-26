/** Serves the exported files in out/ the way GitHub Pages does, under PUBLISH_UNDER, for the browser tests. */
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";

const under = process.env.PUBLISH_UNDER ?? "";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css",
  ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  let status = 200;
  let file = pathname.startsWith(`${under}/`) ? join("out", decodeURIComponent(pathname.slice(under.length))) : "";
  if (file && existsSync(file) && statSync(file).isDirectory()) {
    if (!pathname.endsWith("/")) {
      response.writeHead(301, { location: `${pathname}/` }).end();
      return;
    }
    file = join(file, "index.html");
  }
  if (!file || !existsSync(file)) {
    status = 404;
    file = "out/404.html";
  }
  response.writeHead(status, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
}).listen(3847);
