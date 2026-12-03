---
name: Cuéntalo
description: Finanzas personales multimoneda con voz e IA para Venezuela
colors:
  obsidian-bg: "#121212"
  surface-card: "#18181B"
  surface-elevated: "#27272A"
  light-bg: "#F5F5F5"
  light-card: "#FFFFFF"
  primary-ink: "#FFFFFF"
  primary-ink-light: "#0A0A0A"
  emerald-income: "#10B981"
  rose-expense: "#F43F5E"
  text-primary: "#FAFAFA"
  text-secondary: "#A1A1AA"
  text-muted: "#71717A"
  border-subtle: "#27272A"
typography:
  display:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.02em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "28px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.amber-gold}"
    textColor: "{colors.obsidian-bg}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  button-primary-hover:
    backgroundColor: "{colors.amber-gold-deep}"
  card-patrimonio:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.xl}"
    padding: "20px"
  row-card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "16px 20px"
---

# Design System: Cuéntalo

## Overview

**Creative North Star: "El Bóveda Cotidiana (Quiet Multicurrency Clarity)"**

Cuéntalo adopta una estética fintech oscura, cálida y silenciosa donde los números y la tranquilidad del usuario son protagonistas. En lugar de saturar la pantalla con gráficas ruidosas, gradientes artificiales o etiquetas técnicas de inteligencia artificial, la interfaz presenta el patrimonio del usuario en contenedores sobrios de carbón profundo (`#161619`) sobre un lienzo obsidiana (`#0B0B0D`), utilizando acentos en dorado ámbar suave (`#E5B869`) para las acciones principales y el micrófono de voz.

La densidad está cuidadosamente calibrada para lectura móvil instantánea: un saludo cercano (*"Hola, Joan"*), una tarjeta maestra de *"Patrimonio total"* que traduce el mismo dinero a las cuatro referencias del día (Bolívares, Dólar BCV, USDT P2P y Euro BCV), y bloques horizontales compactos para explorar cuentas activas y el progreso del mes (*"Noviembre va · En curso"*).

**Key Characteristics:**
- Superficies oscuras de bajo contraste ambiental con bordes sutiles de 1px (`#26262B`).
- Acento cálido en dorado ámbar (`#E5B869`) para enlaces de acción (*"Ver mis cuentas"*, botón central de voz) en reemplazo de violetas o neones genéricos de IA.
- Tipografía `Inter` con números tabulares (`tabular-nums`) obligatorios en cada cifra monetaria y tasa de cambio.
- Lenguaje conversacional humano en cada encabezado y resumen mensual.

## Colors

La paleta combina un fondo obsidiana neutro con tarjetas de grafito oscuro y un único acento cálido en dorado ámbar que aporta distinción sin fatiga visual.

### Primary
- **Amber Gold** (`#E5B869`): Acción principal, botón flotante de micrófono, enlaces de acción en tarjetas (*"Ver mis cuentas"*, *"Cargar"*) y acento de marca.
- **Amber Gold Deep** (`#C99A49`): Estado activo o hover sobre controles primarios.

### Secondary
- **Emerald Income** (`#10B981`): Indicadores de ingreso positivo, ahorro saludable y variación favorable.
- **USDT Teal** (`#26A17B`): Identificador semántico para la fila de tasa P2P / USDT.

### Tertiary
- **Rose Expense** (`#F43F5E`): Salidas de dinero, alertas de sobregiro o acciones destructivas.

### Neutral
- **Obsidian Canvas** (`#0B0B0D`): Fondo principal de la aplicación en modo oscuro.
- **Graphite Card** (`#161619`): Contenedor principal de *"Patrimonio total"* y tarjetas de fila compactas.
- **Elevated Pill** (`#25252A`): Píldoras interactivas como el selector de moneda base (`Bs ⌄`), fila destacada de moneda base (*"es la base"*) y botones circulares de cabecera.
- **Primary Snow** (`#F8FAFC`): Cifras principales, saludo de cabecera y montos en tabla de equivalencias.
- **Muted Slate** (`#94A3B8` / `#64748B`): Etiquetas secundarias (*"Patrimonio total"*, *"A la tasa de hoy"*, *"BCV 916,65"*).
- **Hairline Border** (`#26262B`): Borde estructural de 1px en tarjetas y divisores internos.

### Named Rules
**The Warm Gold Accent Rule.** El dorado ámbar (`#E5B869`) se reserva exclusivamente para el botón central de voz, el isotipo y los enlaces de acción puntual (*"Ver mis cuentas"*, *"Ver resumen"*); nunca debe usarse como fondo de tarjetas grandes.

**The No-AI-Purple Rule.** Evitar gradientes violeta/índigo o etiquetas robóticas de "Generado por IA" en la vista principal; la inteligencia del sistema se percibe en la claridad de los textos y no en adornos neón.

## Typography

**Display Font:** Inter (con fallback a `system-ui, -apple-system, sans-serif`)
**Body Font:** Inter (con fallback a `system-ui, -apple-system, sans-serif`)

**Character:** Directa, geométrica y de máxima legibilidad numérica gracias al uso global de cifras tabulares (`tabular-nums`).

### Hierarchy
- **Display** (800, `3.25rem`, line-height `1.05`, tracking `-0.03em`): Monto principal del *"Patrimonio total"*.
- **Headline** (700, `1.5rem`, line-height `1.2`, tracking `-0.02em`): Saludo principal en cabecera (*"Hola, Joan"*) y títulos de modales.
- **Title** (600, `1.0625rem`, line-height `1.35`): Montos en la tabla *"El mismo dinero"* y encabezados de tarjetas de sección (*"Noviembre va"*).
- **Body** (500, `0.9375rem`, line-height `1.5`): Filas de movimientos, descripciones y narrativa humana del resumen mensual.
- **Label** (600, `0.75rem`, line-height `1.2`, tracking `0.02em`): Subtítulos de sección (*"Patrimonio total"*, *"El mismo dinero"*, *"A la tasa de hoy"*) y píldoras de estado (*"En curso"*).

### Named Rules
**The Tabular Money Rule.** Todo monto en Bs, USD, USDT o EUR debe renderizarse con `font-variant-numeric: tabular-nums` para que las columnas de *"El mismo dinero"* y las listas de transacciones mantengan alineación vertical exacta.

## Layout

El layout de la aplicación base se centra en una columna móvil de ancho contenido (`max-w-md` a `max-w-lg` centrada en pantallas grandes) con ritmo vertical de `12px` a `16px` entre bloques:
1. **Cabecera personal:** Isotipo a la izquierda + saludo `"Hola, <Nombre>"`, y botones circulares discretos (`36px × 36px`) a la derecha.
2. **Tarjeta maestra de Patrimonio:** Agrupa el balance principal con selector de moneda en píldora, botón de privacidad (ojo), meta de ahorro y la tabla comparativa *"El mismo dinero · A la tasa de hoy"*.
3. **Tarjetas de fila (Row Cards):** Bloques horizontales compactos (`padding: 16px 20px`, `border-radius: 20px`) para *"X cuentas activas · Ver mis cuentas"* y el resumen del mes en curso (*"<Mes> va · En curso"*).
4. **Lista de movimientos y barra inferior:** Historial limpio con etiquetas de cuenta y barra flotante inferior con micrófono central destacado.

## Elevation & Depth

El sistema utiliza **capas tonales planas (tonal layering)** en lugar de sombras pesadas. La separación entre el fondo (`#0B0B0D`), las tarjetas (`#161619`) y las filas activas (`#25252A`) se logra mediante incrementos sutiles de luminosidad acompañados de un borde de `1px solid rgba(255, 255, 255, 0.06)`.

### Named Rules
**The Tonal Layering Rule.** Las tarjetas en reposo no llevan sombras difusas ni brillos de color; solo la barra de navegación inferior flotante y los modales superpuestos utilizan sombra ambiental oscura (`0 16px 40px rgba(0,0,0,0.45)`).

## Shapes

Geometría orgánica y contenida:
- **Tarjeta maestra:** `28px` de radio (`rounded-[28px]`).
- **Tarjetas de fila compactas:** `20px` a `22px` de radio (`rounded-[22px]`).
- **Filas internas destacadas y píldoras:** `14px` para la fila base de moneda y `9999px` para selectores (`Bs ⌄`), píldoras de estado (*"En curso"*) y botones circulares.

## Components

### Buttons
- **Shape:** Píldora completa (`9999px`) o circular (`56px × 56px` para el botón central de micrófono).
- **Primary:** Fondo dorado ámbar (`#E5B869`) con texto e icono en obsidiana (`#0B0B0D`).
- **Ghost / Header Icon:** Círculo de `38px` con fondo `#1C1C20`, borde `1px solid rgba(255,255,255,0.06)` e icono en `#94A3B8`.

### Cards / Containers
- **Corner Style:** `28px` en bloques principales y `22px` en tarjetas de fila.
- **Background:** `#161619` en modo oscuro (`#FFFFFF` en modo claro).
- **Border:** `1px solid rgba(255, 255, 255, 0.06)` en modo oscuro (`1px solid #E5E7EB` en modo claro).
- **Internal Padding:** `20px` a `24px`.

### Equivalencias Card ("El mismo dinero")
- **Structure:** Encabezado de dos columnas (*"El mismo dinero"* / *"A la tasa de hoy"*) seguido de cuatro filas (`Bs`, `USD BCV`, `USDT P2P`, `EUR BCV`). La fila que coincide con la moneda base seleccionada se destaca con fondo `#25252A`, radio `14px` y la etiqueta *"es la base"*.

## Do's and Don'ts

### Do:
- **Do** mostrar siempre la equivalencia simultánea del patrimonio en Bs, USD BCV, USDT P2P y EUR BCV dentro de la tarjeta principal.
- **Do** redactar los resúmenes mensuales y etiquetas en español cotidiano, cálido y directo (*"Hola, Joan"*, *"Noviembre va"*, *"El mismo dinero"*).
- **Do** permitir ocultar o mostrar los montos sensibles con el icono de ojo en la tarjeta de patrimonio.

### Don't:
- **Don't** usar títulos ni encabezados robóticos como *"Agente Consejero IA — Diagnóstico de Flujo de Caja"* o *"Resumen Ejecutivo"* en la experiencia del usuario.
- **Don't** recargar el dashboard con múltiples cajas de colores saturados o bordes laterales gruesos.
- **Don't** alterar el modo software de escritorio en beta al refinar la aplicación base.
