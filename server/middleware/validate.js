import { z } from 'zod';

export const validate = (schema) => (req, res, next) => {
    try {
        // Assign parsed output back to req.body to strip unknown fields (prevents mass assignment)
        req.body = schema.parse(req.body);
        next();
    } catch (e) {
        if (e instanceof z.ZodError) {
            const issues = Array.isArray(e.issues) ? e.issues : (Array.isArray(e.errors) ? e.errors : []);
            return res.status(400).json({
                message: 'Error de validación',
                errors: issues.map((err) => ({
                    field: Array.isArray(err.path) ? err.path.join('.') : '',
                    error: err.message
                }))
            });
        }
        return res.status(500).json({ message: 'Error interno de validación' });
    }
};
