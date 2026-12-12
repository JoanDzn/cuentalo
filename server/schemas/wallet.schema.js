import { z } from 'zod';

export const walletSchema = z.object({
    name: z.string().min(1, "El nombre de la cuenta es requerido").max(50, "Nombre demasiado largo").trim(),
    type: z.enum(['bank', 'crypto', 'cash', 'ewallet', 'other']).optional().default('bank'),
    currency: z.enum(['USD', 'VES']).optional().default('USD'),
    initialBalance: z.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000).optional().default(0),
    color: z.string().max(32).optional().default('#10B981'),
    icon: z.string().max(32).optional().default('wallet'),
    institutionCode: z.string().max(64).nullable().optional(),
    isDefault: z.boolean().optional().default(false)
});

// Separate partial schema without `.default()` so PATCH/PUT omits untouched fields cleanly
export const walletUpdateSchema = z.object({
    name: z.string().min(1, "El nombre de la cuenta es requerido").max(50, "Nombre demasiado largo").trim().optional(),
    type: z.enum(['bank', 'crypto', 'cash', 'ewallet', 'other']).optional(),
    currency: z.enum(['USD', 'VES']).optional(),
    initialBalance: z.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000).optional(),
    color: z.string().max(32).optional(),
    icon: z.string().max(32).optional(),
    institutionCode: z.string().max(64).nullable().optional(),
    isDefault: z.boolean().optional()
});
