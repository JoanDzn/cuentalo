import mongoose from 'mongoose';

// NOTE: Do NOT enable global `mongoose.set('sanitizeFilter', true)` in Mongoose 9:
// it wraps trusted server-side operators like `{ $gte: since }` in `$eq` and causes CastErrors.
// User input sanitization is enforced at the Express boundary (`stripMongoOperators` + Zod).

const cached = { conn: null, promise: null };

if (!global.mongoose) {
    global.mongoose = cached;
}

async function connectDB() {
    const MONGODB_URI = process.env.MONGODB_URI;

    if (!MONGODB_URI) {
        console.error('❌ MONGODB_URI is not defined in environment variables');
        throw new Error('MONGODB_URI environment variable is missing');
    }

    // Verify underlying socket is actually connected (readyState === 1) before reusing in serverless
    if (global.mongoose.conn && mongoose.connection.readyState === 1) {
        return global.mongoose.conn;
    }

    if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
        global.mongoose.conn = null;
        global.mongoose.promise = null;
    }

    if (!global.mongoose.promise) {
        const opts = {
            bufferCommands: false,
            serverSelectionTimeoutMS: 8000,
        };

        global.mongoose.promise = mongoose.connect(MONGODB_URI, opts).then((mongooseInstance) => {
            console.log('✅ MongoDB Connected Successfully');
            return mongooseInstance;
        });
    }

    try {
        global.mongoose.conn = await global.mongoose.promise;
    } catch (e) {
        global.mongoose.promise = null;
        global.mongoose.conn = null;
        console.error('❌ MongoDB Connection Error:', e);
        throw e;
    }

    return global.mongoose.conn;
}

export default connectDB;
