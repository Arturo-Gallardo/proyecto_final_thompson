const http = require("node:http");
const { handle } = require("./src/http/router");

const host = "127.0.0.1";
const port = Number(process.env.PORT || 3000);

if (require.main === module) {
  http
    .createServer(handle)
    .listen(port, host, () => console.log("Abre http://" + host + ":" + port));
}
module.exports = { handle };
