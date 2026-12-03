# 🚀 Hoja de Ruta y Recomendaciones Futuras - Cuéntalo

Este documento detalla las áreas de mejora, nuevas funcionalidades sugeridas y deuda técnica a abordar para llevar la aplicación "Cuéntalo" al nivel de **Robustez 100% (Enterprise Ready)**.

---

## 🏗️ 1. Cimientos y Backend (Robustez Técnica) 🛠️

### **Validación Robusta (Zod / Joi)** ✅ IMPLEMENTADO
*   **Estado:** Finalizado con `Zod`. Los datos están blindados antes de entrar a la DB.

### **Caching de Alto Rendimiento** ✅ IMPLEMENTADO
*   **Solución:** Caché en memoria con `node-cache`. Las tasas de cambio son instantáneas.

### **Testing Automatizado (CI/CD)** ✅ OSB/IMPLEMENTADO
*   **Unit Tests:** Vitest para lógica financiera.
*   **E2E Tests:** Playwright para flujos de usuario.
*   **Próximo Paso:** Integrar con GitHub Actions para que los tests corran antes de cada despliegue.

### **Observabilidad y Monitoreo** 🔴 PENDIENTE (ALTA PRIORIDAD)
*   **Objetivo:** Saber qué falla antes que el usuario.
*   **Acción:** Implementar **Sentry** para captura de errores en tiempo real y **Winston/Morgan** para logs persistentes en el servidor.

---

## 🔒 2. Seguridad Nivel Bancario 🛡️

### **Rate Limiting, Helmet & Sanitización** ✅ IMPLEMENTADO
*   **Estado:** `helmet()`, `express-rate-limit` y `cors()` configurados y activos en `server/app.js`.

### **Gestión de Sesiones (Rotation)** ✅ IMPLEMENTADO
*   **Estado:** Refresh Tokens rotativos activos. Máxima protección contra robo de identidad.

### **Autenticación de Dos Factores (2FA)** 🔴 PENDIENTE
*   **Idea:** Solicitar código por Email o App de Autentificación (TOTP) para acciones críticas como borrar cuenta o exportar datos sensibles.

### **Auditoría de Acciones (Admin Logs)** 🟡 EN PROGRESO
*   **Acción:** Registrar cada vez que un usuario cambia su contraseña o realiza transacciones sospechosas.

---

## 🤖 3. Inteligencia Artificial Avanzada (Gemini) ✨

### **Escaneo Base de Facturas y Recibos** ✅ IMPLEMENTADO
*   **Estado:** `POST /api/ai/analyze-image` en `server/controllers/aiController.js` ya procesa fotos de facturas/recibos y extrae monto, moneda, tipo, categoría, descripción, fecha y tipo de tasa.

### **Categorización Automática & Reconocimiento de Pagos** ✅ IMPLEMENTADO (PARCIAL)
*   **Estado:** La IA ahora reconoce comandos de pago ("pagué el internet") y extrae montos automáticamente del presupuesto si no se especifican. Reconoce sinónimos (alquiler, residencial, vivienda).

### **Análisis de Salud Financiera (Modo Consejero IA)** ✅ IMPLEMENTADO
*   **Función:** Endpoint `POST /api/ai/advisor` y modal `AiAdvisorModal.tsx` en el Dashboard con resumen mensual, recomendaciones accionables, anomalías y brecha cambiaria BCV vs. USDT.

### **Detección de Anomalías** ✅ IMPLEMENTADO
*   **Función:** Integrado en el reporte mensual del Consejero IA (`anomalies`).

---

## 📱 4. Experiencia de Usuario (UX/UI) 💎

### **Onboarding & Balance Inicial** ✅ IMPLEMENTADO
*   **Estado:** Flujo de bienvenida premium con selección de moneda (USD/VES) y captura de saldos bancarios iniciales para nuevos usuarios.

### **Presupuestos y Balance Acumulativo** ✅ IMPLEMENTADO
*   **Estado:** Panel de presupuestos basado en ingresos reales. Los ahorros y remanentes pasan de un mes a otro automáticamente (Carry-over).

### **PWA y Modo Offline** 🔴 PENDIENTE (ALTA PRIORIDAD)
*   **Meta:** La app debe funcionar sin internet. Registrar gastos en el bus/metro y sincronizar al detectar Wi-Fi.

### **Exportación y Reportes** 🔴 PENDIENTE
*   **Acción:** Generador de PDFs y CSV/Excel con gráficas mensuales para impresión o contabilidad.

---

## 💡 5. Nuevas Funcionalidades Acordadas (Siguiente Fase)

### **Múltiples Billeteras y Métodos de Pago** 🔴 PENDIENTE
*   **Meta:** Separar el balance por cuenta con perfil propio (ej. Banco de Venezuela, Banesco, Mercantil, Binance, Zelle, Efectivo USD/Bs), plantillas rápidas de bancos locales y asignación automática desde voz/imagen para reflejar ingresos y gastos en cada cuenta específica.

### **Rediseño Minimalista y Tipografía** 🔴 PENDIENTE
*   **Meta:** Renovar la interfaz de la aplicación base hacia un enfoque fintech más moderno y minimalista (más aire visual, tarjetas limpias, menos ruido) y cambiar la fuente actual (`Plus Jakarta Sans`) por una tipografía más adecuada (ej. `Inter`, `Geist` o `Manrope` con números tabulares).

### **Cuentas por Cobrar y por Pagar** 🔴 PENDIENTE
*   **Meta:** Módulo ligero de deudas y préstamos ("me deben / debo") con recordatorios ligados al calendario.

### **Escaneo Especializado de Comprobantes (Ampliación)** 🔴 PENDIENTE
*   **Base existente:** `POST /api/ai/analyze-image` ya soporta fotos de facturas/recibos físicas extrayendo los campos básicos.
*   **Lo nuevo:** Optimizar para capturas digitales (**Pago Móvil, Zelle y Binance Pay** con referencia, banco y método de pago) y ampliar facturas físicas (doble monto Bs/USD, IVA/IGTF, desglose).

### **Checklist de Lanzamiento, SEO, Privacidad y Accesibilidad (Base App)** 🔴 PENDIENTE
*   **Alcance:** Priorizar únicamente la aplicación base (sin tocar el modo software de escritorio en beta).
*   **SEO y Web:** `lang="es"`, `<meta name="description">`, títulos únicos y Open Graph (`og:image`) en `index.html`; página 404 personalizada; `robots.txt` y `sitemap.xml`; FAQs y datos de contacto en la landing.
*   **Legal y Privacidad:** Páginas `/privacidad` y `/terminos` (indicando tiempo de retención de datos, proveedores como MongoDB Atlas/Google Gemini, no entrenamiento con datos de usuarios y mayoría de edad); casilla sin marcar en el registro para aceptar términos guardando fecha (`termsAcceptedAt` en `User`); banner de consentimiento de cookies; opción en el perfil para descargar y eliminar todos los datos/cuenta.
*   **Accesibilidad y Transparencia:** Atributos `alt` en imágenes, buen contraste de colores, navegación con teclado (`focus-visible`) y etiqueta visible en los análisis/recomendaciones generados por IA.

### **Análisis de Brecha y Diferencial Cambiario** 🔴 PENDIENTE
*   **Meta:** Aprovechar `currency`, `originalAmount`, `rateType` y `rateValue` para mostrar cuánto ahorró o perdió el usuario según la tasa usada (BCV vs. USDT) y la variación cambiaria del mes.

### **Endurecimiento de Middlewares en Producción** 🔴 PENDIENTE
*   **Meta:** Activar `helmet()`, `mongoSanitize()`, `rateLimit` y restringir `cors()` en `server/app.js`.

---

## 📈 Resumen de Próximas Prioridades

1.  **CRÍTICO:** **Modo Offline (PWA)** - Service Worker + IndexedDB sincronizando con `updatedAt`.
2.  **ALTA:** **Endurecimiento de Seguridad + Observabilidad** - Activar middlewares en `server/app.js`, 2FA (`speakeasy`) y Sentry/logs.
3.  **ALTA:** **Billeteras, Deudas y Comprobantes Locales** - Separación por cuentas, por cobrar/pagar y OCR de Pago Móvil/Zelle/Binance.
4.  **ALTA:** **IA Proactiva y Brecha Cambiaria** - "Modo Consejero", detección de anomalías y análisis BCV vs. USDT.
5.  **MEDIA:** **Exportación de Datos** - Permitir al usuario descargar sus movimientos en PDF/Excel.

---
*Última actualización: 17 de Noviembre, 2026*
