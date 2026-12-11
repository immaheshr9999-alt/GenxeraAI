/**
 * Vercel Serverless Function entrypoint forwarding /api/* requests to lib/app.js
 */
const { requestHandler } = require("../lib/app.js");

module.exports = async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const rewrittenPath = urlObj.searchParams.get("__path");
    if (rewrittenPath) {
      urlObj.searchParams.delete("__path");
      const qs = urlObj.searchParams.toString();
      req.url = qs ? `${rewrittenPath}?${qs}` : rewrittenPath;
    }
    await requestHandler(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: err.message || "Internal server error" }));
  }
};

