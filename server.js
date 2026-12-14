const { createAppServer, loadDb, PORT, requestHandler } = require("./lib/app.js");

if (require.main === module) {
  loadDb();
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`S.N.R.S. GENXERAAI portal running at http://localhost:${PORT}`);
  });
}

module.exports = requestHandler;
