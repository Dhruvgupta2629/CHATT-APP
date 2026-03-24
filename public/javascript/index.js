const socket = io();
const currentUser = window.chatApp || {};

const contactButtons = [...document.querySelectorAll('.contact-item')];
const chatUserName = document.getElementById('chatUserName');
const chatSubText = document.getElementById('chatSubText');
const chatUserImage = document.getElementById('chatUserImage');
const messageContainer = document.getElementById('messageContainer');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');
const chatNotice = document.getElementById('chatNotice');

let activeChatUser = currentUser.contacts && currentUser.contacts.length > 0
    ? currentUser.contacts[0]
    : null;

socket.on('connect', () => {
    if (currentUser.userId) {
        socket.emit('addUser', currentUser.userId);
    }
});

socket.on('receiveMessage', (message) => {
    if (!activeChatUser) {
        return;
    }

    if (
        message.senderId === activeChatUser._id ||
        message.receiverId === activeChatUser._id
    ) {
        appendMessage(message);
    }
});

socket.on('messageSent', (message) => {
    if (!activeChatUser) {
        return;
    }

    if (message.receiverId === activeChatUser._id) {
        appendMessage(message);
    }
});

socket.on('messageError', (errorMessage) => {
    showNotice(errorMessage || 'Unable to send message.');
});

socket.on('disconnect', () => {
    showNotice('Socket disconnected. Trying to reconnect...');
});

socket.on('connect_error', () => {
    showNotice('Unable to connect to chat server.');
});

contactButtons.forEach((button) => {
    button.addEventListener('click', () => {
        const selectedUser = {
            _id: button.dataset.userId,
            username: button.dataset.username,
            profilepic: button.dataset.profilepic
        };

        setActiveContact(selectedUser);
    });
});

messageForm.addEventListener('submit', (event) => {
    event.preventDefault();

    if (!activeChatUser) {
        showNotice('Select a user before sending a message.');
        return;
    }

    const text = messageInput.value.trim();
    if (!text) {
        return;
    }

    hideNotice();

    socket.emit('sendMessage', {
        senderId: currentUser.userId,
        receiverId: activeChatUser._id,
        message: text
    });

    messageInput.value = '';
    messageInput.focus();
});

function setActiveContact(user) {
    activeChatUser = user;

    contactButtons.forEach((button) => {
        const isActive = button.dataset.userId === user._id;
        button.classList.toggle('border-emerald-400/40', isActive);
        button.classList.toggle('bg-emerald-500/10', isActive);
    });

    chatUserName.textContent = user.username;
    chatSubText.textContent = 'Real-time conversation';
    chatUserImage.src = `/images/upload/${user.profilepic || 'default.jpg'}`;
    chatUserImage.classList.remove('hidden');
    messageInput.disabled = false;
    sendButton.disabled = false;
    messageInput.placeholder = `Message ${user.username}...`;
    loadMessages(user._id);
}

async function loadMessages(userId) {
    hideNotice();
    messageContainer.innerHTML = `
        <div class="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Loading messages...
        </div>
    `;

    try {
        const response = await fetch(`/api/messages/${userId}`);
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.error || 'Unable to fetch messages');
        }

        renderMessages(data.messages || []);
    } catch (error) {
        showNotice(error.message);
        messageContainer.innerHTML = `
            <div class="rounded-2xl border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-200">
                ${escapeHtml(error.message)}
            </div>
        `;
    }
}

function renderMessages(messages) {
    if (!messages.length) {
        messageContainer.innerHTML = `
            <div class="rounded-2xl border border-dashed border-white/10 bg-white/5 p-5 text-sm text-slate-300">
                No messages yet. Say hello.
            </div>
        `;
        return;
    }

    messageContainer.innerHTML = '';
    messages.forEach((message) => appendMessage(message));
}

function appendMessage(message) {
    const messageSenderId = String(message.senderId || message.sender);
    const isOwnMessage = messageSenderId === currentUser.userId;
    const messageElement = document.createElement('div');

    messageElement.className = `flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`;
    messageElement.innerHTML = `
        <div class="max-w-[80%] rounded-3xl px-4 py-3 shadow-lg ${
            isOwnMessage
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/10 text-white'
        }">
            <p class="whitespace-pre-wrap break-words text-sm">${escapeHtml(message.text)}</p>
            <p class="mt-2 text-[11px] ${
                isOwnMessage ? 'text-slate-900/70' : 'text-slate-400'
            }">${formatTime(message.createdAt)}</p>
        </div>
    `;

    messageContainer.appendChild(messageElement);
    messageContainer.scrollTop = messageContainer.scrollHeight;
}

function formatTime(value) {
    if (!value) {
        return '';
    }

    return new Date(value).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function showNotice(message) {
    chatNotice.textContent = message;
    chatNotice.classList.remove('hidden');
}

function hideNotice() {
    chatNotice.textContent = '';
    chatNotice.classList.add('hidden');
}

function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value;
    return div.innerHTML;
}

if (activeChatUser) {
    setActiveContact(activeChatUser);
}
