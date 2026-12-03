import mongoose from 'mongoose';

const DinoActionSchema = new mongoose.Schema({
    actionId: { type: String, required: true },
    toolName: { type: String, required: true },
    kind: {
        type: String,
        enum: ['transaction', 'transfer', 'wallet', 'budget', 'recurring', 'goal', 'memory'],
        default: 'transaction'
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    amountLabel: { type: String, default: '' },
    direction: { type: String, enum: ['income', 'expense', 'neutral'], default: 'neutral' },
    status: { type: String, enum: ['executed', 'undoing', 'undone'], default: 'executed' },
    undoData: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now }
}, { _id: false });

const DinoPendingActionSchema = new mongoose.Schema({
    actionId: { type: String, required: true },
    toolName: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    details: [{ label: String, value: String }],
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['pending', 'processing', 'confirmed', 'cancelled'], default: 'pending' },
    resolvedText: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
}, { _id: false });

const DinoCardSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: ['metrics', 'categories', 'wallets', 'simulation', 'transactions', 'budget'],
        required: true
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    data: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const DinoMessageSchema = new mongoose.Schema({
    id: { type: String, required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    actions: { type: [DinoActionSchema], default: [] },
    pendingActions: { type: [DinoPendingActionSchema], default: [] },
    cards: { type: [DinoCardSchema], default: [] },
    mode: { type: String, enum: ['ai', 'local', 'system'], default: 'ai' },
    createdAt: { type: Date, default: Date.now }
}, { _id: false });

const DinoConversationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    messages: { type: [DinoMessageSchema], default: [] },
    memoryNotes: { type: [String], default: [] },
    updatedAt: { type: Date, default: Date.now }
});

export const DinoConversation =
    mongoose.models.DinoConversation ||
    mongoose.model('DinoConversation', DinoConversationSchema);
