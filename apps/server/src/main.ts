// Setup placeholder: a bare /healthz endpoint so `npm start` and the Playwright webServer work
// with the empty skeleton. Replaced by the real entry point in T031.
import { createServer } from "node:http";

const port = Number(process.env["PORT"] ?? "3000");

createServer((request, response) => {
  response.statusCode = request.url === "/healthz" ? 200 : 404;
  response.end();
}).listen(port);
