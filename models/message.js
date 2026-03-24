const mongoose = require('mongoose');
const { FileMessageModel, isFileDbEnabled } = require('../lib/file-db');

const messageSchema = new mongoose.Schema(
    {
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'user',
            required: true
        },
        receiver: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'user',
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true
        },
        status: {
            type: String,
            enum: ['sent', 'delivered', 'read'],
            default: 'sent'
        }
    },
    {
        timestamps: true
    }
);

messageSchema.index({ sender: 1, receiver: 1, createdAt: -1 });
messageSchema.index({ receiver: 1, status: 1 });

const MessageModel = mongoose.model('message', messageSchema);

module.exports = new Proxy(MessageModel, {
    get(target, prop, receiver) {
        if (isFileDbEnabled() && typeof FileMessageModel[prop] !== 'undefined') {
            return FileMessageModel[prop];
        }

        return Reflect.get(target, prop, receiver);
    }
});
