import crypto from 'crypto';
import { DinoConversation } from '../models/DinoConversation.js';
import { runDinoTurn, buildContextualSuggestions } from '../services/dinoAgentService.js';
import { executePendingAction, undoExecutedAction } from '../services/dinoTools.js';

const MAX_STORED_MESSAGES = 40;

// Strip internal server payloads before returning messages to the browser
function serializeMessage(msg) {
    const m = typeof msg?.toObject === 'function' ? msg.toObject() : msg;
    return {
        id: m.id,
        role: m.role,
        content: m.content,
        mode: m.mode || 'ai',
        createdAt: m.createdAt,
        cards: Array.isArray(m.cards) ? m.cards : [],
        actions: (m.actions || []).map((a) => ({
            actionId: a.actionId,
            toolName: a.toolName,
            kind: a.kind,
            title: a.title,
            subtitle: a.subtitle,
            amountLabel: a.amountLabel,
            direction: a.direction,
            status: a.status === 'undoing' ? 'executed' : a.status,
            canUndo: Boolean(a.undoData) && a.status === 'executed',
            createdAt: a.createdAt,
        })),
        pendingActions: (m.pendingActions || []).map((p) => ({
            actionId: p.actionId,
            toolName: p.toolName,
            title: p.title,
            description: p.description,
            details: p.details || [],
            status: p.status === 'processing' ? 'pending' : p.status,
            resolvedText: p.resolvedText || '',
            createdAt: p.createdAt,
        })),
    };
}

// Atomic upsert prevents E11000 duplicate key race when two tabs open Dino simultaneously
async function getOrCreateConversation(userId) {
    return await DinoConversation.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId, messages: [], memoryNotes: [], updatedAt: new Date() } },
        { upsert: true, returnDocument: 'after' }
    );
}

export const dinoController = {
    async getHistory(req, res) {
        try {
            const [conv, suggestions] = await Promise.all([
                getOrCreateConversation(req.user._id),
                buildContextualSuggestions(req.user._id),
            ]);

            return res.json({
                messages: conv.messages.map(serializeMessage),
                memoryNotes: conv.memoryNotes || [],
                suggestions,
            });
        } catch (error) {
            console.error('[Dino] Error loading history:', error);
            return res.status(500).json({ message: 'No se pudo cargar la conversación con Dino.' });
        }
    },

    async chat(req, res) {
        try {
            const message = String(req.body?.message || '').trim();
            if (!message) {
                return res.status(400).json({ message: 'Escribe un mensaje para Dino.' });
            }
            const conv = await getOrCreateConversation(req.user._id);

            const userMsg = {
                id: crypto.randomUUID(),
                role: 'user',
                content: message,
                actions: [],
                pendingActions: [],
                cards: [],
                mode: 'system',
                createdAt: new Date(),
            };

            const turnResult = await runDinoTurn({
                user: req.user,
                conversation: conv,
                message,
            });

            const assistantMsg = {
                id: crypto.randomUUID(),
                role: 'assistant',
                content: turnResult.reply,
                actions: turnResult.executedActions || [],
                pendingActions: turnResult.pendingActions || [],
                cards: turnResult.cards || [],
                mode: turnResult.mode || 'ai',
                createdAt: new Date(),
            };

            // Atomic $push + $slice avoids Mongoose VersionError on concurrent messages
            await DinoConversation.updateOne(
                { userId: req.user._id },
                {
                    $push: {
                        messages: {
                            $each: [userMsg, assistantMsg],
                            $slice: -MAX_STORED_MESSAGES,
                        },
                    },
                    $set: {
                        memoryNotes: Array.isArray(conv.memoryNotes) ? conv.memoryNotes.slice(-10) : [],
                        updatedAt: new Date(),
                    },
                }
            );

            return res.json({
                userMessage: serializeMessage(userMsg),
                assistantMessage: serializeMessage(assistantMsg),
                didMutateData: Boolean(turnResult.didMutateData),
                mode: turnResult.mode,
            });
        } catch (error) {
            console.error('[Dino] Chat error:', error);
            return res.status(500).json({ message: 'Dino tuvo un problema procesando tu mensaje. Intenta de nuevo.' });
        }
    },

    async confirmAction(req, res) {
        try {
            const { actionId, decision } = req.body;
            if (!actionId || typeof actionId !== 'string') {
                return res.status(400).json({ message: 'ID de acción inválido.' });
            }

            if (decision === 'cancel') {
                const cancelled = await DinoConversation.findOneAndUpdate(
                    {
                        userId: req.user._id,
                        messages: { $elemMatch: { pendingActions: { $elemMatch: { actionId, status: 'pending' } } } },
                    },
                    {
                        $set: {
                            'messages.$[].pendingActions.$[p].status': 'cancelled',
                            'messages.$[].pendingActions.$[p].resolvedText': 'Acción cancelada.',
                            updatedAt: new Date(),
                        },
                    },
                    { arrayFilters: [{ 'p.actionId': actionId, 'p.status': 'pending' }], returnDocument: 'after' }
                );

                if (!cancelled) {
                    const exists = await DinoConversation.exists({ userId: req.user._id, 'messages.pendingActions.actionId': actionId });
                    return res.status(exists ? 409 : 404).json({
                        message: exists ? 'Esta acción ya fue procesada.' : 'Acción pendiente no encontrada.',
                    });
                }

                return res.json({
                    status: 'cancelled',
                    message: 'Listo, cancelé el cambio.',
                    didMutateData: false,
                });
            }

            // Atomically claim the pending action (pending -> processing) to block double-clicks / concurrent retries
            const claimed = await DinoConversation.findOneAndUpdate(
                {
                    userId: req.user._id,
                    messages: { $elemMatch: { pendingActions: { $elemMatch: { actionId, status: 'pending' } } } },
                },
                {
                    $set: {
                        'messages.$[].pendingActions.$[p].status': 'processing',
                        updatedAt: new Date(),
                    },
                },
                { arrayFilters: [{ 'p.actionId': actionId, 'p.status': 'pending' }], returnDocument: 'before' }
            ).lean();

            if (!claimed) {
                const exists = await DinoConversation.exists({ userId: req.user._id, 'messages.pendingActions.actionId': actionId });
                return res.status(exists ? 409 : 404).json({
                    message: exists ? 'Esta acción ya fue procesada.' : 'Acción pendiente no encontrada.',
                });
            }

            let targetPending = null;
            for (const msg of claimed.messages || []) {
                const found = (msg.pendingActions || []).find((p) => p.actionId === actionId);
                if (found) {
                    targetPending = found;
                    break;
                }
            }

            if (!targetPending) {
                return res.status(404).json({ message: 'Acción pendiente no encontrada.' });
            }

            try {
                const result = await executePendingAction(req.user._id, targetPending);
                await DinoConversation.updateOne(
                    { userId: req.user._id },
                    {
                        $set: {
                            'messages.$[].pendingActions.$[p].status': 'confirmed',
                            'messages.$[].pendingActions.$[p].resolvedText': result.message,
                            updatedAt: new Date(),
                        },
                    },
                    { arrayFilters: [{ 'p.actionId': actionId }] }
                );

                return res.json({
                    status: 'confirmed',
                    message: result.message,
                    didMutateData: Boolean(result.didMutateData),
                });
            } catch (execErr) {
                // Revert processing lock back to pending so user can retry or inspect
                await DinoConversation.updateOne(
                    { userId: req.user._id },
                    {
                        $set: {
                            'messages.$[].pendingActions.$[p].status': 'pending',
                            updatedAt: new Date(),
                        },
                    },
                    { arrayFilters: [{ 'p.actionId': actionId, 'p.status': 'processing' }] }
                ).catch(() => {});
                throw execErr;
            }
        } catch (error) {
            console.error('[Dino] Confirm action error:', error);
            return res.status(400).json({ message: error.message || 'No se pudo aplicar la acción.' });
        }
    },

    async undoAction(req, res) {
        try {
            const { actionId } = req.body;
            if (!actionId || typeof actionId !== 'string') {
                return res.status(400).json({ message: 'ID de acción inválido.' });
            }

            // Atomically claim the executed action (executed -> undoing) to prevent double undo
            const claimed = await DinoConversation.findOneAndUpdate(
                {
                    userId: req.user._id,
                    messages: { $elemMatch: { actions: { $elemMatch: { actionId, status: 'executed' } } } },
                },
                {
                    $set: {
                        'messages.$[].actions.$[a].status': 'undoing',
                        updatedAt: new Date(),
                    },
                },
                { arrayFilters: [{ 'a.actionId': actionId, 'a.status': 'executed' }], returnDocument: 'before' }
            ).lean();

            if (!claimed) {
                const exists = await DinoConversation.exists({ userId: req.user._id, 'messages.actions.actionId': actionId });
                return res.status(exists ? 409 : 404).json({
                    message: exists ? 'Esta acción ya fue deshecha.' : 'Acción no encontrada.',
                });
            }

            let targetAction = null;
            for (const msg of claimed.messages || []) {
                const found = (msg.actions || []).find((a) => a.actionId === actionId);
                if (found) {
                    targetAction = found;
                    break;
                }
            }

            if (!targetAction) {
                return res.status(404).json({ message: 'Acción no encontrada.' });
            }

            try {
                const result = await undoExecutedAction(req.user._id, targetAction);
                await DinoConversation.updateOne(
                    { userId: req.user._id },
                    {
                        $set: {
                            'messages.$[].actions.$[a].status': 'undone',
                            updatedAt: new Date(),
                        },
                    },
                    { arrayFilters: [{ 'a.actionId': actionId }] }
                );

                return res.json({
                    status: 'undone',
                    message: result.message,
                    didMutateData: Boolean(result.didMutateData),
                });
            } catch (undoErr) {
                await DinoConversation.updateOne(
                    { userId: req.user._id },
                    {
                        $set: {
                            'messages.$[].actions.$[a].status': 'executed',
                            updatedAt: new Date(),
                        },
                    },
                    { arrayFilters: [{ 'a.actionId': actionId, 'a.status': 'undoing' }] }
                ).catch(() => {});
                throw undoErr;
            }
        } catch (error) {
            console.error('[Dino] Undo action error:', error);
            return res.status(400).json({ message: error.message || 'No se pudo deshacer la acción.' });
        }
    },

    async clearHistory(req, res) {
        try {
            await DinoConversation.findOneAndUpdate(
                { userId: req.user._id },
                {
                    $set: { messages: [], updatedAt: new Date() },
                    $setOnInsert: { userId: req.user._id, memoryNotes: [] },
                },
                { upsert: true }
            );

            const suggestions = await buildContextualSuggestions(req.user._id);
            return res.json({ ok: true, suggestions });
        } catch (error) {
            console.error('[Dino] Clear history error:', error);
            return res.status(500).json({ message: 'No se pudo reiniciar la conversación.' });
        }
    },
};
