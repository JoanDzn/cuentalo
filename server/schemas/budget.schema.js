import { z } from 'zod';

export const budgetCategorySchema = z.object({
    name: z.string().min(1, "El nombre de la categoría es requerido"),
    assignedAmount: z.number().min(0, "El monto asignado no puede ser negativo")
});

export const budgetSchema = z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/, "El mes debe tener formato YYYY-MM"),
    expectedIncome: z.number().min(0).optional(),
    categories: z.array(budgetCategorySchema).optional()
});
