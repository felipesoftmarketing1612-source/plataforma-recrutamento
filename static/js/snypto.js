const demos = [
  {
    id: "1042",
    name: "Ana Martins",
    email: "ana.martins@email.test",
    phone: "Não informado",
    initials: "AM",
    lastMessage: "Olá! Gostaria de saber mais sobre a vaga.",
    time: "10:42",
    unread: true,
    messages: [
      {type: "divider", text: "Hoje"},
      {type: "incoming", text: "Olá! Gostaria de saber mais sobre a vaga de auxiliar administrativo.", time: "10:38"},
      {type: "outgoing", text: "Olá, Ana! Posso te ajudar com as informações do processo seletivo.", time: "10:40"},
      {type: "incoming", text: "Ótimo. Quais são os próximos passos?", time: "10:42"}
    ]
  },
  {
    id: "1041",
    name: "Bruno Lima",
    email: "bruno.lima@email.test",
    phone: "Não informado",
    initials: "BL",
    lastMessage: "Obrigado pelo retorno!",
    time: "09:15",
    unread: false,
    messages: [
      {type: "divider", text: "Hoje"},
      {type: "incoming", text: "Consegui enviar meu currículo pelo formulário.", time: "09:12"},
      {type: "outgoing", text: "Recebemos, Bruno. Obrigado pelo interesse!", time: "09:14"},
      {type: "incoming", text: "Obrigado pelo retorno!", time: "09:15"}
    ]
  },
  {
    id: "1038",
    name: "Carla Souza",
    email: "carla.souza@email.test",
    phone: "Não informado",
    initials: "CS",
    lastMessage: "A entrevista pode ser na parte da tarde?",
    time: "Ontem",
    unread: false,
    messages: [
      {type: "divider", text: "Ontem"},
      {type: "incoming", text: "A entrevista pode ser na parte da tarde?", time: "16:21"},
      {type: "outgoing", text: "Vamos confirmar a disponibilidade e retornamos por aqui.", time: "16:24"}
    ]
  }
];

let selectedId = demos[0].id;
let pendingAttachments = [];
const attachmentUrls = new Set();

function formatFileSize(size) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function fileKind(file) {
  if (file.type.startsWith("image/")) return "IMG";
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) return "PDF";
  return file.name.split(".").pop().slice(0, 4).toUpperCase() || "FILE";
}

function createFileAttachment(attachment) {
  const link = document.createElement("a");
  link.className = `file-attachment${attachment.file.type.startsWith("image/") ? " image-attachment" : ""}`;
  link.href = attachment.url;
  link.download = attachment.file.name;
  link.setAttribute("aria-label", `Baixar anexo ${attachment.file.name}`);

  if (attachment.file.type.startsWith("image/")) {
    const image = document.createElement("img");
    image.src = attachment.url;
    image.alt = attachment.file.name;
    link.appendChild(image);
  } else {
    const badge = document.createElement("span");
    badge.className = "file-badge";
    badge.textContent = fileKind(attachment.file);
    link.appendChild(badge);
  }

  const info = document.createElement("span");
  info.className = "file-info";
  const name = document.createElement("strong");
  name.textContent = attachment.file.name;
  const size = document.createElement("small");
  size.textContent = formatFileSize(attachment.file.size);
  info.append(name, size);
  link.appendChild(info);
  return link;
}

function renderPendingAttachments() {
  const preview = document.getElementById("attachmentPreview");
  preview.replaceChildren();
  preview.hidden = pendingAttachments.length === 0;
  pendingAttachments.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "selected-file";
    const badge = document.createElement("span");
    badge.className = "file-badge";
    badge.textContent = fileKind(file);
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
      pendingAttachments.splice(index, 1);
      renderPendingAttachments();
    });
    item.append(badge, info, remove);
    preview.appendChild(item);
  });
}

function createMessage(message) {
  if (message.type === "divider") {
    const divider = document.createElement("div");
    divider.className = "date-divider";
    divider.textContent = message.text;
    return divider;
  }

  const item = document.createElement("article");
  item.className = `message ${message.type}`;
  const sender = document.createElement("span");
  sender.className = "message-sender";
  sender.textContent = message.type === "incoming" ? "Contato" : "Equipe";
  if (message.text) {
    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.textContent = message.text;
    item.appendChild(bubble);
  }
  if (message.attachments && message.attachments.length) {
    const attachments = document.createElement("div");
    attachments.className = "message-attachments";
    message.attachments.forEach(attachment => attachments.appendChild(createFileAttachment(attachment)));
    item.appendChild(attachments);
  }
  const time = document.createElement("time");
  time.className = "message-time";
  time.textContent = message.time;
  item.prepend(sender);
  item.appendChild(time);
  return item;
}

function renderMessages(conversation) {
  const list = document.getElementById("messageList");
  list.replaceChildren(...conversation.messages.map(createMessage));
  list.scrollTop = list.scrollHeight;
}

function selectConversation(conversation) {
  selectedId = conversation.id;
  document.getElementById("chatName").textContent = conversation.name;
  document.getElementById("chatEmail").textContent = conversation.email;
  document.getElementById("chatAvatar").textContent = conversation.initials;
  document.getElementById("chatReference").textContent = `Conversa #${conversation.id}`;
  document.getElementById("detailsName").textContent = conversation.name;
  document.getElementById("detailsEmail").textContent = conversation.email;
  document.getElementById("detailsPhone").textContent = conversation.phone;
  document.getElementById("detailsAvatar").textContent = conversation.initials;
  document.getElementById("demoFeedback").textContent = "";
  renderMessages(conversation);
  renderConversations(document.getElementById("conversationSearch").value);
}

function renderConversations(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const matching = demos.filter(conversation =>
    `${conversation.name} ${conversation.email} ${conversation.lastMessage}`
      .toLocaleLowerCase("pt-BR")
      .includes(normalizedQuery)
  );
  const list = document.getElementById("conversationList");
  list.replaceChildren();
  document.getElementById("conversationCount").textContent =
    `${matching.length} ${matching.length === 1 ? "conversa" : "conversas"} de exemplo`;

  matching.forEach((conversation, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `conversation-item${conversation.id === selectedId ? " selected" : ""}`;
    button.setAttribute("aria-pressed", String(conversation.id === selectedId));

    const avatar = document.createElement("span");
    avatar.className = `contact-avatar${index === 1 ? " avatar-2" : index === 2 ? " avatar-3" : ""}`;
    avatar.textContent = conversation.initials;

    const copy = document.createElement("span");
    copy.className = "conversation-copy";
    const row = document.createElement("span");
    row.className = "conversation-row";
    const name = document.createElement("strong");
    name.textContent = conversation.name;
    const time = document.createElement("time");
    time.textContent = conversation.time;
    const message = document.createElement("p");
    message.textContent = conversation.lastMessage;
    row.append(name, time);
    copy.append(row, message);
    button.append(avatar, copy);
    if (conversation.unread) {
      const unread = document.createElement("span");
      unread.className = "unread-dot";
      unread.setAttribute("aria-label", "Não lida");
      button.appendChild(unread);
    }
    button.addEventListener("click", () => selectConversation(conversation));
    list.appendChild(button);
  });

  if (matching.length === 0) {
    const empty = document.createElement("p");
    empty.className = "page-footnote";
    empty.textContent = "Nenhuma conversa de exemplo encontrada.";
    list.appendChild(empty);
  }
}

document.getElementById("conversationSearch").addEventListener("input", event => {
  renderConversations(event.target.value);
});

document.getElementById("attachmentInput").addEventListener("change", event => {
  pendingAttachments.push(...event.target.files);
  event.target.value = "";
  renderPendingAttachments();
  document.getElementById("demoFeedback").textContent =
    `${pendingAttachments.length} ${pendingAttachments.length === 1 ? "arquivo selecionado" : "arquivos selecionados"} para a prévia.`;
});

document.getElementById("messageForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("messageInput");
  const text = input.value.trim();
  if (!text && pendingAttachments.length === 0) {
    document.getElementById("demoFeedback").textContent = "Escreva uma mensagem ou selecione um anexo.";
    return;
  }

  const conversation = demos.find(item => item.id === selectedId);
  if (!conversation) return;

  const now = new Date();
  const time = now.toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
  const attachments = pendingAttachments.map(file => {
    const url = URL.createObjectURL(file);
    attachmentUrls.add(url);
    return {file, url};
  });
  conversation.messages.push({type: "outgoing", text, time, attachments});
  conversation.lastMessage = text || `📎 ${attachments.length} ${attachments.length === 1 ? "anexo" : "anexos"}`;
  conversation.time = time;
  input.value = "";
  pendingAttachments = [];
  renderPendingAttachments();
  renderMessages(conversation);
  renderConversations(document.getElementById("conversationSearch").value);
  document.getElementById("demoFeedback").textContent =
    "Mensagem e anexos simulados nesta tela; nada foi enviado ao Snypto.";
});

document.getElementById("refreshDemo").addEventListener("click", () => {
  renderConversations(document.getElementById("conversationSearch").value);
  document.getElementById("demoFeedback").textContent =
    "Demonstração atualizada. As conversas continuam sendo fictícias.";
});

renderConversations();
selectConversation(demos[0]);
window.addEventListener("pagehide", () => {
  attachmentUrls.forEach(url => URL.revokeObjectURL(url));
});
