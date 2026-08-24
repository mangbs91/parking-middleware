import { config } from "./config.js";
import { app } from "./app.js";
import { startAutoValidator } from "./autoValidator.js";
import { compactStore } from "./store.js";

await compactStore();

const server = app.listen(config.port, () => {
  console.log(`Parking middleware listening on http://localhost:${config.port}`);
  startAutoValidator();
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${config.port} is already in use. Change PORT in .env, for example PORT=3001.`);
    process.exit(1);
  }

  throw error;
});
