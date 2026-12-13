import express from "express";
import { mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { config } from "./config.js";
import { provider, loginHandler } from "./oauth.js";
import { createServer } from "./tools.js";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

const resourceUrl = `${config.publicUrl}/mcp`;
const resourceMetadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource/mcp`;

app.get(
  [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
  ],
  (req, res) => {
    res.json({
      resource: resourceUrl,
      authorization_servers: [config.publicUrl],
      resource_name: "ЖКХ 24",
    });
  },
);

app.use(
  mcpAuthRouter({
    provider,
    issuerUrl: new URL(config.publicUrl),
    resourceName: "ЖКХ 24",
  }),
);

app.post("/login", express.urlencoded({ extended: false }), loginHandler);

const bearer = requireBearerAuth({ verifier: provider, resourceMetadataUrl });

app.post("/mcp", bearer, express.json({ limit: "10mb" }), async (req, res) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request failed:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
});

app.all("/mcp", (req, res) => {
  res.status(405).set("Allow", "POST").send("Method not allowed");
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.listen(config.port, "127.0.0.1", () => {
  console.log(`ZhKH 24 MCP listening on 127.0.0.1:${config.port}`);
});
