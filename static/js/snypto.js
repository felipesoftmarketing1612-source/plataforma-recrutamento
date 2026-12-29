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
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = message.text;
  const time = document.createElement("time");
  time.className = "message-time";
  time.textContent = message.time;
  item.append(sender, bubble, time);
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

document.getElementById("messageForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("messageInput");
  const text = input.value.trim();
  if (!text) return;

  const conversation = demos.find(item => item.id === selectedId);
  if (!conversation) return;

  const now = new Date();
  const time = now.toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
  conversation.messages.push({type: "outgoing", text, time});
  conversation.lastMessage = text;
  conversation.time = time;
  input.value = "";
  renderMessages(conversation);
  renderConversations(document.getElementById("conversationSearch").value);
  document.getElementById("demoFeedback").textContent =
    "Mensagem simulada nesta tela; nenhuma chamada foi feita ao Snypto.";
});

document.getElementById("refreshDemo").addEventListener("click", () => {
  renderConversations(document.getElementById("conversationSearch").value);
  document.getElementById("demoFeedback").textContent =
    "Demonstração atualizada. As conversas continuam sendo fictícias.";
});

renderConversations();
selectConversation(demos[0]);
