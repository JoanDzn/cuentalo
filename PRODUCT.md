# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Personas y profesionales en Venezuela que manejan sus finanzas diarias en un entorno multimoneda (bolívares en bancos nacionales como Banco de Venezuela, Banesco, Mercantil o BNC, dólares en efectivo, Zelle y USDT en Binance) y necesitan registrar gastos e ingresos en segundos sin hojas de cálculo complejas.

## Product Purpose

Cuéntalo permite registrar, unificar y entender las finanzas personales mediante comandos de voz en español, texto libre o captura de comprobantes (Pago Móvil, Zelle, Binance Pay y facturas físicas). Su objetivo es eliminar la fricción del registro diario y mostrar siempre el valor real del patrimonio en todas las tasas relevantes del país.

## Positioning

A diferencia de las aplicaciones globales de finanzas diseñadas para una sola moneda estable, Cuéntalo opera de forma nativa con la realidad cambiaria venezolana: guarda el monto original, la moneda (`USD` o `VES`) y la tasa exacta del momento (`BCV`, `USDT/P2P`, `Euro`), traduce el patrimonio total simultáneamente a las tasas del día y reconoce comprobantes bancarios locales.

## Operating Context

- Uso cotidiano rápido desde el navegador móvil o de escritorio al pagar con Pago Móvil, efectivo, Zelle o Binance.
- Consulta constante del poder adquisitivo real ("El mismo dinero a la tasa de hoy") comparando Bolívares, Dólares BCV, USDT P2P y Euros.
- Revisión mensual en lenguaje humano y directo ("Cómo va tu mes") sin tecnicismos ni tono robótico.

## Capabilities and Constraints

- **Capacidades confirmadas:** Autenticación JWT con rotación de refresh tokens y Google OAuth 2.0; registro por voz (Web Speech API), texto rápido e imagen (Gemini Vision); múltiples cuentas/billeteras con 24 bancos nacionales SUDEBAN, 12 cuentas internacionales en USD, 16 plataformas crypto y efectivo; asistente financiero Dino IA con resumen mensual; calculadora multimoneda en tiempo real e histórico de tasas (`ve.dolarapi.com` cacheada); gastos/ingresos fijos recurrentes; configuración inicial de perfil y cuentas con guía interactiva.
- **Restricciones:** Prioridad exclusiva en la aplicación base (el modo software de escritorio permanece en fase beta y no debe alterarse). Toda la interfaz y las respuestas del asistente deben estar en español natural.

## Brand Commitments

- **Nombre:** Cuéntalo (`cuentalo`).
- **Activos vinculantes:** Logotipo vectorial `assets/logocuentalo.svg` (`public/logocuentalo.svg` y componente `CuentaloLogo.tsx`) adaptable mediante `currentColor`.
- **Voz de marca:** Cercana, humana, directa y cotidiana (ej. *"Hola, Joan"*, *"Patrimonio total"*, *"El mismo dinero · A la tasa de hoy"*, *"Noviembre va · En curso"*, *"Ver mis cuentas"*). Nunca robótica ni corporativa.

## Evidence on Hand

- Comprobante real de referencia de `PagomóvilBDV Personas` (`2.014,00 Bs`, formato numérico venezolano con punto de miles y coma decimal, referencia de operación y prefijos bancarios `0102`, `0134`, `0105`, `0191`).
- Referencia visual directa de dashboard oscuro minimalista con tarjeta de *"Patrimonio total"*, desglose simultáneo *"El mismo dinero a la tasa de hoy"* (`Bs`, `$ BCV`, `₮ P2P`, `€ BCV`), fila compacta de cuentas activas y resumen mensual humano.

## Product Principles

1. **Cero fricción al registrar:** Hablar o subir un captura de Pago Móvil debe tomar menos de cinco segundos y asignar la cuenta correcta automáticamente.
2. **Claridad cambiaria instantánea:** El usuario debe ver cuánto vale exactamente su mismo dinero hoy en Bs, USD (BCV), USDT (P2P) y EUR sin sacar cuentas a mano.
3. **Voz humana, no de robot:** Los resúmenes mensuales y etiquetas hablan como un amigo que entiende de finanzas en Venezuela, evitando jerga artificial de IA.
4. **Sobriedad y foco en la aplicación base:** Superficies limpias, jerarquía numérica clara y privacidad visual (opción de ocultar saldos con un toque).

## Accessibility & Inclusion

- Contraste mínimo 4.5:1 en texto sobre superficies oscuras y claras.
- Números tabulares (`font-variant-numeric: tabular-nums`) para lectura rápida de montos y tasas.
- Navegación por teclado visible (`:focus-visible`) y etiquetas `aria-label` / `alt` en controles e iconos.
