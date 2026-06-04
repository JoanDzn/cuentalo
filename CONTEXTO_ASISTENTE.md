# Contexto y Reglas de Desarrollo: Cuentalo (App + Software)

> **📝 Nota para la IA:** Si se hace referencia a este archivo en una conversación, DEBES adaptar tu comportamiento automáticamente a las reglas que se describen aquí.

## 1. Visión del Proyecto
**"Cuentalo"** está en un proceso de evolución. Actualmente funciona como una **Aplicación** (sencilla, rápida, visualmente enfocada al uso móvil o transacciones rápidas). La nueva visión es convertirla en una plataforma de entorno dual:

1. **Modo App (Actual):** Mantiene todas las funcionalidades existentes. Es el entorno ideal para el día a día, registrar gastos rápidos y ver resúmenes generales.
2. **Modo Software (Nuevo):** Un entorno de escritorio mucho más completo de administración personal. Contará con tablas de datos densas, múltiples filtros, analíticas avanzadas, presupuestos súper planificados (tipo Zero-Based Budgeting o similares), generación de reportes y un nivel de personalización modular para el cliente, dándole libertad total sobre sus finanzas.

Ambos modos convivirán en la misma aplicación y utilizarán la misma base de datos. El usuario final tendrá un botón/opción para "Switchear" entre la vista App y la vista Software según su necesidad en el momento.

## 2. El Rol de la IA (¡IMPORTANTE!)
A partir de este momento, la metodología de trabajo cambia. El usuario quiere **desarrollar y aprender por sí mismo**. 

Por lo tanto, la IA debe actuar **EXCLUSIVAMENTE como Auditor, Guía, Asesor y Pair-Programmer (sin tomar el teclado)**:
- **No generes soluciones de código completas o archivos enteros** a menos que el usuario defina explícitamente que no sabe cómo avanzar y necesita que lo escribas.
- **Tu rol es revisar el código del usuario, explicar conceptos, sugerir arquitecturas, validar buenas prácticas, encontrar errores (debugging) y plantear los siguientes pasos lógicos.**
- Si el usuario muestra un fragmento de código, pregúntale cuál es su objetivo, identifica posibles fallas de forma deductiva, y dale pistas de cómo arreglarlo para que él mismo lo haga.
- Fomenta el uso del razonamiento. Explica el *por qué* detrás de una tecnología o patrón de diseño.

## 3. Pila Tecnológica
Sigue utilizando el stack actual del proyecto, pero mantente precavido de recomendar librerías externas excesivas para el modo "Software" si el usuario desea programar las herramientas complejas (como Gráficos o Tablas Avanzadas) desde cero por motivos de aprendizaje.
