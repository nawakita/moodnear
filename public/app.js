
const socket = io();

const setup = document.getElementById("setup");
const chat = document.getElementById("chat");
const age = document.getElementById("age");
const mood = document.getElementById("mood");
const gender = document.getElementById("gender");
const preference = document.getElementById("preference");
const scope = document.getElementById("scope");

const findBtn = document.getElementById("findBtn");
const statusText = document.getElementById("status");
const messages = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const endBtn = document.getElementById("endBtn");
const imageBtn = document.getElementById("imageBtn");
const imageInput = document.getElementById("imageInput");

let connected = false;
let searching = false;

function showStatus(message) {
  statusText.textContent = message;
}

function addTextMessage(text, mine) {
  const item = document.createElement("div");
  item.className = mine ? "message mine" : "message";
  item.textContent = text;
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
}

function addImageMessage(data, mine) {
  const item = document.createElement("div");
  item.className = mine ? "message mine" : "message";

  const image = document.createElement("img");
  image.src = data;
  image.alt = "Shared image";

  item.appendChild(image);
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
}

function clearChat() {
  messages.replaceChildren();
  messageInput.value = "";
  imageInput.value = "";
  connected = false;
  searching = false;
  chat.classList.add("hidden");
  setup.classList.remove("hidden");
  findBtn.disabled = false;
  findBtn.textContent = "Find Someone";
}

function findPartner(locationData) {
  socket.emit("find-partner", {
    mood: mood.value,
    gender: gender.value,
    preference: preference.value,
    scope: scope.value,
    location: locationData
  });

  searching = true;
  findBtn.disabled = true;
  findBtn.textContent = "Searching...";
  showStatus("Looking for someone...");
}

findBtn.addEventListener("click", () => {
  if (!age.checked) {
    showStatus("You must confirm that you are 18 or older.");
    return;
  }

  if (searching || connected) return;

  if (scope.value === "Nearby") {
    if (!navigator.geolocation) {
      showStatus("Location is not supported by this browser.");
      return;
    }

    showStatus("Getting your location...");

    navigator.geolocation.getCurrentPosition(
      position => {
        findPartner({
          lat: position.coords.latitude,
          lon: position.coords.longitude
        });
      },
      () => {
        showStatus("Location permission is required for Nearby matching.");
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  } else {
    findPartner(null);
  }
});

socket.on("waiting", () => {
  showStatus("Waiting for another person. Please stay here...");
});

socket.on("matched", () => {
  searching = false;
  connected = true;
  findBtn.disabled = false;
  setup.classList.add("hidden");
  chat.classList.remove("hidden");
  messages.replaceChildren();
  addTextMessage("You are now connected. Say hello!", false);
});

function sendMessage() {
  const message = messageInput.value.trim();

  if (!connected || !message) return;

  socket.emit("chat-message", message);
  addTextMessage(message, true);
  messageInput.value = "";
}

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter") sendMessage();
});

socket.on("chat-message", message => {
  if (typeof message === "string") {
    addTextMessage(message, false);
  }
});

imageBtn.addEventListener("click", () => {
  if (connected) imageInput.click();
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  if (!file || !connected) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image.");
    imageInput.value = "";
    return;
  }

  if (file.size > 500000) {
    alert("Please select an image smaller than 500 KB.");
    imageInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    if (!connected) return;

    const data = reader.result;
    socket.emit("chat-image", data);
    addImageMessage(data, true);
    imageInput.value = "";
  };

  reader.readAsDataURL(file);
});

socket.on("chat-image", data => {
  if (typeof data === "string" && connected) {
    addImageMessage(data, false);
  }
});

endBtn.addEventListener("click", () => {
  if (!connected && !searching) return;

  socket.emit("end-chat");
  clearChat();
});

socket.on("chat-ended", () => {
  alert("This chat has ended.");
  clearChat();
});

socket.on("match-error", message => {
  showStatus(message || "Unable to find a match.");
  searching = false;
  findBtn.disabled = false;
  findBtn.textContent = "Find Someone";
});

socket.on("connect_error", () => {
  showStatus("Connection problem. Please refresh and try again.");
  searching = false;
  findBtn.disabled = false;
  findBtn.textContent = "Find Someone";
});

socket.on("disconnect", () => {
  if (connected || searching) {
    alert("Connection lost. Your chat has ended.");
    clearChat();
  }
});
