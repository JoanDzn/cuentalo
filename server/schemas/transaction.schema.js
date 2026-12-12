import { z } from 'zod';

// Topes realistas: evitan valores extremos (1e308) que desbordan sumas a Infinity en agregaciones y métricas
export const MAX_TRANSACTION_AMOUNT = 1_000_000_000_000; // 1 billón (cubre montos en Bs)
export const MAX_RATE_VALUE = 10_000_000;

const amountSchema = z.number().finite().positive("El monto debe ser positivo").max(MAX_TRANSACTION_AMOUNT, "El monto es demasiado grande");

export const transactionSchema = z.object({
    amount: amountSchema,
    description: z.string().min(1, "La descripción es requerida").max(100, "La descripción es muy larga").trim(),
    category: z.string().trim().min(1, "La categoría es requerida").max(50, "La categoría es muy larga"),
    date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, "Fecha inválida (usa YYYY-MM-DD)")
        .refine((v) => !Number.isNaN(new Date(v).getTime()), "Fecha inválida")
        .optional(),
    type: z.enum(['expense', 'income'], "El tipo debe ser 'expense' o 'income'"),
    originalAmount: amountSchema.optional(),
    originalCurrency: z.enum(['USD', 'VES']).optional(),
    rateType: z.enum(['bcv', 'euro', 'usdt']).nullable().optional(),
    rateValue: z.number().finite().positive().max(MAX_RATE_VALUE, "Tasa fuera de rango").optional(),
    tags: z.array(z.string().trim().max(30)).max(20).optional(),
    paymentMethod: z.enum(['cash', 'bank', 'card', 'crypto', 'other']).optional(),
    walletId: z.string().max(64).nullable().optional()
});
