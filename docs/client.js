// ===================== Firebase Init =====================
const firebaseConfig = {
  apiKey: "AIzaSyBbmalcfOIeqhDp5Iq6LtlRrSTKBRESau4",
  authDomain: "chatroom-59e34.firebaseapp.com",
  databaseURL: "https://chatroom-59e34-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "chatroom-59e34",
  storageBucket: "chatroom-59e34.firebasestorage.app",
  messagingSenderId: "617997038847",
  appId: "1:617997038847:web:4cd2f0e8b2c7582bf008ca",
};

// ============================================================
// ADMIN PASSWORD SETUP
// 1. Pick a password you alone know.
// 2. Open the browser console (F12) and run:
//      crypto.subtle.digest("SHA-256", new TextEncoder().encode("你的密码"))
//        .then(h => console.log(Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2,"0")).join("")))
// 3. Replace ADMIN_HASH below with the printed hex string.
// ============================================================
const ADMIN_HASH = "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918"; // default: admin

const loginBtn = document.getElementById("login-btn");
const loginError = document.getElementById("login-error");

let db;
try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.database();
  loginBtn.disabled = false;
  loginBtn.textContent = "进入聊天室";
} catch (err) {
  loginError.textContent = "初始化失败：" + err.message;
  loginError.style.display = "block";
  loginBtn.textContent = "无法连接";
}

// ===================== DOM Refs =====================
const loginView = document.getElementById("login-view");
const chatView = document.getElementById("chat-view");
const loginForm = document.getElementById("login-form");
const nameInput = document.getElementById("name-input");
const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const messagesEl = document.getElementById("messages");
const userListEl = document.getElementById("user-list");
const onlineCountEl = document.getElementById("online-count");
const myNameEl = document.getElementById("my-name");
const myDotEl = document.getElementById("my-dot");
const typingEl = document.getElementById("typing-indicator");
const sidebarToggle = document.getElementById("sidebar-toggle");
const sidebar = document.getElementById("sidebar");
const clearBtn = document.getElementById("clear-btn");

// ===================== State =====================
const myId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let myName = "";
let myColor = "";
let myUserRef = null;
let myTypingRef = null;
const MAX_MESSAGES = 300;
const TRIM_TO = 200;
const COLORS = [
  "#e06c75", "#d19a66", "#e5c07b", "#98c379",
  "#56b6c2", "#61afef", "#c678dd", "#be5046",
  "#7ec8e3", "#f3a683", "#778beb", "#e77f67",
];

function pickColor(existingColors) {
  const used = new Set(existingColors);
  const available = COLORS.filter(function(c) { return !used.has(c); });
  return available.length > 0
    ? available[Math.floor(Math.random() * available.length)]
    : COLORS[Math.floor(Math.random() * COLORS.length)];
}

// ===================== Login (with nickname memory) =====================
// Pre-fill saved nickname from last visit
var savedName = localStorage.getItem("chatroom_nickname");
if (savedName) {
  nameInput.value = savedName;
  nameInput.select();
}

loginForm.addEventListener("submit", function(e) {
  e.preventDefault();
  if (!db) return;

  var name = nameInput.value.trim();
  if (!name) return;

  // Remember nickname for next time
  localStorage.setItem("chatroom_nickname", name);

  myName = name;
  loginView.classList.add("hidden");
  chatView.classList.remove("hidden");
  myNameEl.textContent = name;
  messageInput.focus();

  joinChat();
});

// ===================== Join =====================
function joinChat() {
  db.ref("users").once("value", function(snapshot) {
    var existingColors = [];
    snapshot.forEach(function(child) {
      existingColors.push(child.val().color);
    });
    myColor = pickColor(existingColors);
    myDotEl.style.background = myColor;

    myUserRef = db.ref("users/" + myId);
    myUserRef.set({
      name: myName,
      color: myColor,
      joinedAt: firebase.database.ServerValue.TIMESTAMP,
    });

    myUserRef.onDisconnect().remove();

    myTypingRef = db.ref("typing/" + myId);
    myTypingRef.onDisconnect().remove();
  });

  db.ref("messages").limitToLast(100).on("child_added", function(snapshot) {
    var msg = snapshot.val();
    msg.id = snapshot.key;
    renderMessage(msg);
    scrollToBottom();
  });

  db.ref("users").on("value", function(snapshot) {
    var users = [];
    snapshot.forEach(function(child) {
      users.push({ id: child.key, name: child.val().name, color: child.val().color });
    });
    renderUserList(users);
    onlineCountEl.textContent = users.length + " 人在线";
  });

  db.ref("typing").on("value", function(snapshot) {
    var typing = [];
    snapshot.forEach(function(child) {
      if (child.key !== myId) {
        typing.push(child.val().name);
      }
    });
    renderTyping(typing);
  });

  addSystemMessage("你已加入聊天室");
}

// ===================== Clear Chat (admin only) =====================
clearBtn.addEventListener("click", function() {
  var password = prompt("请输入管理员密码：");
  if (!password) return;

  crypto.subtle.digest("SHA-256", new TextEncoder().encode(password))
    .then(function(hashBuffer) {
      var hashArray = Array.from(new Uint8Array(hashBuffer));
      var hashHex = hashArray.map(function(b) { return b.toString(16).padStart(2, "0"); }).join("");
      if (hashHex !== ADMIN_HASH) {
        alert("密码错误");
        throw new Error("wrong_password");
      }
      if (!confirm("确定要清空所有聊天记录吗？此操作不可撤销。")) throw new Error("cancelled");
      return db.ref("messages").remove();
    })
    .then(function() {
      messagesEl.innerHTML = "";
      addSystemMessage("聊天记录已清空");
    })
    .catch(function(err) {
      if (err.message === "wrong_password" || err.message === "cancelled") return;
      addSystemMessage("清空失败：" + err.message);
    });
});

// ===================== Message Cleanup =====================
function cleanupOldMessages() {
  db.ref("messages").once("value", function(snapshot) {
    var count = snapshot.numChildren();
    if (count <= MAX_MESSAGES) return;

    var excess = count - TRIM_TO;
    db.ref("messages").limitToFirst(excess).once("value", function(oldSnap) {
      var updates = {};
      oldSnap.forEach(function(child) {
        updates[child.key] = null;
      });
      db.ref("messages").update(updates);
    });
  });
}

// ===================== Sending Messages =====================
chatForm.addEventListener("submit", function(e) {
  e.preventDefault();
  var text = messageInput.value.trim();
  if (!text) return;

  db.ref("messages").push().set({
    name: myName,
    color: myColor,
    text: text.slice(0, 1000),
    timestamp: firebase.database.ServerValue.TIMESTAMP,
  });

  messageInput.value = "";
  clearTyping();

  cleanupOldMessages();
});

// ===================== Typing Indicator =====================
var typingTimer = null;
var TYPING_TIMEOUT = 2000;

messageInput.addEventListener("input", function() {
  if (!typingTimer && myTypingRef) {
    myTypingRef.set({
      name: myName,
      timestamp: firebase.database.ServerValue.TIMESTAMP,
    });
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(function() {
    clearTyping();
  }, TYPING_TIMEOUT);
});

function clearTyping() {
  if (myTypingRef) myTypingRef.remove();
  typingTimer = null;
}

// ===================== Render Functions =====================
function renderMessage(msg) {
  var isOwn = msg.name === myName;
  var row = document.createElement("div");
  row.className = "msg-row" + (isOwn ? " own" : "");

  var avatar = document.createElement("div");
  avatar.className = "msg-avatar";
  avatar.style.background = msg.color || "#666";
  avatar.textContent = (msg.name || "?").charAt(0).toUpperCase();

  var body = document.createElement("div");
  body.className = "msg-body";

  var meta = document.createElement("div");
  meta.className = "msg-meta";

  var sender = document.createElement("span");
  sender.className = "msg-sender";
  sender.style.color = msg.color || "#666";
  sender.textContent = msg.name;

  var time = document.createElement("span");
  time.className = "msg-time";
  time.textContent = msg.timestamp ? formatTime(msg.timestamp) : "";

  meta.appendChild(sender);
  meta.appendChild(time);

  var text = document.createElement("div");
  text.className = "msg-text";
  text.textContent = msg.text;

  body.appendChild(meta);
  body.appendChild(text);

  row.appendChild(avatar);
  row.appendChild(body);
  messagesEl.appendChild(row);
}

function addSystemMessage(text) {
  var div = document.createElement("div");
  div.className = "msg-system";
  div.textContent = text;
  messagesEl.appendChild(div);
  scrollToBottom();
}

function renderUserList(users) {
  userListEl.innerHTML = "";
  users.forEach(function(u) { addUserToList(u.id, u.name, u.color); });
}

function addUserToList(id, name, color) {
  var li = document.createElement("li");
  li.dataset.userId = id;

  var dot = document.createElement("span");
  dot.className = "user-dot";
  dot.style.background = color;

  var span = document.createElement("span");
  span.className = "user-name";
  span.textContent = name;

  li.appendChild(dot);
  li.appendChild(span);
  userListEl.appendChild(li);
}

function renderTyping(names) {
  if (names.length === 0) {
    typingEl.innerHTML = "";
    return;
  }

  var label;
  if (names.length === 1) {
    label = names[0] + " 正在输入…";
  } else if (names.length <= 3) {
    label = names.join("、") + " 正在输入…";
  } else {
    label = names.length + " 人正在输入…";
  }

  typingEl.innerHTML =
    "<span class=\"typing-dots\"><span></span><span></span><span></span></span> " + label;
}

function scrollToBottom() {
  requestAnimationFrame(function() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });
}

// ===================== Helpers =====================
function formatTime(ts) {
  var d = ts ? new Date(ts) : new Date();
  var hh = String(d.getHours()).padStart(2, "0");
  var mm = String(d.getMinutes()).padStart(2, "0");
  return hh + ":" + mm;
}

// ===================== Sidebar Toggle (Mobile) =====================
sidebarToggle.addEventListener("click", function() {
  sidebar.classList.toggle("open");
});

document.addEventListener("click", function(e) {
  if (
    sidebar.classList.contains("open") &&
    !sidebar.contains(e.target) &&
    e.target !== sidebarToggle
  ) {
    sidebar.classList.remove("open");
  }
});
