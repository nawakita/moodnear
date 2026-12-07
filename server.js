
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 1e6
});

app.use(express.static("public"));

const waiting = new Map();
const active = new Map();

const moods = [
  "Happy", "Sad", "Romantic",
  "Chill", "Emotional", "Talkative"
];

function compatible(a, b) {
  const genderOK =
    a.preference === "Anyone" ||
    a.preference === b.gender;

  const reverseOK =
    b.preference === "Anyone" ||
    b.preference === a.gender;

  if (!genderOK || !reverseOK) return false;
  if (a.mood !== b.mood) return false;

  if (a.scope === "Nearby" && b.scope === "Nearby") {
    if (
      !a.location || !b.location ||
      distance(a.location, b.location) > 50
    ) return false;
  }

  return true;
}

function distance(a, b) {
  const R = 6371;
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) *
    Math.cos(rad(b.lat)) *
    Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.atan2(
    Math.sqrt(x),
    Math.sqrt(1 - x)
  );
}

function removeFromQueue(id) {
  waiting.delete(id);
}

function endChat(id) {
  const partner = active.get(id);
  active.delete(id);

  if (partner) {
    active.delete(partner);
    io.to(partner).emit("chat-ended");
  }
}

io.on("connection", socket => {
  socket.on("find-partner", data => {
    if (
      !data ||
      !moods.includes(data.mood) ||
      !["Male", "Female", "Other"].includes(data.gender) ||
      !["Male", "Female", "Other", "Anyone"].includes(data.preference) ||
      !["Nearby", "India"].includes(data.scope)
    ) {
      socket.emit("match-error", "Invalid preferences.");
      return;
    }

    if (data.scope === "Nearby") {
      const loc = data.location;
      if (
        !loc ||
        !Number.isFinite(loc.lat) ||
        !Number.isFinite(loc.lon) ||
        Math.abs(loc.lat) > 90 ||
        Math.abs(loc.lon) > 180
      ) {
        socket.emit("match-error", "Nearby matching needs location permission.");
        return;
      }
    }

    removeFromQueue(socket.id);
    endChat(socket.id);

    const user = {
      mood: data.mood,
      gender: data.gender,
      preference: data.preference,
      scope: data.scope,
      location: data.scope === "Nearby" ? data.location : null
    };

    let match = null;

    for (const [id, other] of waiting) {
      if (id !== socket.id && compatible(user, other)) {
        match = id;
        break;
      }
    }

    if (match) {
      waiting.delete(match);
      active.set(socket.id, match);
      active.set(match, socket.id);

      io.to(socket.id).emit("matched");
      io.to(match).emit("matched");
    } else {
      waiting.set(socket.id, user);
      socket.emit("waiting");
    }
  });

  socket.on("chat-message", message => {
    const partner = active.get(socket.id);
    if (!partner || typeof message !== "string") return;
    if (!message.trim() || message.length > 2000) return;

    io.to(partner).emit("chat-message", message);
  });

  socket.on("chat-image", data => {
    const partner = active.get(socket.id);
    if (!partner || typeof data !== "string") return;
    if (!data.startsWith("data:image/")) return;
    if (data.length > 800000) return;

    io.to(partner).emit("chat-image", data);
  });

  socket.on("end-chat", () => {
    removeFromQueue(socket.id);
    endChat(socket.id);
    socket.emit("chat-ended");
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    endChat(socket.id);
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "MoodNear server running" });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log("MoodNear server started on port " + PORT);
});
