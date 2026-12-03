import mongoose from 'mongoose';

const WalletSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    name: { type: String, required: true, trim: true },
    type: {
        type: String,
        enum: ['bank', 'crypto', 'cash', 'ewallet', 'other'],
        default: 'bank'
    },
    currency: {
        type: String,
        enum: ['USD', 'VES'],
        default: 'USD'
    },
    initialBalance: { type: Number, default: 0 },
    color: { type: String, default: '#10B981' },
    icon: { type: String, default: 'wallet' },
    institutionCode: { type: String, default: null },
    isDefault: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

WalletSchema.index({ userId: 1, isDeleted: 1 });

export const Wallet = mongoose.models.Wallet || mongoose.model('Wallet', WalletSchema);
