const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataDir, 'dev-db.json');

function ensureStore() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(dataFile)) {
        fs.writeFileSync(
            dataFile,
            JSON.stringify(
                {
                    users: [],
                    messages: []
                },
                null,
                2
            )
        );
    }
}

function readStore() {
    ensureStore();
    return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}

function writeStore(store) {
    ensureStore();
    fs.writeFileSync(dataFile, JSON.stringify(store, null, 2));
}

function isFileDbEnabled() {
    return process.env.USE_FILE_DB === 'true';
}

function createId() {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

class Query {
    constructor(items) {
        this.items = items;
    }

    select(fields) {
        const keys = fields.split(/\s+/).filter(Boolean);
        this.items = this.items.map((item) => {
            const selected = {};

            for (const key of keys) {
                selected[key] = item[key];
            }

            if (item._id) {
                selected._id = item._id;
            }

            return selected;
        });

        return this;
    }

    sort(sortSpec) {
        const [[field, direction]] = Object.entries(sortSpec);
        const multiplier = direction >= 0 ? 1 : -1;

        this.items = [...this.items].sort((left, right) => {
            if (left[field] < right[field]) {
                return -1 * multiplier;
            }

            if (left[field] > right[field]) {
                return 1 * multiplier;
            }

            return 0;
        });

        return Promise.resolve(this.items);
    }

    then(resolve, reject) {
        return Promise.resolve(this.items).then(resolve, reject);
    }
}

const FileUserModel = {
    async findOne(filter) {
        const store = readStore();
        return (
            store.users.find((user) =>
                Object.entries(filter).every(([key, value]) => user[key] === value)
            ) || null
        );
    },

    async create(payload) {
        const store = readStore();
        const now = new Date().toISOString();
        const user = {
            _id: createId(),
            username: payload.username,
            email: payload.email,
            password: payload.password,
            profilepic: payload.profilepic || 'default.jpg',
            createdAt: now,
            updatedAt: now
        };

        store.users.push(user);
        writeStore(store);
        return user;
    },

    async findById(id) {
        const store = readStore();
        return store.users.find((user) => user._id === String(id)) || null;
    },

    find(filter) {
        const store = readStore();
        const items = store.users.filter((user) => {
            if (filter._id && filter._id.$ne) {
                return user._id !== String(filter._id.$ne);
            }

            return Object.entries(filter).every(([key, value]) => user[key] === value);
        });

        return new Query(items);
    }
};

const FileMessageModel = {
    async create(payload) {
        const store = readStore();
        const now = new Date().toISOString();
        const message = {
            _id: createId(),
            sender: String(payload.sender),
            receiver: String(payload.receiver),
            text: payload.text,
            status: payload.status || 'sent',
            createdAt: now,
            updatedAt: now
        };

        store.messages.push(message);
        writeStore(store);
        return message;
    },

    find(filter) {
        const store = readStore();
        const items = store.messages.filter((message) => {
            if (filter.$or) {
                return filter.$or.some((condition) =>
                    Object.entries(condition).every(([key, value]) => message[key] === String(value))
                );
            }

            return Object.entries(filter).every(([key, value]) => message[key] === String(value));
        });

        return new Query(items);
    }
};

module.exports = {
    FileUserModel,
    FileMessageModel,
    isFileDbEnabled
};
