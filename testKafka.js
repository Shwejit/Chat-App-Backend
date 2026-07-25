import kafka from "./src/config/kafka.js";

async function testKafka() {
    const admin = kafka.admin();

    await admin.connect();

    console.log("✅ Connected to Kafka");

    await admin.disconnect();
}

testKafka();