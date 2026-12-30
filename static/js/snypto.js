const API_BASE = window.SOFTMARKETING_API_URL || "/api";
const accessToken = sessionStorage.getItem("accessToken");
const state = {
  conversations: [],
  selectedId: null,
  status: "all",
  attachments: []
};

if (!accessToken) window.location.replace("/login");

function apiError(message) {
  document.getElementById("feedback").textContent = message;
}

async function apiFetch(path, options = {}) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    ...(options.body && !(options.body instanceof FormData)
      ? {"Content-Type": "application/json"}
      : {}),
    ...options.headers
  };
  const response = await fetch(`${API_BASE}${path}`, {...options, headers});
  if (response.status === 401) {
    sessionStorage.removeItem("accessToken");
    sessionStorage.removeItem("funcionarioLogado");
    window.location.replace("/login");
    throw new Error("Sua sessão expirou. Entre novamente.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result.detail === "string" ? result.detail : "Não foi possível concluir a operação.");
  }
  return result;
}

function displayTime(value) {
  if (!value) return "";
  let date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
  }
  return date.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit"});
}

function initials(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
}

function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value, window.location.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function formatFileSize(size) {
  if (!Number.isFinite(size)) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function renderConversations(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const matching = state.conversations.filter(conversation =>
    `${conversation.contact.name} ${conversation.contact.email || ""} ${conversation.contact.phone || ""} ${conversation.last_message}`
      .toLocaleLowerCase("pt-BR")
      .includes(normalizedQuery)
  );
  const list = document.getElementById("conversationList");
  list.replaceChildren();
  document.getElementById("conversationCount").textContent =
    `${matching.length} ${matching.length === 1 ? "conversa" : "conversas"}`;

  matching.forEach(conversation => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `conversation-item${conversation.id === state.selectedId ? " selected" : ""}`;
    button.setAttribute("aria-pressed", String(conversation.id === state.selectedId));

    const avatar = document.createElement("span");
    avatar.className = "contact-avatar";
    avatar.textContent = initials(conversation.contact.name);
    const copy = document.createElement("span");
    copy.className = "conversation-copy";
    const row = document.createElement("span");
    row.className = "conversation-row";
    const name = document.createElement("strong");
    name.textContent = conversation.contact.name;
    const time = document.createElement("time");
    time.textContent = displayTime(conversation.last_activity_at);
    const message = document.createElement("p");
    message.textContent = conversation.last_message || "Sem mensagens";
    row.append(name, time);
    copy.append(row, message);
    button.append(avatar, copy);
    if (conversation.unread_count > 0) {
      const unread = document.createElement("span");
      unread.className = "unread-dot";
      unread.setAttribute("aria-label", `${conversation.unread_count} mensagens não lidas`);
      button.appendChild(unread);
    }
    button.addEventListener("click", () => selectConversation(conversation));
    list.appendChild(button);
  });

  if (matching.length === 0) {
    const empty = document.createElement("p");
    empty.className = "page-footnote";
    empty.textContent = normalizedQuery ? "Nenhuma conversa encontrada." : "Nenhuma conversa nesta caixa de entrada.";
    list.appendChild(empty);
  }
}

function renderAttachment(messageAttachment) {
  const url = safeUrl(messageAttachment.url);
  if (!url) return null;
  const link = document.createElement("a");
  link.className = "file-attachment";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", `Abrir anexo ${messageAttachment.name}`);

  if (messageAttachment.type === "image") {
    const image = document.createElement("img");
    image.src = safeUrl(messageAttachment.thumbnail) || url;
    image.alt = messageAttachment.name;
    link.appendChild(image);
  } else {
    const badge = document.createElement("span");
    badge.className = "file-badge";
    badge.textContent = "ARQ";
    link.appendChild(badge);
  }
  const info = document.createElement("span");
  info.className = "file-info";
  const name = document.createElement("strong");
  name.textContent = messageAttachment.name;
  const size = document.createElement("small");
  size.textContent = formatFileSize(messageAttachment.size);
  info.append(name, size);
  link.appendChild(info);
  return link;
}

function renderMessages(messages) {
  const list = document.getElementById("messageList");
  list.replaceChildren();
  messages.forEach(message => {
    const item = document.createElement("article");
    item.className = `message ${message.type}`;
    const sender = document.createElement("span");
    sender.className = "message-sender";
    sender.textContent = message.type === "incoming" ? (message.sender || "Contato") : (message.sender || "Equipe");
    item.appendChild(sender);
    if (message.content) {
      const bubble = document.createElement("div");
      bubble.className = "message-bubble";
      bubble.textContent = message.content;
      item.appendChild(bubble);
    }
    if (message.attachments && message.attachments.length) {
      const attachments = document.createElement("div");
      attachments.className = "message-attachments";
      message.attachments.forEach(file => {
        const element = renderAttachment(file);
        if (element) attachments.appendChild(element);
      });
      item.appendChild(attachments);
    }
    const time = document.createElement("time");
    time.className = "message-time";
    time.textContent = displayTime(message.created_at);
    item.appendChild(time);
    list.appendChild(item);
  });
  list.scrollTop = list.scrollHeight;
}

function updateContact(conversation) {
  const contact = conversation.contact;
  const initialsValue = initials(contact.name);
  document.getElementById("chatName").textContent = contact.name || "Contato";
  document.getElementById("chatEmail").textContent = contact.email || contact.phone || "Contato Snypto";
  document.getElementById("chatAvatar").textContent = initialsValue;
  document.getElementById("chatReference").textContent = `Conversa #${conversation.id}`;
  document.getElementById("chatChannel").textContent = conversation.inbox_name || "Snypto";
  document.getElementById("chatTime").textContent = displayTime(conversation.last_activity_at);
  document.getElementById("detailsName").textContent = contact.name || "Contato";
  document.getElementById("detailsIdentifier").textContent = contact.identifier || "Contato Snypto";
  document.getElementById("detailsEmail").textContent = contact.email || "—";
  document.getElementById("detailsPhone").textContent = contact.phone || "—";
  document.getElementById("detailsAvatar").textContent = initialsValue;
  const status = document.getElementById("chatStatus");
  status.replaceChildren();
  const dot = document.createElement("i");
  status.append(dot, document.createTextNode({
    open: "Aberta",
    pending: "Pendente",
    resolved: "Resolvida",
    snoozed: "Adiada"
  }[conversation.status] || conversation.status));
}

async function selectConversation(conversation) {
  if (state.selectedId !== conversation.id) {
    document.getElementById("messageInput").value = "";
    state.attachments = [];
    renderPendingAttachments();
  }
  state.selectedId = conversation.id;
  updateContact(conversation);
  renderConversations(document.getElementById("conversationSearch").value);
  document.getElementById("messageList").replaceChildren();
  document.getElementById("messageInput").disabled = false;
  document.getElementById("attachmentInput").disabled = false;
  document.getElementById("sendButton").disabled = false;
  apiError("");
  try {
    const messages = await apiFetch(`/snypto/conversations/${encodeURIComponent(conversation.id)}/messages`);
    if (state.selectedId === conversation.id) renderMessages(messages);
  } catch (error) {
    apiError(error.message);
  }
}

async function loadConversations() {
  const query = document.getElementById("conversationSearch").value.trim();
  const params = new URLSearchParams({status: state.status});
  if (query) params.set("q", query);
  const conversations = await apiFetch(`/snypto/conversations?${params}`);
  state.conversations = conversations;
  renderConversations(query);
  const selected = conversations.find(item => item.id === state.selectedId);
  if (!selected) {
    state.selectedId = null;
    document.getElementById("messageList").replaceChildren();
    document.getElementById("chatName").textContent = "Selecione uma conversa";
    document.getElementById("chatEmail").textContent = "";
    document.getElementById("chatAvatar").textContent = "?";
    document.getElementById("chatReference").textContent = "Nenhuma conversa selecionada";
    document.getElementById("detailsName").textContent = "Selecione uma conversa";
    document.getElementById("detailsIdentifier").textContent = "Contato Snypto";
    document.getElementById("detailsEmail").textContent = "—";
    document.getElementById("detailsPhone").textContent = "—";
    document.getElementById("detailsAvatar").textContent = "?";
    document.getElementById("messageInput").disabled = true;
    document.getElementById("attachmentInput").disabled = true;
    document.getElementById("sendButton").disabled = true;
    if (conversations.length) await selectConversation(conversations[0]);
  } else {
    await selectConversation(selected);
  }
}

function renderPendingAttachments() {
  const preview = document.getElementById("attachmentPreview");
  preview.replaceChildren();
  preview.hidden = state.attachments.length === 0;
  state.attachments.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "selected-file";
    const badge = document.createElement("span");
    badge.className = "file-badge";
    badge.textContent = file.name.split(".").pop().slice(0, 4).toUpperCase() || "ARQ";
    const info = document.createElement("span");
    info.className = "file-info";
    const name = document.createElement("strong");
    name.textContent = file.name;
    const size = document.createElement("small");
    size.textContent = formatFileSize(file.size);
    info.append(name, size);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-attachment";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remover ${file.name}`);
    remove.addEventListener("click", () => {
      state.attachments.splice(index, 1);
      renderPendingAttachments();
    });
    item.append(badge, info, remove);
    preview.appendChild(item);
  });
}

document.getElementById("messageForm").addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.getElementById("messageInput");
  const content = input.value.trim();
  if (!state.selectedId || (!content && !state.attachments.length)) {
    apiError("Escreva uma mensagem ou selecione um anexo.");
    return;
  }
  const button = document.getElementById("sendButton");
  button.disabled = true;
  apiError("");
  try {
    const form = new FormData();
    form.append("content", content);
    state.attachments.forEach(file => form.append("attachments", file));
    await apiFetch(`/snypto/conversations/${encodeURIComponent(state.selectedId)}/messages`, {
      method: "POST",
      body: form
    });
    input.value = "";
    state.attachments = [];
    renderPendingAttachments();
    await loadConversations();
    apiError("Mensagem enviada pela Snypto.");
  } catch (error) {
    apiError(error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("attachmentInput").addEventListener("change", event => {
  const selected = [...event.target.files];
  const size = [...state.attachments, ...selected].reduce((total, file) => total + file.size, 0);
  if (state.attachments.length + selected.length > 5) {
    apiError("Envie no máximo 5 anexos por mensagem.");
    event.target.value = "";
    return;
  }
  if (size > 10 * 1024 * 1024) {
    apiError("O tamanho total dos anexos não pode exceder 10 MB.");
    event.target.value = "";
    return;
  }
  state.attachments.push(...selected);
  event.target.value = "";
  apiError("");
  renderPendingAttachments();
});

document.getElementById("refreshConversations").addEventListener("click", async () => {
  try {
    await loadConversations();
    apiError("Conversas atualizadas.");
  } catch (error) {
    apiError(error.message);
  }
});

document.querySelectorAll(".filter-tab[data-status]").forEach(tab => {
  tab.addEventListener("click", async () => {
    document.querySelectorAll(".filter-tab").forEach(button => button.classList.remove("active"));
    tab.classList.add("active");
    state.status = tab.dataset.status;
    try {
      await loadConversations();
      apiError("");
    } catch (error) {
      apiError(error.message);
    }
  });
});

let searchTimeout;
document.getElementById("conversationSearch").addEventListener("input", () => {
  window.clearTimeout(searchTimeout);
  searchTimeout = window.setTimeout(async () => {
    try {
      await loadConversations();
    } catch (error) {
      apiError(error.message);
    }
  }, 250);
});

async function initialize() {
  try {
    const inbox = await apiFetch("/snypto/inbox");
    document.getElementById("inboxName").textContent = inbox.name;
    const badge = document.getElementById("connectionBadge");
    badge.classList.add("connected");
    badge.replaceChildren(document.createElement("span"), document.createTextNode(" Snypto conectado"));
    await loadConversations();
  } catch (error) {
    const badge = document.getElementById("connectionBadge");
    badge.classList.add("connection-error");
    badge.replaceChildren(document.createElement("span"), document.createTextNode(" Snypto indisponível"));
    document.getElementById("inboxName").textContent = "Não configurada";
    apiError(error.message);
  }
}

initialize();
