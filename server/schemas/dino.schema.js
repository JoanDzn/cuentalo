import { z } from 'zod';

export const dinoChatSchema = z.object({
    message: z
        .string()
        .trim()
        .min(1, 'Escribe un mensaje para Dino.')
        .max(2000, 'El mensaje es demasiado largo (máximo 2000 caracteres).'),
});

export const dinoConfirmSchema = z.object({
    actionId: z.string().trim().min(1, 'actionId requerido').max(120),
    decision: z.enum(['confirm', 'cancel']),
});

export const dinoUndoSchema = z.object({
    actionId: z.string().trim().min(1, 'actionId requerido').max(120),
});
