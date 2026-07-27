import {
    connectProducer,
    publishMessageSentEvent,
} from "./src/producers/messageProducer.js";

async function testProducer() {
    try {
        await connectProducer();

        await publishMessageSentEvent({
            id: 1,
            senderId: 10,
            receiverId: 20,
            message: "Hello Kafka!",
        });

        console.log("✅ Event Published Successfully");
    } catch (err) {
        console.error(err);
    }
}

testProducer();