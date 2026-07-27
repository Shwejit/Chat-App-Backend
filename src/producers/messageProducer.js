import kafka from "../config/kafka.js";

const producer = kafka.producer();

export async function connectProducer() {
    await producer.connect();
    console.log("✅ Kafka Producer Connected");
}

export async function publishMessageSentEvent(message) {
    await producer.send({
        topic: "messages",
        messages: [
            {
                value: JSON.stringify(message),
            },
        ],
    });

    console.log("📨 MESSAGE_SENT Event Published");
}