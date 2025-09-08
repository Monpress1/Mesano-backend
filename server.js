// server.js
const WebSocket = require('ws');
const http = require('http');

// Simple in-memory data storage.
// WARNING: Data will be lost when the server restarts.
// For production, you would connect to a database here (e.g., Firebase, MongoDB).
const users = new Map();
const sessions = new Map(); // Maps tokens to user data
const posts = [];
const sponsoredApps = [
    { name: 'AppFlow', description: 'Your all-in-one productivity tool.', imageUrl: 'https://via.placeholder.com/50/FFC0CB?text=AF', link: 'https://example.com/appflow' },
    { name: 'ChatPal', description: 'AI-powered conversations.', imageUrl: 'https://via.placeholder.com/50/87CEEB?text=CP', link: 'https://example.com/chatpal' },
];

// Helper function to generate a simple session token
function generateToken() {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// Function to validate a token and return the user
function validateToken(token) {
    if (sessions.has(token)) {
        return sessions.get(token);
    }
    return null;
}

// Create a simple HTTP server to attach the WebSocket server to
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Mesano WebSocket server is running');
});

// Create a WebSocket server attached to the HTTP server
const wss = new WebSocket.Server({ server });

console.log('Server starting...');

wss.on('connection', ws => {
    console.log('New client connected.');

    ws.on('message', message => {
        try {
            const data = JSON.parse(message);
            console.log('Received action:', data.action);

            switch (data.action) {
                case 'register':
                    const { username, email, password, age, profilePic } = data;
                    if (Array.from(users.values()).some(user => user.email === email)) {
                        ws.send(JSON.stringify({ status: 'error', message: 'User already exists.' }));
                    } else {
                        const newUser = { username, email, password, age, profilePic, friends: [] };
                        users.set(username, newUser);
                        
                        // Generate a new token for the user
                        const token = generateToken();
                        sessions.set(token, newUser); // Store the user data with the token
                        
                        ws.send(JSON.stringify({
                            status: 'success',
                            action: 'register',
                            token: token,
                            user: newUser
                        }));
                    }
                    break;

                case 'login':
                    const { username: loginUsername, password: loginPassword } = data;
                    const user = users.get(loginUsername);
                    if (user && user.password === loginPassword) {
                        // Generate a new token for the user
                        const token = generateToken();
                        sessions.set(token, user); // Store the user data with the token
                        
                        ws.send(JSON.stringify({
                            status: 'success',
                            action: 'login',
                            token: token,
                            user: user
                        }));
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Invalid username or password.' }));
                    }
                    break;
                
                case 'reconnect':
                    const { token: reconnectToken } = data;
                    const reconnectUser = validateToken(reconnectToken);
                    if (reconnectUser) {
                        ws.send(JSON.stringify({
                            status: 'success',
                            action: 'reconnect',
                            user: reconnectUser
                        }));
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Invalid session token. Please log in again.' }));
                    }
                    break;

                case 'fetch_data':
                    const { token: fetchDataToken } = data;
                    const fetchUser = validateToken(fetchDataToken);
                    if (fetchUser) {
                        // Gather all data required by the frontend
                        const allUsers = Array.from(users.values());
                        const userFriends = allUsers.filter(u => fetchUser.friends.includes(u.username));
                        
                        ws.send(JSON.stringify({
                            status: 'success',
                            action: 'fetch_data',
                            users: allUsers,
                            friends: userFriends,
                            posts: posts,
                            sponsoredApps: sponsoredApps
                        }));
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Authentication failed.' }));
                    }
                    break;

                case 'post':
                    const postUser = validateToken(data.token);
                    if (postUser) {
                        const newPost = {
                            author: postUser.username,
                            content: data.content,
                            timestamp: Date.now(),
                            likes: 0
                        };
                        posts.unshift(newPost);
                        
                        // Broadcast the new post to all clients
                        wss.clients.forEach(client => {
                            if (client.readyState === WebSocket.OPEN) {
                                client.send(JSON.stringify({ type: 'new_post', payload: newPost }));
                            }
                        });
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Invalid token.' }));
                    }
                    break;
                
                case 'add_friend':
                    const addFriendUser = validateToken(data.token);
                    if (addFriendUser) {
                        const friendUsername = data.friend;
                        const friendExists = users.has(friendUsername);
                        if (friendExists) {
                            addFriendUser.friends.push(friendUsername);
                            ws.send(JSON.stringify({ status: 'success', message: `Added ${friendUsername} as a friend.` }));
                        } else {
                            ws.send(JSON.stringify({ status: 'error', message: 'User not found.' }));
                        }
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Invalid token.' }));
                    }
                    break;
                
                case 'chat':
                    const chatUser = validateToken(data.token);
                    if (chatUser) {
                        const chatMessage = {
                            from: chatUser.username,
                            text: data.text,
                            timestamp: Date.now()
                        };
                        // Broadcast the chat message to all clients
                        wss.clients.forEach(client => {
                            if (client.readyState === WebSocket.OPEN) {
                                client.send(JSON.stringify({ type: 'chat_message', payload: chatMessage }));
                            }
                        });
                    } else {
                        ws.send(JSON.stringify({ status: 'error', message: 'Invalid token.' }));
                    }
                    break;
                
                default:
                    console.log('Unknown action:', data.action);
            }
        } catch (error) {
            console.error('Failed to parse message or handle action:', error.message);
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected.');
    });

    ws.on('error', error => {
        console.error('WebSocket error:', error);
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`WebSocket server is listening on port ${PORT}`);
});
