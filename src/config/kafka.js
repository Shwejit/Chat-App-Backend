import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "chat-backend",
    brokers: ["localhost:9092"],
});

export default kafka;