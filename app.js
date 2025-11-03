import { initHost, handleHostMessage } from './host.js';
import { initPlayer, handlePlayerMessage } from './player.js';
import { initWorld } from './world.js';

const statusEl = document.getElementById('status');
const roleEl = document.getElementById('role');
const hostViewEl = document.getElementById('host-view');
const playerViewEl = document.getElementById('player-view');
const dataDisplayEl = document.getElementById('data-display');
const uiContainerEl = document.getElementById('ui-container');
const chatMessagesEl = document.getElementById('chat-messages');
const chatFormEl = document.getElementById('chat-form');
const chatInputEl = document.getElementById('chat-input');

function setupChat(room, currentUser) {
    chatFormEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const message = chatInputEl.value.trim();
        if (!message) return;

        const messageId = `${currentUser.id}-${Date.now()}`;

        // Optimistically display the message for the sender immediately.
        displayChatMessage(currentUser.username, message, false, messageId);

        try {
            room.send({
                type: 'client_chat_message',
                message: message,
                userId: currentUser.id,
                messageId: messageId,
                echo: false
            });
        } catch (error) {
            console.error("Failed to send chat message:", error);
            // Optionally, update the UI to show the message failed to send
            const pendingMsg = document.querySelector(`.message[data-id="${messageId}"]`);
            if (pendingMsg) {
                pendingMsg.style.color = 'red';
                pendingMsg.textContent += ' (Failed to send)';
            }
        }
        
        chatInputEl.value = '';
    });
}

function displayChatMessage(username, message, isValidated, messageId) {
    // If we receive a validated message, try to find and replace its pending version.
    if (isValidated && messageId) {
        const pendingMsg = document.querySelector(`.message[data-id="${messageId}"]`);
        if (pendingMsg) {
            // Found the pending message, let's update it to be validated.
            pendingMsg.classList.remove('pending');
            const checkmarkEl = document.createElement('span');
            checkmarkEl.classList.add('checkmark');
            checkmarkEl.textContent = ' ✓';
            pendingMsg.appendChild(checkmarkEl);
            // We found and updated the message, no need to create a new one.
            return;
        }
    }

    const messageEl = document.createElement('div');
    messageEl.classList.add('message');
    if (messageId) {
        messageEl.dataset.id = messageId;
    }
    if (!isValidated) {
        messageEl.classList.add('pending');
    }

    const usernameEl = document.createElement('span');
    usernameEl.classList.add('username');
    usernameEl.textContent = `${username}: `;
    
    const messageContentEl = document.createElement('span');
    messageContentEl.textContent = message;

    messageEl.appendChild(usernameEl);
    messageEl.appendChild(messageContentEl);
    
    if (isValidated) {
        const checkmarkEl = document.createElement('span');
        checkmarkEl.classList.add('checkmark');
        checkmarkEl.textContent = ' ✓';
        messageEl.appendChild(checkmarkEl);
    }

    // Prepend to show new messages at the top, which becomes the bottom due to flex-direction: column-reverse
    chatMessagesEl.prepend(messageEl);

    // Keep scroll at bottom (visually)
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}


async function main() {
    initWorld(document.getElementById('bg'));

    try {
        const room = new WebsimSocket();
        await room.initialize();
        statusEl.textContent = 'Connected to Retroverse.';

        const [creator, currentUser] = await Promise.all([
            window.websim.getCreatedBy(),
            window.websim.getCurrentUser()
        ]);

        const isHost = creator.username === currentUser.username;

        // Central message handler
        room.onmessage = (event) => {
            const { data, clientId } = event; // Include clientId for host logic
            console.log('Received message:', data); // Debug log
            switch(data.type) {
                case 'validated_chat_message':
                    if (data.payload && data.payload.original_sender && data.payload.message) {
                        console.log('Displaying chat:', data.payload.original_sender, data.payload.message); // Debug log
                        displayChatMessage(data.payload.original_sender, data.payload.message, true, data.payload.messageId);
                    } else {
                        console.error('Invalid chat message payload:', data);
                    }
                    break;
                case 'client_chat_message':
                    // This message should only be processed by the host.
                    if (isHost) {
                        handleHostMessage({ data, clientId }, room); // Pass the necessary parts of the event
                    }
                    break;
                default:
                    // Route other messages to role-specific handlers
                    if (isHost) {
                        handleHostMessage(event, room);
                    } else {
                        handlePlayerMessage(event, currentUser.id);
                    }
                    break;
            }
        };

        // Chat form submission
        setupChat(room, currentUser);

        if (isHost) {
            roleEl.textContent = `Role: HOST (${currentUser.username})`;
            uiContainerEl.style.display = 'block'; // Show for host
            hostViewEl.style.display = 'block';
            playerViewEl.style.display = 'none'; // Hide player view for host
            initHost(room, dataDisplayEl);
        } else {
            roleEl.textContent = `Role: PLAYER (${currentUser.username})`;
            hostViewEl.style.display = 'none'; // Hide host view for player
            playerViewEl.style.display = 'block';
            uiContainerEl.style.display = 'block'; // Also show UI for players
            initPlayer(room, creator.username);
        }

        window.addEventListener('keydown', (event) => {
            if (event.key === '`' || event.key === '~') {
                if (uiContainerEl.style.display === 'block') {
                    uiContainerEl.style.display = 'none';
                } else {
                    uiContainerEl.style.display = 'block';
                }
            }
        });

    } catch (error) {
        console.error("Initialization failed:", error);
        statusEl.textContent = 'Error connecting to Retroverse.';
    }
}

main();