import kafka from "../config/kafka.js";
import { createNotificationService } from "../services/notification.service.js";

const consumer = kafka.consumer({
    groupId: "notification-group",
});

export async function connectConsumer() {
    await consumer.connect();

    console.log("✅ Consumer Connected");

    await consumer.subscribe({
        topic: "messages",
        fromBeginning: false,
    });

    console.log("✅ Subscribed to messages topic");

    await consumer.run({
        eachMessage: async ({ message }) => {
            const data = JSON.parse(message.value.toString());

            console.log("📨 New Event Received");

            console.log("━━━━━━━━━━━━━━━━━━━━");
            console.log("📨 MESSAGE_SENT Event");

            console.log(data);

            await createNotificationService(data);

            console.log("✅ Notifications Created");
            console.log("━━━━━━━━━━━━━━━━━━━━");
        },
    });
}