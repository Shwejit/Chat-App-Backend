import "dotenv/config";

import { connectConsumer } from "./src/consumers/messageConsumer.js";

async function startWorker() {
    try {
        console.log("🚀 Starting Notification Worker...");

        await connectConsumer();

        console.log("✅ Notification Worker Running");

    } catch (error) {

        console.error("Worker Failed:", error);

        process.exit(1);

    }
}

startWorker();