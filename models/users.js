const mongoose = require('mongoose');
const { FileUserModel, isFileDbEnabled } = require('../lib/file-db');

const userSchema = mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true
        },
        password: {
            type: String,
            required: true
        },
        profilepic: {
            type: String,
            default: 'default.jpg'
        }
    },
    {
        timestamps: true
    }
);

const UserModel = mongoose.model('user', userSchema);

module.exports = new Proxy(UserModel, {
    get(target, prop, receiver) {
        if (isFileDbEnabled() && typeof FileUserModel[prop] !== 'undefined') {
            return FileUserModel[prop];
        }

        return Reflect.get(target, prop, receiver);
    }
});
