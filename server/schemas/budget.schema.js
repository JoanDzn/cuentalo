import { z } from 'zod';

export const budgetCategorySchema = z.object({
    name: z.string().min(1, "El nombre de la categoría es requerido").max(60).trim(),
    assignedAmount: z.number().finite().min(0, "El monto asignado no puede ser negativo").max(1_000_000_000_000)
});

export const budgetSchema = z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/, "El mes debe tener formato YYYY-MM").optional(),
    expectedIncome: z.number().finite().min(0).max(1_000_000_000_000).optional(),
    categories: z.array(budgetCategorySchema).max(50).optional()
});
