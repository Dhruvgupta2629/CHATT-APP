const mongoose = require('mongoose');
const config = require('config');
const dbgr = require('debug')('development:mongoose');

const isProduction = process.env.NODE_ENV === 'production';

function getBaseMongoUri() {
    if (process.env.MONGODB_URI) {
        return process.env.MONGODB_URI.trim();
    }

    if (!isProduction && config.has('MONGODB_URI')) {
        return String(config.get('MONGODB_URI')).trim();
    }

    if (isProduction) {
        throw new Error(
            'MongoDB URI is missing in production. Set MONGODB_URI in your deployment environment variables.'
        );
    }

    throw new Error('MongoDB URI is missing. Set MONGODB_URI in environment variables or config.');
}

function getMongoConfigSource() {
    if (process.env.MONGODB_URI) {
        return 'environment variable MONGODB_URI';
    }

    if (!isProduction && config.has('MONGODB_URI')) {
        return 'config/development.json';
    }

    return 'unknown source';
}

function buildMongoUri(baseUri) {
    const dbName = (process.env.MONGODB_DB_NAME || 'ChatApp').trim();

    if (/\/[^/?]+(\?|$)/.test(baseUri)) {
        return baseUri;
    }

    const [uriWithoutQuery, query = ''] = baseUri.split('?');
    const normalizedUri = uriWithoutQuery.endsWith('/') ? uriWithoutQuery : `${uriWithoutQuery}/`;

    return `${normalizedUri}${dbName}${query ? `?${query}` : ''}`;
}

async function connectToDatabase() {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    const mongoUri = buildMongoUri(getBaseMongoUri());

    try {
        await mongoose.connect(mongoUri, {
            serverSelectionTimeoutMS: 10000
        });
        process.env.USE_FILE_DB = 'false';
        dbgr('connected');
        return mongoose.connection;
    } catch (error) {
        const isConnectivityError =
            error.name === 'MongooseServerSelectionError' ||
            error.message.includes('ECONNREFUSED') ||
            error.message.includes('ENOTFOUND');

        if (!isProduction && isConnectivityError) {
            process.env.USE_FILE_DB = 'true';
            dbgr(`Mongo unavailable, using file db fallback: ${error.message}`);
            return null;
        }

        throw error;
    }
}

mongoose.connection.on('error', (error) => {
    dbgr(error);
});

module.exports = connectToDatabase;
module.exports.mongoUri = function getMongoUri() {
    return buildMongoUri(getBaseMongoUri());
};
module.exports.getMongoConfigSource = getMongoConfigSource;
