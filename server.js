// server.js
const WebSocket = require('ws');
const http = require('http');

// Simple in-memory data storage.
// WARNING: Data will be lost when the server restarts.
// For production, you would connect to a database here (e.g., Firebase, MongoDB).
const users = new Map();
const posts = [];
const clients = new Map(); // Maps user IDs to WebSocket connections

// Create a simple HTTP server to attach the WebSocket server to
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Maseno Mingle WebSocket server is running');
});

// Create a WebSocket server attached to the HTTP server
const wss = new WebSocket.Server({ server });

console.log('Server starting...');

wss.on('connection', ws => {
    console.log('New client connected.');

    // When a client connects, send them the current list of posts
    ws.send(JSON.stringify({ type: 'initial_posts', data: posts }));

    ws.on('message', message => {
        try {
            const data = JSON.parse(message);
            console.log('Received message:', data.type);

            switch (data.type) {
                case 'new_post':
                    // Assign the post a unique ID and timestamp
                    const newPost = {
                        ...data.post,
                        id: Date.now(),
                        date: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString()
                    };
                    posts.unshift(newPost); // Add to the beginning of the posts array

                    // Broadcast the new post to all connected clients
                    wss.clients.forEach(client => {
                        if (client.readyState === WebSocket.OPEN) {
                            client.send(JSON.stringify({ type: 'post_update', data: newPost }));
                        }
                    });
                    break;

                case 'user_signup':
                    const { username, email, password } = data.user;
                    if (users.has(email)) {
                        ws.send(JSON.stringify({ type: 'error', message: 'User already exists.' }));
                    } else {
                        // In a real app, you would hash the password.
                        users.set(email, { username, email, password, profileCompleted: false, bio: '', profilePic: '' });
                        ws.send(JSON.stringify({ type: 'success', message: 'Account created successfully.' }));
                    }
                    break;

                case 'user_login':
                    const { email: loginEmail, password: loginPassword } = data.user;
                    const user = users.get(loginEmail);
                    if (user && user.password === loginPassword) { // Simple password check, not secure for production
                        // Store the user ID in the WebSocket to map it to their connection
                        clients.set(loginEmail, ws);
                        ws.send(JSON.stringify({ type: 'login_success', user: user }));
                    } else {
                        ws.send(JSON.stringify({ type: 'error', message: 'Invalid email or password.' }));
                    }
                    break;

                case 'user_profile_update':
                    const { email: profileEmail, bio, profilePic } = data.user;
                    const existingUser = users.get(profileEmail);
                    if (existingUser) {
                        existingUser.bio = bio;
                        existingUser.profilePic = profilePic;
                        existingUser.profileCompleted = true;
                        ws.send(JSON.stringify({ type: 'profile_saved', user: existingUser }));
                    } else {
                        ws.send(JSON.stringify({ type: 'error', message: 'User not found.' }));
                    }
                    break;
                
                default:
                    console.log('Unknown message type:', data.type);
            }
        } catch (error) {
            console.error('Failed to parse message:', error.message);
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected.');
        // Remove client from the map when they disconnect
        clients.forEach((client, email) => {
            if (client === ws) {
                clients.delete(email);
            }
        });
    });

    ws.on('error', error => {
        console.error('WebSocket error:', error);
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`WebSocket server is listening on port ${PORT}`);
});
