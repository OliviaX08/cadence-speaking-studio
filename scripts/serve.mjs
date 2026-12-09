import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.PORT || 4173);
const mime = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end(); return; }
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const relative = path.endsWith("/") ? path + "index.html" : path;
    const filename = resolve(root, "." + relative);
    if (!filename.startsWith(resolve(root) + sep)) { res.writeHead(403).end(); return; }
    const bytes = await readFile(filename);
    res.writeHead(200, {"Content-Type": mime[extname(filename)] || "application/octet-stream"});
    res.end(req.method === "HEAD" ? undefined : bytes);
  } catch { res.writeHead(404).end("File not found"); }
}).listen(port, "127.0.0.1", () => console.log("Cadence is ready at http://127.0.0.1:" + port + "/"));
