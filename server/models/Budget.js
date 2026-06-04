import mongoose from 'mongoose';

const BudgetCategorySchema = new mongoose.Schema({
    name: { type: String, required: true },
    assignedAmount: { type: Number, required: true, min: 0 }
}, { _id: false });

const BudgetSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ }, // Format: 'YYYY-MM'
    expectedIncome: { type: Number, default: 0, min: 0 },
    categories: [BudgetCategorySchema]
}, { timestamps: true });

BudgetSchema.index({ userId: 1, month: 1 }, { unique: true });

export const Budget = mongoose.models.Budget || mongoose.model('Budget', BudgetSchema);
