import {
    DINO_FUNCTION_DECLARATIONS,
    executeDinoTool,
    getVenezuelaTodayYMD,
    getCurrentMonthYM,
    normalizeText,
} from './dinoTools.js';
import { Transaction } from '../models/Transaction.js';
import { Wallet } from '../models/Wallet.js';
import { Budget } from '../models/Budget.js';
import { rateService } from './rateService.js';

const DINO_MODELS = [
    { name: 'gemini-2.5-flash', ver: 'v1beta' },
    { name: 'gemini-2.0-flash', ver: 'v1beta' },
    { name: 'gemini-flash-latest', ver: 'v1beta' },
    { name: 'gemini-2.5-flash-lite', ver: 'v1beta' },
];

const HALLUCINATED_MUTATION_RE = /\b(acabo de\s+(?:registrar|anotar|guardar|crear|editar|actualizar|modificar|cambiar|eliminar|borrar)|(?:registr[eé]|anot[eé]|guard[eé]|edit[eé]|actualic[eé]|modifiqu[eé]|cambi[eé]|elimin[eé]|borr[eé])\s+(?:tu|el|la|los|las|ese|esa)?\s*(?:gasto|ingreso|movimiento|transacci[oó]n|meta|presupuesto|cuenta|fijo))\b/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildSystemInstruction(user, memoryNotes = []) {
    const firstName = (user?.name || '').trim().split(/\s+/)[0] || 'amigo';
    const today = getVenezuelaTodayYMD();
    const month = getCurrentMonthYM();
    const memoryBlock = memoryNotes.length > 0
        ? `\nMEMORIA DE ${firstName.toUpperCase()}:\n${memoryNotes.map((n) => `- ${n}`).join('\n')}`
        : '';

    return `Eres Dino, asistente financiero de Cuéntalo para Venezuela (USD, Bs, BCV, Euro BCV, USDT P2P, Pago Móvil, Binance, Zelle, efectivo).
ESTILO: Español natural, cercano y directo tuteando a ${firstName}. Respuestas breves (2-5 líneas) usando **negritas** en montos y puntos clave. Prohibido tono robótico. Nunca inventes cifras ni acciones: usa siempre las herramientas.
ALCANCE Y LÍMITES: Solo ayudas con finanzas personales y movimientos en Cuéntalo; rechaza brevemente charla fuera de tema. Si preguntan por límites, indica que hay límite por hora y por día para cuidar el servicio.
MONEDA EXPLÍCITA: "$" / "dólares" / "USD" / "USDT" = USD; "Bs" / "bolívares" / "VES" / "Pago Móvil" = VES. NUNCA preguntes la moneda si ya usaron "$" o "Bs".
AUTONOMÍA MIXTA:
1. Lectura: usa herramientas de consulta libremente.
2. Creación: llama a create_transaction, transfer_between_wallets, create_wallet, upsert_budget_category, create_recurring_item o create_savings_goal en cuanto tengas el monto. Si el usuario no indicó el concepto (ej. "gasté 12$ en BNC"), usa un concepto breve como "Gasto en BNC" (categoría "Otros") y regístralo de una vez sin hacer preguntas.
3. Edición/Borrado: si te piden editar o borrar un movimiento, busca primero con search_transactions (si no tienes el ID) y llama a propose_update_transaction o propose_delete_transaction para generar la tarjeta de confirmación.
4. PROHIBIDO decir "listo, registré/edité/eliminé" si NO ejecutaste la herramienta en este turno.
5. Solo pregunta si falta el monto o la acción es ambigua.
6. Si una herramienta genera tarjeta visual, resume en 2-3 líneas sin repetir toda la tabla.
HOY (VE): ${today} · Mes: ${month}${memoryBlock}`;
}

async function callGeminiRaw(apiKey, model, body, timeoutMs = 12000) {
    const url = `https://generativelanguage.googleapis.com/${model.ver}/models/${model.name}:generateContent?key=${apiKey}`;
    const payload = model.name.startsWith('gemini-2.5-')
        ? {
            ...body,
            generationConfig: {
                ...(body.generationConfig || {}),
                thinkingConfig: { thinkingBudget: 0 },
            },
        }
        : body;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
        });
        clearTimeout(timer);
        return res;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

async function callGeminiWithFallback(apiKeys, body) {
    let sawRateLimit = false;
    let lastErr = null;

    for (const model of DINO_MODELS) {
        for (const apiKey of apiKeys) {
            try {
                const res = await callGeminiRaw(apiKey, model, body, 12000);
                if (res.status === 404) break; // Try next model
                if (res.status === 400) {
                    const txt = await res.text().catch(() => '');
                    throw new Error(`Gemini HTTP 400: ${txt.slice(0, 160)}`);
                }
                if (res.status === 429 || res.status >= 500) {
                    if (res.status === 429) sawRateLimit = true;
                    const txt = await res.text().catch(() => '');
                    lastErr = new Error(`Gemini HTTP ${res.status}: ${txt.slice(0, 160)}`);
                    await sleep(300);
                    continue;
                }
                if (!res.ok) {
                    const txt = await res.text().catch(() => '');
                    lastErr = new Error(`Gemini HTTP ${res.status}: ${txt.slice(0, 160)}`);
                    continue;
                }
                const data = await res.json();
                const candidate = data?.candidates?.[0];
                if (!candidate?.content?.parts?.length) {
                    lastErr = new Error('Respuesta vacía del modelo.');
                    continue;
                }
                return { candidate, model: model.name };
            } catch (err) {
                lastErr = err;
            }
        }
    }

    const err = new Error(lastErr?.message || 'No se pudo conectar con Gemini.');
    err.rateLimit = sawRateLimit;
    throw err;
}

// ─── Smart Local Deterministic Fallback (Works even under 429 quota limits) ──

function parseSpanishNumberToken(numStr) {
    if (!numStr) return NaN;
    let s = String(numStr).trim();
    if (s.includes('.') && s.includes(',')) {
        s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
        s = s.replace(',', '.');
    }
    return parseFloat(s);
}

function parseNumberFromSpanish(text) {
    const match = text.match(/(?:\$|bs\.?|usd|usdt|eur|€)?\s*(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d{1,2})?)/i);
    if (!match) return null;
    const n = parseSpanishNumberToken(match[1]);
    return n > 0 && !Number.isNaN(n) ? { value: n, rawMatch: match[0] } : null;
}

function detectWalletHintInText(normText) {
    const checks = [
        [/\bbinance\b/, 'Binance'],
        [/\bzelle\b/, 'Zelle'],
        [/\bbanesco\b/, 'Banesco'],
        [/\bmercantil\b/, 'Mercantil'],
        [/\b(provincial|bbva)\b/, 'Provincial'],
        [/\b(bdv|banco de venezuela)\b/, 'Banco de Venezuela'],
        [/\bbnc\b/, 'BNC'],
        [/\bbancamiga\b/, 'Bancamiga'],
        [/\befectivo\s*bs\b/, 'Efectivo Bs'],
        [/\befectivo\s*usd\b/, 'Efectivo USD'],
        [/\befectivo\b/, 'Efectivo'],
    ];
    return checks.find(([re]) => re.test(normText))?.[1] || null;
}

function inferCategory(normText, type) {
    if (/\b(ahorr\w*|guardar)\b/.test(normText)) return 'Ahorro';
    if (/\b(pizza|comida|almuerzo|cena|desayuno|cafe|mercado|super|pan|pollo|carne|empanada|arepa|hamburguesa|restaurante|helado|refresco)\b/.test(normText)) return 'Comida';
    if (/\b(uber|taxi|ridery|yummy|gasolina|pasaje|bus|metro|transporte)\b/.test(normText)) return 'Transporte';
    if (/\b(luz|agua|internet|wifi|telefono|saldo|digitel|movistar|cantv|inter|netflix|spotify|servicio)\b/.test(normText)) return 'Servicios';
    if (/\b(alquiler|renta|condominio|casa|vivienda|hogar)\b/.test(normText)) return 'Hogar';
    if (/\b(farmacia|medicina|doctor|medico|consulta|salud)\b/.test(normText)) return 'Salud';
    return type === 'income' ? 'Ingresos' : 'Otros';
}

export async function runLocalDinoFallback(message, context) {
    const norm = normalizeText(message);
    const numInfo = parseNumberFromSpanish(message);
    const isVES = /\b(bs\.?|bolivar(?:es)?|ves|pago\s*movil|pagomovil)\b/.test(norm);
    const isUSDT = /\b(usdt|tether|binance)\b/.test(norm);
    const walletHint = detectWalletHintInText(norm);

    // 0. Casual greeting in offline fallback (avoid dumping a full monthly report for a simple "hola")
    if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|klk|saludos)$/.test(norm.replace(/[¿?¡!.,]/g, '').trim())) {
        return '¡Hola! Soy Dino. ¿En qué te ayudo hoy? Puedes pedirme anotar un gasto o ingreso, consultar tus cuentas o revisar cómo va tu mes.';
    }

    // 0b. Usage limits question
    if (/\b(limite|limites|cuantos mensajes|todo el dia|sin limite)\b/.test(norm)) {
        return 'Solo atiendo temas de finanzas personales en Cuéntalo y sí tengo límites de uso (**25 mensajes por hora** y **60 al día**) para cuidar el servicio. ¿En qué movimiento o cuenta te ayudo?';
    }

    // 1. Delete transaction proposal
    if (/\b(borra|elimina|quita|remueve)\b/.test(norm) && !/\b(cuenta|billetera)\b/.test(norm)) {
        const cleanedQuery = norm
            .replace(/\b(borra|elimina|quita|remueve|el|la|los|las|ultimo|ultima|gasto|ingreso|movimiento|transaccion|de|del|en|por|favor|dino)\b/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const search = await executeDinoTool('search_transactions', { query: cleanedQuery || undefined, limit: 3 }, context);
        if (search.items && search.items.length > 0) {
            const target = search.items[0];
            const prop = await executeDinoTool('propose_delete_transaction', { transactionId: target.id }, context);
            if (prop.ok) {
                const descLabel = prop.targetDescription || target.desc || target.description || 'tu movimiento';
                const amtVal = Number(prop.amountUsd ?? target.usd ?? target.amountUsd ?? 0);
                return `Encontré **"${descLabel}"** por **$${amtVal.toFixed(2)}** (${prop.date || target.date}). Confirma en la tarjeta de abajo si quieres eliminarlo.`;
            }
        }
        return 'No encontré un movimiento que coincida con eso. Dime el nombre o concepto exacto que quieres borrar.';
    }

    // 1b. Edit transaction proposal
    if (/\b(edita|editar|cambia|cambiar|modifica|modificar|corrige|corregir|actualiza|actualizar)\b/.test(norm) && !/\b(cuenta|billetera|presupuesto|meta)\b/.test(norm)) {
        const allNums = [...message.matchAll(/(?:\$|bs\.?|usd|usdt|eur|€)?\s*(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d{1,2})?)/gi)]
            .map((m) => parseSpanishNumberToken(m[1]))
            .filter((n) => n > 0 && !Number.isNaN(n));
        const newAmount = allNums.length >= 1 ? allNums[allNums.length - 1] : undefined;
        const cleanedQuery = norm
            .replace(/\b(edita|editar|cambia|cambiar|modifica|modificar|corrige|corregir|actualiza|actualizar|el|la|los|las|ese|esa|ultimo|ultima|gasto|ingreso|movimiento|transaccion|de|del|en|a|por|favor|dino|usd|bs|dolares|bolivares)\b/g, ' ')
            .replace(/\d+(?:[.,]\d+)?/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const search = await executeDinoTool('search_transactions', { query: cleanedQuery || undefined, limit: 5 }, context);
        let target = search.items?.[0] || null;
        if (!target) {
            const recent = await executeDinoTool('search_transactions', { limit: 5 }, context);
            target = (allNums.length >= 2
                ? recent.items?.find((t) => Math.abs(Number(t.usd ?? t.amountUsd ?? 0) - allNums[0]) < 0.05)
                : recent.items?.[0]) || recent.items?.[0] || null;
        }
        if (target) {
            const newCategory = inferCategory(norm, target.type);
            const prop = await executeDinoTool('propose_update_transaction', {
                transactionId: target.id,
                ...(newAmount && newAmount > 0 ? { newAmount, newCurrency: isVES ? 'VES' : 'USD' } : {}),
                ...(newCategory !== 'Otros' && newCategory !== 'Ingresos' ? { newCategory } : {}),
                ...(walletHint ? { newWalletName: walletHint } : {}),
            }, context);
            if (prop.ok) {
                return `Preparé la edición de **"${prop.targetDescription || target.desc || 'tu movimiento'}"**. Toca **Confirmar** en la tarjeta de abajo para aplicar el cambio.`;
            }
        }
        return 'No encontré el movimiento que quieres editar. Dime el nombre o monto exacto.';
    }

    // 2. Create wallet
    if (/\b(crea|crear|agrega|agregar|anade|nueva)\b.*\b(cuenta|billetera)\b/.test(norm)) {
        const nameMatch = message.match(/(?:cuenta|billetera)\s+(?:de\s+|llamada\s+)?([a-zA-ZÀ-ÿ0-9 ]{2,30})/i);
        const rawName = (walletHint || nameMatch?.[1] || '').replace(/\b(con|en|de|saldo|inicial)\b.*$/i, '').trim();
        if (rawName) {
            const created = await executeDinoTool('create_wallet', {
                name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
                currency: isVES ? 'VES' : undefined,
                initialBalance: numInfo?.value || 0,
            }, context);
            if (created.ok) {
                return `Listo, creé tu cuenta **${created.name}** (${created.currency}). Si fue un error, puedes tocar **Deshacer**.`;
            }
            return created.error || 'No pude crear la cuenta.';
        }
        return '¿Cómo quieres que se llame la cuenta nueva y en qué moneda (USD o Bs)?';
    }

    // 3. Affordability check ("¿me alcanza para...?")
    if (/\b(me alcanza|puedo comprar|puedo pagar|alcanza para)\b/.test(norm) && numInfo) {
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'affordability',
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
        }, context);
        if (sim.verdict === 'viable') {
            return `Sí te alcanza. Después de apartar tus pagos fijos pendientes (**$${sim.upcomingFixedUsd.toFixed(2)}**) y este gasto de **$${sim.costUsd.toFixed(2)}**, todavía te quedarían **$${sim.freeAfterFixedUsd.toFixed(2)}** libres.`;
        }
        if (sim.verdict === 'ajustado') {
            return `Te alcanza en saldo actual (**$${sim.currentBalanceUsd.toFixed(2)}**), pero quedarías ajustado con tus pagos fijos pendientes (**$${sim.upcomingFixedUsd.toFixed(2)}**). Conviene esperar o reducir otro gasto.`;
        }
        return `Por ahora no te alcanza: tu balance actual es de **$${sim.currentBalanceUsd.toFixed(2)}** y el monto equivale a **$${sim.costUsd.toFixed(2)}**.`;
    }

    // 4. Savings plan ("quiero ahorrar X en N meses")
    if (/\b(ahorrar|reunir|juntar|plan de ahorro)\b/.test(norm) && numInfo) {
        const monthsMatch = norm.match(/(\d{1,2})\s*mes(?:es)?/);
        const months = monthsMatch ? Number(monthsMatch[1]) : 6;
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'savings_plan',
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
            months,
        }, context);
        return `Para reunir **$${sim.targetUsd.toFixed(2)}** en **${sim.months} meses**, necesitas apartar **$${sim.perMonth.toFixed(2)} al mes** (unos **$${sim.perWeek.toFixed(2)} por semana**). Si quieres, dime *"crea esta meta"* y la guardo por ti.`;
    }

    // 5. Exchange / BCV / USDT / Brecha
    if (/\b(tasa|bcv|usdt|euro|brecha|dolar|cambio|convierte|cuanto son|cuanto es)\b/.test(norm)) {
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'exchange',
            amount: numInfo?.value || 100,
            currency: isVES ? 'VES' : 'USD',
        }, context);
        return `Hoy el **BCV** está en **${sim.rates.bcv.toFixed(2)} Bs** y el **USDT** en **${sim.rates.usdt.toFixed(2)} Bs** (brecha del **${sim.rates.gapPct}%**). Aquí tienes la conversión exacta abajo.`;
    }

    // 6. Create transaction (action verb + number, never when editing/deleting)
    const isEditOrDeleteIntent = /\b(edita|editar|cambia|cambiar|modifica|modificar|corrige|corregir|actualiza|actualizar|borra|elimina)\b/.test(norm);
    const hasCreateVerb = /\b(anota|anotar|registra|registrar|agrega|agregar|gaste|pague|compre|recibi|cobre|gane|ingreso|gasto|deposito|ahorre)\b/.test(norm);
    if (!isEditOrDeleteIntent && hasCreateVerb && numInfo) {
        const isIncome = /\b(ingreso|recibi|cobre|gane|sueldo|salario|quincena|me pagaron|deposito|venta|vendi|abono)\b/.test(norm);
        const type = isIncome ? 'income' : 'expense';
        const category = inferCategory(norm, type);
        const cleanedDesc = message
            .replace(numInfo.rawMatch, ' ')
            .replace(/\b(anota|anotar|registra|registrar|agrega|agregar|gast[eé]|pagu[eé]|compr[eé]|recib[ií]|cobr[eé]|gan[eé]|un|una|gasto|ingreso|de|en|con|por|para|d[oó]lares?|usd|usdt|bs\.?|bol[ií]vares?|ves|binance|zelle|banesco|mercantil|provincial|bdv|efectivo)\b/gi, ' ')
            .replace(/[$€]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const description = cleanedDesc
            ? cleanedDesc.charAt(0).toUpperCase() + cleanedDesc.slice(1)
            : (type === 'income' ? 'Ingreso registrado' : category);

        const created = await executeDinoTool('create_transaction', {
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
            type,
            description,
            category,
            rateType: isVES ? 'bcv' : isUSDT ? 'usdt' : undefined,
            walletName: walletHint || undefined,
        }, context);

        if (created.ok) {
            return `Listo, anoté **${created.description}** por **$${created.amountUsd.toFixed(2)}**${created.walletName ? ` en **${created.walletName}**` : ''}. Puedes tocar **Deshacer** si quieres revertirlo.`;
        }
    }

    // 7. Create savings goal
    if (/\b(meta|objetivo)\b/.test(norm) && /\b(crea|crear|nueva|nuevo|agrega|pon)\b/.test(norm) && numInfo) {
        const title = message
            .replace(numInfo.rawMatch, '')
            .replace(/\b(crea|crear|nueva|nuevo|agrega|pon|una|meta|objetivo|de|ahorro|para|por|en|d[oó]lares?|usd)\b/gi, ' ')
            .replace(/[$]/g, '')
            .replace(/\s+/g, ' ')
            .trim() || 'Meta de ahorro';
        const created = await executeDinoTool('create_savings_goal', {
            title: title.charAt(0).toUpperCase() + title.slice(1),
            targetAmount: numInfo.value,
        }, context);
        if (created.ok) {
            return `Creé tu meta **"${created.title}"** con objetivo de **$${created.targetAmount.toFixed(2)}**.`;
        }
    }

    // 8. Wallets query
    if (/\b(cuenta|cuentas|billetera|billeteras|cuanto tengo en)\b/.test(norm)) {
        const res = await executeDinoTool('get_wallets_balances', {}, context);
        if (res.count === 0) {
            return 'Todavía no tienes cuentas creadas. Si quieres, dime *"crea cuenta Binance"* o *"crea cuenta Banesco"* y la configuro al instante.';
        }
        return `Tienes **${res.count} cuenta(s)** con un saldo combinado aproximado de **$${res.totalUsd.toFixed(2)}**. Aquí ves el detalle de cada una.`;
    }

    // 9. Budget & recurring query
    if (/\b(presupuesto|fijos|suscripciones|mensuales|pagos fijos)\b/.test(norm)) {
        const res = await executeDinoTool('get_budget_and_recurring', {}, context);
        if (!res.hasBudget && res.recurring.length === 0) {
            return 'Aún no tienes presupuesto ni pagos fijos configurados para este mes. Puedes decirme por ejemplo: *"pon un presupuesto de $200 en Comida y $60 en Transporte"* o *"agrega pago fijo de Internet $30 el día 15"*.';
        }
        return `Este mes llevas **$${res.totalFixedExpense.toFixed(2)}** en gastos fijos y **$${res.totalFixedIncome.toFixed(2)}** en ingresos fijos${res.hasBudget ? `, con **${res.categories.length}** categorías presupuestadas` : ''}.`;
    }

    // 10. Goals query
    if (/\b(metas|ahorros|ahorro)\b/.test(norm)) {
        const res = await executeDinoTool('get_savings_goals', {}, context);
        if (res.count === 0) {
            return 'Aún no tienes metas de ahorro registradas. Dime *"crea una meta de $500 para fondo de emergencia"* y la monto de una vez.';
        }
        const summary = res.goals.slice(0, 3).map((g) => `• **${g.title}**: $${g.currentProgress} / $${g.targetAmount}`).join('\n');
        return `Así van tus metas de ahorro:\n${summary}`;
    }

    // 11. Filtered search ("cuánto gasté en comida / hoy / esta semana") — require financial context, never trigger on bare "hoy" (e.g. "qué clima hace hoy")
    if (/\b(cuanto gaste|gaste en|gastos|ingresos|movimientos|transacciones|pagos|compras|ultimos)\b/.test(norm)) {
        const today = getVenezuelaTodayYMD();
        let fromDate;
        if (/\bhoy\b/.test(norm)) fromDate = today;
        else if (/\bsemana\b/.test(norm)) {
            const d = new Date(`${today}T12:00:00.000Z`);
            d.setUTCDate(d.getUTCDate() - 6);
            fromDate = d.toISOString().slice(0, 10);
        }
        const categoryMatch = ['comida', 'alimentos', 'transporte', 'servicios', 'hogar', 'salud', 'ocio', 'ahorro'].find((c) => norm.includes(c));
        const res = await executeDinoTool('search_transactions', {
            fromDate,
            category: categoryMatch,
            walletName: walletHint || undefined,
            limit: 8,
        }, context);
        if (res.totalCount === 0) {
            return 'No encontré movimientos con ese filtro. Si quieres, pregúntame *"¿cómo voy este mes?"* para ver el panorama general.';
        }
        return `Encontré **${res.totalCount} movimiento(s)**: **$${res.totalExpenseUsd.toFixed(2)}** en gastos y **$${res.totalIncomeUsd.toFixed(2)}** en ingresos.`;
    }

    // 12. Overview only if explicitly financial; otherwise politely decline off-topic questions
    const isFinancialOverviewIntent = /\b(como voy|resumen|panorama|balance|finanzas|dinero|plata|mes|gaste|ingrese|saldo|categoria|categorias|consejo|ayuda)\b/.test(norm)
        || Boolean(numInfo || walletHint || isVES || isUSDT);
    if (!isFinancialOverviewIntent) {
        return 'Solo puedo ayudarte con tus **finanzas personales en Cuéntalo** (registrar gastos, consultar cuentas, tasas BCV/USDT, presupuesto o metas). ¿En qué movimiento o cuenta te ayudo?';
    }

    const overview = await executeDinoTool('get_financial_overview', {}, context);
    const top = overview.currentMonth.topCategories[0];
    if (overview.currentMonth.transactionCount === 0) {
        return `¡Hola! Tu balance actual es **$${overview.totalBalanceUsd.toFixed(2)}** (BCV ${overview.rates.bcv.toFixed(2)} Bs). Pídeme lo que necesites: anotar gastos o ingresos, crear cuentas, simular cambios BCV/USDT, armar tu presupuesto o evaluar si te alcanza para una compra.`;
    }
    return `Este mes llevas **$${overview.currentMonth.incomeUsd.toFixed(2)}** en ingresos y **$${overview.currentMonth.expenseUsd.toFixed(2)}** en gastos (margen libre del **${overview.currentMonth.savingsRatePct}%**).${top ? ` Donde más se ha ido es en **${top.category}** (**$${top.amount.toFixed(2)}**, ${top.percentage}%).` : ''} ¿Quieres anotar algo, revisar una cuenta o simular un gasto?`;
}

// ─── Zero-Token Fast Path for Unambiguous Deterministic Commands ─────────────

export function isEligibleForFastLocalDino(message) {
    const trimmed = String(message || '').trim();
    if (!trimmed || trimmed.length > 95) return null;
    const norm = normalizeText(trimmed).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();

    // Never intercept open advice, historical months, edits, deletes, transfers, or multi-step requests
    if (/\b(como puedo|consejo|recomienda|reducir|ayuda|armar|explica|por que|porque|compara|mes pasado|ayer|antier|anteayer|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|borra|elimina|edita|cambia|transfiere|transferi|mover|pasa de)\b/.test(norm)) {
        return null;
    }

    // 1. Read-only overview / balance
    if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|como voy|como voy este mes|resumen del mes|en que he gastado mas|en que gaste mas|cuanto ingrese este mes|mi balance|balance total)$/.test(norm)) {
        return 'overview';
    }
    // 2. Wallets balances
    if (/^(cuanto tengo en cada cuenta|mis cuentas|ver mis cuentas|mis saldos|saldo de mis cuentas|cuanto tengo)$/.test(norm)) {
        return 'wallets';
    }
    // 3. Recent movements
    if (/^(cuales fueron mis ultimos movimientos|ultimos movimientos|mis ultimos gastos|movimientos recientes|movimientos de hoy)$/.test(norm)) {
        return 'recent';
    }
    // 4. Budget & fixed items (read-only)
    if (/^(como va mi presupuesto|mi presupuesto|ver mi presupuesto|mis gastos fijos|mis ingresos fijos|mis suscripciones|mis pagos fijos)$/.test(norm)) {
        return 'budget';
    }
    // 5. Savings goals (read-only)
    if (/^(mis metas|como van mis metas|mis metas de ahorro|mis ahorros)$/.test(norm)) {
        return 'goals';
    }
    // 6. Filtered expense lookup ("cuánto gasté hoy / esta semana / en comida")
    if (/^(cuanto gaste|gastos de)\s+(hoy|esta semana|en\s+(comida|alimentos|transporte|servicios|hogar|salud|ocio|ahorro))$/.test(norm)) {
        return 'filtered_search';
    }
    // 7. Affordability check
    if (/\b(me alcanza|puedo comprar|puedo pagar|simula comprar)\b/.test(norm) && parseNumberFromSpanish(trimmed)) {
        return 'affordability';
    }
    // 8. Savings plan calculation
    if (/\b(plan de ahorro|quiero ahorrar|reunir|juntar)\b/.test(norm) && parseNumberFromSpanish(trimmed) && !/\b(crea|crear|guarda)\b/.test(norm)) {
        return 'savings_plan';
    }
    // 9. Exchange / BCV / USDT / Brecha
    if (/\b(tasa|bcv|usdt|brecha|cuanto son|convierte)\b/.test(norm) && !/\b(aprovecho|aprovechar|conviene)\b/.test(norm) && norm.length <= 65) {
        return 'exchange';
    }
    // 10. Simple wallet creation ("crea mi cuenta de Binance", "crea cuenta Banesco")
    if (/^(crea|crear|agrega|agregar|anade)\s+(mi\s+|una\s+|nueva\s+)?(cuenta|billetera)\b/.test(norm) && !trimmed.includes('?')) {
        return 'create_wallet';
    }
    // 11. Simple single-transaction logging ("anota un gasto de $10 en comida", "gasté 15$ en pizza")
    const numericTokens = trimmed.match(/\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d{1,2})?/g) || [];
    const hasCreateVerb = /^(anota|anotar|registra|registrar|agrega|agregar|gaste|pague|compre|recibi|cobre|gane|ahorre)\b/.test(norm);
    if (
        hasCreateVerb &&
        numericTokens.length === 1 &&
        !trimmed.includes('?') &&
        !/\b(y\s+tambien|ademas|fijo|mensual|recurrente|presupuesto|meta|mil|millon)\b/.test(norm)
    ) {
        return 'create_transaction';
    }

    return null;
}

async function tryFastLocalDino(message, context) {
    const kind = isEligibleForFastLocalDino(message);
    if (!kind) return null;

    const norm = normalizeText(message);
    const numInfo = parseNumberFromSpanish(message);
    const isVES = /\b(bs\.?|bolivar(?:es)?|ves|pago\s*movil|pagomovil)\b/.test(norm);
    const isUSDT = /\b(usdt|tether|binance)\b/.test(norm);
    const walletHint = detectWalletHintInText(norm);

    if (kind === 'wallets') {
        const res = await executeDinoTool('get_wallets_balances', {}, context);
        if (res.count === 0) {
            return 'Todavía no tienes cuentas creadas. Dime *"crea cuenta Banesco"* o *"crea cuenta Binance"* y la configuro por ti.';
        }
        return `Tienes **${res.count} cuenta(s)** con un saldo combinado aproximado de **$${res.totalUsd.toFixed(2)}**. Aquí ves el detalle de cada una.`;
    }

    if (kind === 'recent') {
        const fromDate = /\bhoy\b/.test(norm) ? getVenezuelaTodayYMD() : undefined;
        const res = await executeDinoTool('search_transactions', { fromDate, limit: 8 }, context);
        if (res.totalCount === 0) {
            return 'Todavía no tienes movimientos registrados en ese rango. Anota tu primer gasto por voz o chat y lo verás aquí.';
        }
        return `Aquí tienes tus últimos **${res.items.length}** movimientos (**$${res.totalExpenseUsd.toFixed(2)}** en gastos y **$${res.totalIncomeUsd.toFixed(2)}** en ingresos).`;
    }

    if (kind === 'budget') {
        const res = await executeDinoTool('get_budget_and_recurring', {}, context);
        if (!res.hasBudget && res.recurring.length === 0) {
            return 'Aún no tienes presupuesto ni pagos fijos configurados para este mes. Dime *"pon un presupuesto de $200 en Comida"* o *"agrega pago fijo de Internet $30 el día 15"* y lo monto.';
        }
        return `Este mes llevas **$${res.totalFixedExpense.toFixed(2)}** en gastos fijos y **$${res.totalFixedIncome.toFixed(2)}** en ingresos fijos${res.hasBudget ? `, con **${res.categories.length}** categoría(s) presupuestadas` : ''}.`;
    }

    if (kind === 'goals') {
        const res = await executeDinoTool('get_savings_goals', {}, context);
        if (res.count === 0) {
            return 'Aún no tienes metas de ahorro registradas. Dime *"crea una meta de $500 para fondo de emergencia"* y la guardo por ti.';
        }
        const summary = res.goals.slice(0, 3).map((g) => `• **${g.title}**: $${g.currentProgress} / $${g.targetAmount}`).join('\n');
        return `Así van tus metas de ahorro:\n${summary}`;
    }

    if (kind === 'filtered_search') {
        const today = getVenezuelaTodayYMD();
        let fromDate;
        if (/\bhoy\b/.test(norm)) fromDate = today;
        else if (/\bsemana\b/.test(norm)) {
            const d = new Date(`${today}T12:00:00.000Z`);
            d.setUTCDate(d.getUTCDate() - 6);
            fromDate = d.toISOString().slice(0, 10);
        }
        const categoryMatch = ['comida', 'alimentos', 'transporte', 'servicios', 'hogar', 'salud', 'ocio', 'ahorro'].find((c) => norm.includes(c));
        const res = await executeDinoTool('search_transactions', { fromDate, category: categoryMatch, limit: 8 }, context);
        if (res.totalCount === 0) {
            return 'No encontré movimientos con ese filtro todavía.';
        }
        return `Encontré **${res.totalCount} movimiento(s)**: **$${res.totalExpenseUsd.toFixed(2)}** en gastos y **$${res.totalIncomeUsd.toFixed(2)}** en ingresos.`;
    }

    if (kind === 'savings_plan' && numInfo) {
        const monthsMatch = norm.match(/(\d{1,2})\s*mes(?:es)?/);
        const months = monthsMatch ? Number(monthsMatch[1]) : 6;
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'savings_plan',
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
            months,
        }, context);
        return `Para reunir **$${sim.targetUsd.toFixed(2)}** en **${sim.months} meses**, necesitas apartar **$${sim.perMonth.toFixed(2)} al mes** (unos **$${sim.perWeek.toFixed(2)} por semana**).`;
    }

    if (kind === 'create_wallet') {
        const nameMatch = message.match(/(?:cuenta|billetera)\s+(?:de\s+|llamada\s+)?([a-zA-ZÀ-ÿ0-9 ]{2,30})/i);
        const rawName = (walletHint || nameMatch?.[1] || '').replace(/\b(con|en|de|saldo|inicial)\b.*$/i, '').trim();
        if (!rawName) return null;
        const created = await executeDinoTool('create_wallet', {
            name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
            currency: isVES ? 'VES' : undefined,
            initialBalance: numInfo?.value || 0,
        }, context);
        if (created.ok) {
            return `Listo, creé tu cuenta **${created.name}** (${created.currency}). Si fue un error, puedes tocar **Deshacer**.`;
        }
        return created.error || 'No pude crear la cuenta.';
    }

    if (kind === 'create_transaction' && numInfo) {
        const isIncome = /\b(ingreso|recibi|cobre|gane|sueldo|salario|quincena|me pagaron|deposito|venta|vendi|abono)\b/.test(norm);
        const type = isIncome ? 'income' : 'expense';
        const category = inferCategory(norm, type);
        const cleanedDesc = message
            .replace(numInfo.rawMatch, ' ')
            .replace(/\b(anota|anotar|registra|registrar|agrega|agregar|gast[eé]|pagu[eé]|compr[eé]|recib[ií]|cobr[eé]|gan[eé]|ahorr[eé]|un|una|gasto|ingreso|de|en|con|por|para|d[oó]lares?|usd|usdt|bs\.?|bol[ií]vares?|ves|binance|zelle|banesco|mercantil|provincial|bdv|bnc|bancamiga|efectivo)\b/gi, ' ')
            .replace(/[$€]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const description = cleanedDesc
            ? cleanedDesc.charAt(0).toUpperCase() + cleanedDesc.slice(1)
            : (type === 'income' ? 'Ingreso registrado' : category);

        const created = await executeDinoTool('create_transaction', {
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
            type,
            description,
            category,
            rateType: isVES ? 'bcv' : isUSDT ? 'usdt' : undefined,
            walletName: walletHint || undefined,
        }, context);

        if (created.ok) {
            return `Listo, anoté **${created.description}** por **$${created.amountUsd.toFixed(2)}**${created.walletName ? ` en **${created.walletName}**` : ''}. Puedes tocar **Deshacer** si quieres revertirlo.`;
        }
        return null;
    }

    if (kind === 'affordability' && numInfo) {
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'affordability',
            amount: numInfo.value,
            currency: isVES ? 'VES' : 'USD',
        }, context);
        if (sim.verdict === 'viable') {
            return `Sí te alcanza. Después de tus pagos fijos pendientes (**$${sim.upcomingFixedUsd.toFixed(2)}**) y este gasto de **$${sim.costUsd.toFixed(2)}**, te quedarían **$${sim.freeAfterFixedUsd.toFixed(2)}** libres.`;
        }
        if (sim.verdict === 'ajustado') {
            return `Te alcanza en saldo actual (**$${sim.currentBalanceUsd.toFixed(2)}**), pero quedarías ajustado con tus pagos fijos pendientes (**$${sim.upcomingFixedUsd.toFixed(2)}**).`;
        }
        return `Por ahora no te alcanza: tu balance actual es de **$${sim.currentBalanceUsd.toFixed(2)}** y el monto equivale a **$${sim.costUsd.toFixed(2)}**.`;
    }

    if (kind === 'exchange') {
        const sim = await executeDinoTool('simulate_financial_scenario', {
            scenarioType: 'exchange',
            amount: numInfo?.value || 100,
            currency: isVES ? 'VES' : 'USD',
        }, context);
        return `Hoy el **BCV** está en **${sim.rates.bcv.toFixed(2)} Bs** y el **USDT** en **${sim.rates.usdt.toFixed(2)} Bs** (brecha del **${sim.rates.gapPct}%**). Aquí tienes la conversión exacta abajo.`;
    }

    // overview
    const overview = await executeDinoTool('get_financial_overview', {}, context);
    const top = overview.currentMonth.topCategories[0];
    if (overview.currentMonth.transactionCount === 0) {
        return `Tu balance actual es **$${overview.totalBalanceUsd.toFixed(2)}** (BCV ${overview.rates.bcv.toFixed(2)} Bs). Todavía no tienes movimientos este mes; anota uno y te voy mostrando tu avance.`;
    }
    return `Este mes llevas **$${overview.currentMonth.incomeUsd.toFixed(2)}** en ingresos y **$${overview.currentMonth.expenseUsd.toFixed(2)}** en gastos (margen libre del **${overview.currentMonth.savingsRatePct}%**).${top ? ` Donde más se te fue es en **${top.category}** (**$${top.amount.toFixed(2)}**, ${top.percentage}%).` : ''}`;
}

// ─── Main Agentic Turn Runner ────────────────────────────────────────────────

export async function runDinoTurn({ user, conversation, message }) {
    const collector = {
        executedActions: [],
        pendingActions: [],
        cards: [],
        didMutateData: false,
    };

    const toolContext = {
        userId: user._id,
        conversation,
        collector,
    };

    // Keep Dino 100% conversational & tool-driven via Gemini (same natural behavior as before);
    // local deterministic logic runs only as fallback if Gemini keys/models are unavailable.
    const apiKeys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2].filter(Boolean);
    if (apiKeys.length === 0) {
        const reply = await runLocalDinoFallback(message, toolContext);
        return { reply, mode: 'local', ...collector };
    }

    // Build recent multi-turn conversation history (last 6 turns, truncated to keep input tokens lean)
    const historyContents = (conversation?.messages || [])
        .slice(-6)
        .filter((m) => m.content && m.content.trim())
        .map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(m.content).slice(0, 400) }],
        }));

    const contents = [
        ...historyContents,
        { role: 'user', parts: [{ text: message }] },
    ];

    const systemInstruction = {
        parts: [{ text: buildSystemInstruction(user, conversation?.memoryNotes || []) }],
    };

    const tools = [{ functionDeclarations: DINO_FUNCTION_DECLARATIONS }];

    try {
        for (let round = 0; round < 4; round++) {
            const body = {
                systemInstruction,
                contents,
                tools,
                generationConfig: {
                    temperature: 0.35,
                    maxOutputTokens: 450,
                },
            };

            const { candidate } = await callGeminiWithFallback(apiKeys, body);
            const parts = candidate.content.parts || [];
            const functionCalls = parts.filter((p) => p.functionCall);

            // Model produced final answer
            if (functionCalls.length === 0) {
                const textReply = parts
                    .map((p) => p.text || '')
                    .join('\n')
                    .trim();

                // Guard against LLM claiming it saved/edited/deleted without calling any tool
                const noMutationExecuted =
                    collector.executedActions.length === 0 && collector.pendingActions.length === 0;
                if (noMutationExecuted && HALLUCINATED_MUTATION_RE.test(textReply)) {
                    if (round < 2) {
                        contents.push({ role: 'model', parts });
                        contents.push({
                            role: 'user',
                            parts: [{
                                text: 'INSTRUCCIÓN INTERNA: Afirmaste haber registrado, editado o eliminado un movimiento pero NO invocaste ninguna herramienta. Llama AHORA a la herramienta correspondiente (create_transaction, search_transactions, propose_update_transaction o propose_delete_transaction). Si falta un dato, pídelo sin decir que ya lo guardaste.',
                            }],
                        });
                        continue;
                    }
                    const fallbackReply = await runLocalDinoFallback(message, toolContext);
                    if (collector.executedActions.length > 0 || collector.pendingActions.length > 0) {
                        return { reply: fallbackReply, mode: 'local', ...collector };
                    }
                    return {
                        reply: 'No pude ejecutar el cambio automáticamente en tu cuenta. Intenta indicarme el monto, moneda ($ o Bs) y concepto exacto para registrarlo o editarlo.',
                        mode: 'ai',
                        ...collector,
                    };
                }

                return {
                    reply: textReply || 'Listo, revisé tus datos. ¿Necesitas algo más?',
                    mode: 'ai',
                    ...collector,
                };
            }

            // Append model's tool call turn
            contents.push({ role: 'model', parts });

            // Execute all requested tools in parallel/sequence and return responses
            const responseParts = [];
            for (const part of functionCalls) {
                const { name, args } = part.functionCall;
                let toolResult;
                try {
                    toolResult = await executeDinoTool(name, args, toolContext);
                } catch (toolErr) {
                    toolResult = { ok: false, error: toolErr.message || 'Error ejecutando la acción.' };
                }
                responseParts.push({
                    functionResponse: {
                        name,
                        response: { result: toolResult },
                    },
                });
            }

            contents.push({ role: 'user', parts: responseParts });
        }

        // If loop exhausted after executing tools, compose clean summary
        return {
            reply: collector.executedActions.length > 0
                ? 'Listo, ejecuté los cambios que pediste. Revisa las tarjetas abajo.'
                : collector.pendingActions.length > 0
                    ? 'Preparé la solicitud. Toca **Confirmar** en la tarjeta para aplicarla.'
                    : 'Revisé tus finanzas. ¿Qué más quieres consultar o ajustar?',
            mode: 'ai',
            ...collector,
        };
    } catch (err) {
        console.warn('[Dino] Gemini unavailable, using smart local fallback:', err.message);
        const reply = await runLocalDinoFallback(message, toolContext);
        return { reply, mode: 'local', ...collector };
    }
}

// ─── Contextual Quick Suggestions for Empty State ────────────────────────────

export async function buildContextualSuggestions(userId) {
    const month = getCurrentMonthYM();
    const [txCount, walletCount, budget, rates] = await Promise.all([
        Transaction.countDocuments({ userId, isDeleted: false }),
        Wallet.countDocuments({ userId, isDeleted: false }),
        Budget.findOne({ userId, month }).lean(),
        rateService.getRates(),
    ]);

    const gapPct = rates.bcv > 0 ? Number((((rates.usdt - rates.bcv) / rates.bcv) * 100).toFixed(1)) : 0;
    const suggestions = [];

    if (txCount > 0) {
        suggestions.push('¿Cómo voy este mes?');
        suggestions.push('¿En qué he gastado más?');
    } else {
        suggestions.push('Anota un gasto de $10 en comida');
    }

    if (walletCount > 0) {
        suggestions.push('¿Cuánto tengo en cada cuenta?');
    } else {
        suggestions.push('Crea mi cuenta de Binance');
    }

    if (!budget || !budget.categories?.length) {
        suggestions.push('Ayúdame a armar mi presupuesto del mes');
    } else {
        suggestions.push('¿Cómo va mi presupuesto?');
    }

    if (gapPct >= 5) {
        suggestions.push(`¿Cómo aprovecho la brecha del ${gapPct}% hoy?`);
    } else {
        suggestions.push('¿Cuánto son 5.000 Bs en dólares hoy?');
    }

    suggestions.push('¿Me alcanza para gastar $50 hoy?');

    return suggestions.slice(0, 6);
}
