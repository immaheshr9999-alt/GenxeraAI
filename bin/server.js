const { createAppServer, loadDb, PORT } = require("../lib/app.js");

loadDb();
const server = createAppServer();
server.listen(PORT, () => {
  console.log(`S.N.R.S. GENXERAAI portal running at http://localhost:${PORT}`);
});
