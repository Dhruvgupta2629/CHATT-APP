const express = require('express');
require('dotenv').config();
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');
const path = require('path');
const socket = require('socket.io');
const http = require('http');
const connectToDatabase = require('./config/mongoose-connection');
const usermodule = require('./models/users');
const Message = require('./models/message');
const flash = require('connect-flash');
const session = require('express-session');
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || process.env.JWT_KEY || process.env.JWt_KEY;
const SESSION_SECRET = process.env.SESSION_SECRET || process.env.JWT_SECRET || 'change-me-in-production';
const isProduction = process.env.NODE_ENV === 'production';

const users = {};
const server = http.createServer(app);
const io = socket(server);

if (!JWT_SECRET) {
    throw new Error('JWT secret is missing. Set JWT_SECRET in your .env file.');
}

app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');
app.use(cookieParser());
app.use(
    session({
        secret: SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
            maxAge: 60000,
            secure: isProduction,
            sameSite: 'lax'
        }
    })
);
app.use(flash());
app.use((req, res, next) => {
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');
    next();
});

app.get('/flash', function (req, res) {
    req.flash('error', 'Already Register');
    res.redirect('/');
});

app.get('/healthz', (req, res) => {
    res.status(200).json({ ok: true });
});

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('addUser', (userId) => {
        users[userId] = socket.id;
        console.log('Users:', users);
    });

    socket.on('sendMessage', async ({ senderId, receiverId, message }) => {
        try {
            const text = message ? message.trim() : '';

            if (!senderId || !receiverId || !text) {
                return;
            }

            const savedMessage = await Message.create({
                sender: senderId,
                receiver: receiverId,
                text
            });

            const messagePayload = {
                _id: savedMessage._id,
                senderId: String(savedMessage.sender),
                receiverId: String(savedMessage.receiver),
                text: savedMessage.text,
                status: savedMessage.status,
                createdAt: savedMessage.createdAt
            };

            socket.emit('messageSent', messagePayload);

            const receiverSocketId = users[receiverId];
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('receiveMessage', messagePayload);
            }
        } catch (error) {
            console.error('sendMessage error:', error);
            socket.emit('messageError', 'Unable to send message right now');
        }
    });

    socket.on('disconnect', () => {
        for (let userId in users) {
            if (users[userId] === socket.id) {
                delete users[userId];
            }
        }
        console.log('User disconnected');
    });
});


app.get('/', (req, res) => {
    if (req.cookies.token) {
        return res.redirect('/chat');
    }

    res.render('register');
});

app.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        const normalizedEmail = email ? email.trim().toLowerCase() : '';
        const normalizedUsername = username ? username.trim() : '';

        if (!normalizedUsername || !normalizedEmail || !password) {
            req.flash('error', 'All fields are required');
            return res.redirect('/');
        }

        const user = await usermodule.findOne({ email: normalizedEmail });

        if (user) {
            req.flash('error', 'Already registered');
            return res.redirect('/');
        }

        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(password, salt);
        const createdUser = await usermodule.create({
            username: normalizedUsername,
            email: normalizedEmail,
            password: hash
        });

        const token = jwt.sign({ email: createdUser.email, userid: createdUser._id }, JWT_SECRET);
        res.cookie('token', token, { httpOnly: true });
        req.flash('success', 'Account created successfully');
        return res.redirect('/chat');
    } catch (error) {
        console.error(error);
        req.flash('error', 'Unable to create account right now');
        return res.redirect('/');
    }
});

app.get('/login', (req, res) => {
    if (req.cookies.token) {
        return res.redirect('/chat');
    }

    res.render('login');
});

app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const normalizedEmail = email ? email.trim().toLowerCase() : '';

        if (!normalizedEmail || !password) {
            req.flash('error', 'Email and password are required');
            return res.redirect('/login');
        }

        const user = await usermodule.findOne({ email: normalizedEmail });
        if (!user) {
            req.flash('error', 'Invalid email or password');
            return res.redirect('/login');
        }

        const result = await bcrypt.compare(password, user.password);
        if (!result) {
            req.flash('error', 'Invalid email or password');
            return res.redirect('/login');
        }

        const token = jwt.sign({ email: user.email, userid: user.id }, JWT_SECRET);
        res.cookie('token', token, { httpOnly: true });
        req.flash('success', 'Login successful');
        return res.redirect('/chat');
    } catch (error) {
        console.error(error);
        req.flash('error', 'Unable to login right now');
        return res.redirect('/login');
    }
});

app.get('/chat', isLoggedIn, async (req, res) => {
    const user = await usermodule.findById(req.user.userid);

    if (!user) {
        res.clearCookie('token');
        req.flash('error', 'User not found. Please login again.');
        return res.redirect('/login');
    }

    const contacts = await usermodule
        .find({ _id: { $ne: user._id } })
        .select('username email profilepic')
        .sort({ username: 1 });

    res.render('home', { user, contacts });
});

app.get('/api/messages/:userId', isLoggedIn, async (req, res) => {
    try {
        const currentUserId = req.user.userid;
        const otherUserId = req.params.userId;

        const messages = await Message.find({
            $or: [
                { sender: currentUserId, receiver: otherUserId },
                { sender: otherUserId, receiver: currentUserId }
            ]
        }).sort({ createdAt: 1 });

        return res.json({ messages });
    } catch (error) {
        console.error('fetch messages error:', error);
        return res.status(500).json({ error: 'Unable to fetch messages' });
    }
});

app.get('/logout', (req, res) => {
    res.clearCookie('token');
    req.flash('success', 'Logged out successfully');
    res.redirect('/login');
});

function isLoggedIn(req, res, next) {
    const token = req.cookies.token;
    const expectsJson = req.path.startsWith('/api/') || req.xhr || req.headers.accept?.includes('application/json');

    if (!token) {
        if (expectsJson) {
            return res.status(401).json({ error: 'Please login first' });
        }

        req.flash('error', 'Please login first');
        return res.redirect('/login');
    }

    try {
        const data = jwt.verify(token, JWT_SECRET);
        req.user = data;
        next();
    } catch (error) {
        res.clearCookie('token');

        if (expectsJson) {
            return res.status(401).json({ error: 'Session expired. Please login again.' });
        }

        req.flash('error', 'Session expired. Please login again.');
        return res.redirect('/login');
    }
}

async function startServer() {
    try {
        await connectToDatabase();
        if (process.env.USE_FILE_DB === 'true') {
            console.warn('MongoDB is unavailable. Running with local file storage in data/dev-db.json.');
        }
        server.listen(PORT, function () {
            console.log(`server is running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Unable to start server.', error.message);
        if (error.message.includes('MongoDB URI is missing')) {
            console.error('Set MONGODB_URI in your .env file, deployment environment, or config/development.json.');
        } else if (error.name === 'MongooseServerSelectionError' || error.message.includes('ECONNREFUSED')) {
            console.error(
                `MongoDB is not reachable at ${connectToDatabase.mongoUri()} (from ${connectToDatabase.getMongoConfigSource()}).`
            );
            console.error('Start MongoDB locally or update MONGODB_URI to a working database connection string.');
        }
        process.exit(1);
    }
}

startServer();
