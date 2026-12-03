import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Shield, FileText, Mail } from 'lucide-react';

interface LegalPageProps {
  section?: 'privacy' | 'terms';
}

const LegalPage: React.FC<LegalPageProps> = ({ section }) => {
  const location = useLocation();
  const isTerms = section === 'terms' || location.pathname.includes('terminos');

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = isTerms
      ? 'Términos y Condiciones — Cuéntalo'
      : 'Política de Privacidad — Cuéntalo';
  }, [isTerms]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans">
      <header className="border-b border-white/10 bg-[#0a0a0a]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors"
          >
            <ArrowLeft size={16} />
            Volver a Cuéntalo
          </Link>
          <nav className="flex items-center gap-3 text-xs sm:text-sm">
            <Link
              to="/privacidad"
              className={`px-3 py-1.5 rounded-full transition-colors ${
                !isTerms
                  ? 'bg-white text-black font-semibold'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Privacidad
            </Link>
            <Link
              to="/terminos"
              className={`px-3 py-1.5 rounded-full transition-colors ${
                isTerms
                  ? 'bg-white text-black font-semibold'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Términos y Cancelación
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 sm:py-16">
        {!isTerms ? (
          <article className="space-y-8">
            <div className="space-y-3 border-b border-white/10 pb-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
                <Shield size={16} />
                Privacidad y Protección de Datos
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Política de Privacidad
              </h1>
              <p className="text-sm text-white/50">
                Última actualización: Noviembre 2026
              </p>
            </div>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">1. Qué datos recolectamos (Minimización de Datos)</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                En <strong>Cuéntalo</strong> recolectamos únicamente los datos estrictamente necesarios para operar tu cuenta y organizar tus finanzas personales:
              </p>
              <ul className="list-disc list-inside text-white/70 space-y-2 text-sm sm:text-base">
                <li><strong>Datos de cuenta:</strong> tu dirección de correo electrónico, nombre y preferencia de moneda principal (USD o VES).</li>
                <li><strong>Datos financieros registrados por ti:</strong> monto, moneda, tasa aplicada (BCV, USDT o Euro), categoría, fecha y descripción de tus ingresos, gastos, suscripciones y metas de ahorro.</li>
                <li><strong>Entradas de voz e imágenes de recibos:</strong> el texto transcrito o la imagen del comprobante que envías voluntariamente para autocompletar una transacción. No almacenamos grabaciones de audio permanentes en nuestros servidores.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">2. Proveedores tecnológicos que procesan tus datos</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                No vendemos ni alquilamos tu información personal a terceros. Compartimos datos únicamente con los proveedores de infraestructura indispensables para el funcionamiento del servicio:
              </p>
              <ul className="list-disc list-inside text-white/70 space-y-2 text-sm sm:text-base">
                <li><strong>MongoDB Atlas:</strong> almacenamiento cifrado en la nube de tu perfil, transacciones y metas financieras.</li>
                <li><strong>Google Gemini API:</strong> procesamiento efímero de comandos de voz (texto) e imágenes de recibos para extraer monto, moneda y categoría. Tus datos financieros personales no se utilizan para entrenar modelos públicos.</li>
                <li><strong>Google OAuth 2.0:</strong> autenticación segura opcional cuando eliges iniciar sesión con tu cuenta de Google.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">3. Tiempo de conservación de los datos</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Conservamos tus datos únicamente mientras tu cuenta permanezca activa. Si decides eliminar tu cuenta desde el panel de perfil o solicitándolo a soporte, todos tus datos personales, transacciones, misiones de ahorro y tokens de sesión se eliminan de forma inmediata y permanente de nuestra base de datos activa.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">4. Tus derechos: Descargar y Borrar tus datos</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Tienes control total sobre tu información en cualquier momento:
              </p>
              <ul className="list-disc list-inside text-white/70 space-y-2 text-sm sm:text-base">
                <li><strong>Derecho de acceso y portabilidad:</strong> puedes descargar una copia completa de tus transacciones y datos desde tu perfil o solicitándola por correo.</li>
                <li><strong>Derecho de rectificación y supresión:</strong> puedes editar o borrar cualquier movimiento individual o eliminar tu cuenta completa con un clic.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">5. Mayoría de edad y menores</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Cuéntalo está dirigido a personas mayores de 18 años. Los menores de edad entre 14 y 17 años solo pueden utilizar la plataforma con la autorización y supervisión directa de sus padres o representantes legales. No recolectamos intencionalmente datos de menores de 14 años.
              </p>
            </section>

            <section className="space-y-3 border-t border-white/10 pt-6">
              <h2 className="text-xl font-bold text-white">6. Contacto de Privacidad</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Para ejercer tus derechos de descarga, portabilidad o eliminación de datos, escríbenos a:{' '}
                <a href="mailto:soporte@cuentalo.app" className="text-indigo-400 underline hover:text-indigo-300 font-medium">
                  soporte@cuentalo.app
                </a>
              </p>
            </section>
          </article>
        ) : (
          <article className="space-y-8">
            <div className="space-y-3 border-b border-white/10 pb-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
                <FileText size={16} />
                Condiciones de Uso y Cancelación
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Términos y Condiciones y Política de Reembolsos
              </h1>
              <p className="text-sm text-white/50">
                Última actualización: Noviembre 2026
              </p>
            </div>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">1. Naturaleza del Servicio</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                <strong>Cuéntalo</strong> es una herramienta digital de registro y visualización de finanzas personales con soporte multimoneda (USD y VES) e inteligencia artificial. Cuéntalo no es un banco, casa de cambio, billetera custodiada ni asesor financiero regulado; no retiene ni transfiere dinero real de los usuarios.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">2. Tasas de Cambio Referenciales</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Las tasas mostradas en la aplicación (BCV oficial, Euro y USDT/Paralelo) se obtienen de fuentes públicas con fines exclusivamente informativos y contables para facilitar el cálculo de tu flujo de caja personal.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">3. Requisitos de Edad y Cuenta</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Para crear una cuenta debes ser mayor de 18 años o contar con el permiso expreso de tus padres o tutores legales. Eres responsable de mantener la confidencialidad de tu contraseña y acceso.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">4. Cancelación en Un Clic y Eliminación de Cuenta</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                Creemos en la libertad total del usuario: puedes cancelar cualquier suscripción o cerrar y eliminar tu cuenta en un solo clic desde los ajustes de tu perfil, sin penalizaciones, llamadas telefónicas ni pasos ocultos.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold text-white">5. Política de Reembolsos</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base">
                El plan básico de Cuéntalo es gratuito. En caso de adquirir funciones o planes pagos en el futuro, cuentas con una garantía de reembolso de 14 días corridos desde el cobro si el servicio no cumple tus expectativas, solicitándolo directamente a nuestro correo de soporte.
              </p>
            </section>

            <section className="space-y-3 border-t border-white/10 pt-6">
              <h2 className="text-xl font-bold text-white">6. Contacto y Soporte</h2>
              <p className="text-white/70 leading-relaxed text-sm sm:text-base flex items-center gap-2">
                <Mail size={16} className="text-indigo-400 shrink-0" />
                <span>
                  Dudas, reclamos o solicitudes:{' '}
                  <a href="mailto:soporte@cuentalo.app" className="text-indigo-400 underline hover:text-indigo-300 font-medium">
                    soporte@cuentalo.app
                  </a>
                </span>
              </p>
            </section>
          </article>
        )}
      </main>
    </div>
  );
};

export default LegalPage;
