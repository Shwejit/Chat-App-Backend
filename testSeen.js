import { io } from "socket.io-client";

const socket = io(
  "http://localhost:3000",
  {
    extraHeaders: {
      authorization:
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjUsImVtYWlsIjoidmFzdUBnbWFpbC5jb20iLCJpYXQiOjE3ODQzNTkzNzcsImV4cCI6MTc4NDM2MDI3N30.jPVGPFGpan0NDQijlQf2wxIhoUEgfdsC4qdp5FoST9Y",
    },
  }
);

socket.on("connect", () => {
  console.log("✅ Connected");

  socket.emit("message-seen", {
    roomId: 5,
  });

  console.log("📩 message-seen emitted");
});

socket.on("disconnect", () => {
  console.log("❌ Disconnected");
});

socket.on("connect_error", (err) => {
  console.log("Connection Error:", err.message);
});