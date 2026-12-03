import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    ChevronRight,
    ArrowUp,
    ArrowLeft,
    ArrowRight,
    User,
    Clock,
    Mic,
    Calculator,
    Layers,
    Wallet,
} from 'lucide-react';
import CuentaloLogo from './CuentaloLogo';
import DinoIcon from './DinoIcon';

interface OnboardingTourProps {
    isActive: boolean;
    onComplete: () => void;
    userName?: string;
}

interface TourStep {
    target: string;
    title: string;
    content: (name: string) => React.ReactNode;
    icon: React.ReactNode;
    padding?: number;
    radius?: number;
}

interface TargetRect {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
    radius: number;
}

const SPRING_TRANSITION = {
    type: 'spring' as const,
    stiffness: 320,
    damping: 32,
    mass: 0.85,
};

const STEPS: TourStep[] = [
    {
        target: 'welcome-modal',
        title: 'Bienvenido a Cuentalo',
        content: (name: string) =>
            `Hola ${name}, conoce en segundos lo esencial de tu app.`,
        icon: <CuentaloLogo className="w-6 h-6" />,
    },
    {
        target: 'accounts-dropdown-anchor',
        title: 'Cuentas',
        content: () => 'Filtra o crea tus cuentas.',
        icon: <Layers size={16} strokeWidth={2.1} />,
        padding: 8,
        radius: 999,
    },
    {
        target: 'recent-transactions-section',
        title: 'Tus saldos',
        content: () => 'Desliza cuentas o edítalas.',
        icon: <Wallet size={16} strokeWidth={2.1} />,
        padding: 8,
        radius: 26,
    },
    {
        target: 'history-tab',
        title: 'Historial',
        content: () => 'Movimientos por fecha.',
        icon: <Clock size={16} strokeWidth={2.1} />,
        padding: 6,
        radius: 16,
    },
    {
        target: 'voice-input-btn',
        title: 'Micrófono',
        content: () => (
            <div className="flex flex-col items-center gap-1 py-0.5 text-[12.5px] font-medium">
                <span className="inline-flex items-center gap-1 text-neutral-800 dark:text-neutral-200">
                    <ArrowUp size={13} strokeWidth={2.4} />
                    <span>Dictar</span>
                </span>
                <div className="flex items-center justify-center gap-3 text-neutral-600 dark:text-neutral-300">
                    <span className="inline-flex items-center gap-1">
                        <ArrowLeft size={13} strokeWidth={2.4} />
                        <span>Escanear</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span>Escribir</span>
                        <ArrowRight size={13} strokeWidth={2.4} />
                    </span>
                </div>
            </div>
        ),
        icon: <Mic size={16} strokeWidth={2.1} />,
        padding: 10,
        radius: 999,
    },
    {
        target: 'dino-tab',
        title: 'Dino IA',
        content: () => 'Pregunta o registra con IA.',
        icon: <DinoIcon className="w-4 h-4" />,
        padding: 6,
        radius: 16,
    },
    {
        target: 'calculator-shortcut',
        title: 'Calculadora',
        content: () => 'BCV, Euro y USDT al día.',
        icon: <Calculator size={16} strokeWidth={2.1} />,
        padding: 6,
        radius: 16,
    },
    {
        target: 'profile-btn',
        title: 'Perfil',
        content: () => 'Foto, tema y esta guía.',
        icon: <User size={16} strokeWidth={2.1} />,
        padding: 8,
        radius: 999,
    },
];

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
    isActive,
    onComplete,
    userName = 'amigo',
}) => {
    const [currentStep, setCurrentStep] = useState(0);
    const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
    const [viewport, setViewport] = useState(() => ({
        w: typeof window !== 'undefined' ? window.innerWidth : 390,
        h: typeof window !== 'undefined' ? window.innerHeight : 844,
    }));
    const cardRef = useRef<HTMLDivElement>(null);
    const [cardSize, setCardSize] = useState({ w: 186, h: 108 });

    // Always start from step 0 whenever the tour opens
    useEffect(() => {
        if (isActive) {
            setCurrentStep(0);
        }
    }, [isActive]);

    useLayoutEffect(() => {
        if (!isActive) return;

        const updateRect = () => {
            setViewport({ w: window.innerWidth, h: window.innerHeight });

            const step = STEPS[currentStep];
            if (!step || step.target === 'welcome-modal') {
                setTargetRect(null);
                return;
            }

            const el = document.getElementById(step.target);
            if (!el) {
                setTargetRect(null);
                return;
            }

            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) {
                setTargetRect(null);
                return;
            }

            const pad = step.padding ?? 8;
            const radius = step.radius ?? 20;
            setTargetRect({
                x: rect.left - pad,
                y: rect.top - pad,
                width: rect.width + pad * 2,
                height: rect.height + pad * 2,
                top: rect.top - pad,
                right: rect.right + pad,
                bottom: rect.bottom + pad,
                left: rect.left - pad,
                radius,
            });
        };

        const step = STEPS[currentStep];
        if (step && step.target !== 'welcome-modal') {
            const el = document.getElementById(step.target);
            if (el) {
                const rect = el.getBoundingClientRect();
                if (rect.top < 0 || rect.bottom > window.innerHeight) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        }

        let rafId: number | null = null;
        const scheduleUpdate = () => {
            if (rafId !== null) return;
            rafId = requestAnimationFrame(() => {
                rafId = null;
                updateRect();
            });
        };

        updateRect();
        window.addEventListener('resize', scheduleUpdate);
        window.addEventListener('scroll', scheduleUpdate, true);

        const t1 = setTimeout(updateRect, 180);
        const t2 = setTimeout(updateRect, 380);

        return () => {
            window.removeEventListener('resize', scheduleUpdate);
            window.removeEventListener('scroll', scheduleUpdate, true);
            if (rafId !== null) cancelAnimationFrame(rafId);
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [isActive, currentStep]);

    useLayoutEffect(() => {
        if (!isActive || currentStep === 0 || !cardRef.current) return;
        const measuredW = cardRef.current.offsetWidth;
        const measuredH = cardRef.current.offsetHeight;
        if (
            measuredW > 0 &&
            measuredH > 0 &&
            (Math.abs(measuredW - cardSize.w) > 1 || Math.abs(measuredH - cardSize.h) > 1)
        ) {
            setCardSize({ w: measuredW, h: measuredH });
        }
    }, [isActive, currentStep, viewport.w, cardSize.w, cardSize.h]);

    if (!isActive) return null;

    const step = STEPS[currentStep];
    const isFirstStep = currentStep === 0;
    const isLastStep = currentStep === STEPS.length - 1;

    const handleNext = () => {
        if (isLastStep) {
            onComplete();
        } else {
            setCurrentStep((prev) => prev + 1);
        }
    };

    const margin = 12;
    const gap = 10;
    const cardWidth = Math.min(viewport.w - margin * 2, cardSize.w);
    const cardHeight = cardSize.h;

    let cardLeft = (viewport.w - cardWidth) / 2;
    let cardTop = Math.max(margin, (viewport.h - cardHeight) / 2);
    let placeBelow = true;
    let arrowLeft = cardWidth / 2 - 5;

    if (targetRect) {
        const targetCenterX = targetRect.left + targetRect.width / 2;
        cardLeft = Math.max(
            margin,
            Math.min(targetCenterX - cardWidth / 2, viewport.w - cardWidth - margin)
        );

        const spaceBelow = viewport.h - targetRect.bottom - margin;
        const spaceAbove = targetRect.top - margin;

        if (spaceBelow >= cardHeight + gap) {
            placeBelow = true;
            cardTop = targetRect.bottom + gap;
        } else if (spaceAbove >= cardHeight + gap) {
            placeBelow = false;
            cardTop = targetRect.top - gap - cardHeight;
        } else {
            placeBelow = spaceBelow >= spaceAbove;
            const rawTop = placeBelow
                ? targetRect.bottom + gap
                : targetRect.top - gap - cardHeight;
            cardTop = Math.max(margin, Math.min(rawTop, viewport.h - cardHeight - margin));
        }

        arrowLeft = Math.max(18, Math.min(targetCenterX - cardLeft, cardWidth - 18)) - 5;
    }

    const maskRx = targetRect
        ? Math.min(targetRect.radius, targetRect.height / 2, targetRect.width / 2)
        : 0;
    const ringRx = targetRect
        ? Math.min(targetRect.radius + 1.5, (targetRect.height + 3) / 2, (targetRect.width + 3) / 2)
        : 0;

    return (
        <div className="fixed inset-0 z-[120] overflow-hidden pointer-events-auto select-none font-sans">
            {/* Step 1: Centered compact welcome modal; Steps 2..N: Fluid animated spotlight */}
            {isFirstStep ? (
                <div className="absolute inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center p-5">
                    <motion.div
                        key="welcome-modal"
                        initial={{ opacity: 0, scale: 0.96, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="w-full max-w-[290px] rounded-[24px] bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 shadow-2xl p-5"
                    >
                        <TourCardBody
                            step={step}
                            currentStep={currentStep}
                            userName={userName}
                            isFirstStep={isFirstStep}
                            isLastStep={isLastStep}
                            onNext={handleNext}
                            onSkip={onComplete}
                        />
                    </motion.div>
                </div>
            ) : targetRect ? (
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    <defs>
                        <mask id="cuentalo-tour-mask">
                            <rect x="0" y="0" width="100%" height="100%" fill="white" />
                            <motion.rect
                                initial={false}
                                animate={{
                                    x: targetRect.x,
                                    y: targetRect.y,
                                    width: targetRect.width,
                                    height: targetRect.height,
                                    rx: maskRx,
                                }}
                                transition={SPRING_TRANSITION}
                                fill="black"
                            />
                        </mask>
                    </defs>
                    <rect
                        x="0"
                        y="0"
                        width="100%"
                        height="100%"
                        fill="rgba(0,0,0,0.74)"
                        mask="url(#cuentalo-tour-mask)"
                    />
                    <motion.rect
                        initial={false}
                        animate={{
                            x: targetRect.x - 1.5,
                            y: targetRect.y - 1.5,
                            width: targetRect.width + 3,
                            height: targetRect.height + 3,
                            rx: ringRx,
                        }}
                        transition={SPRING_TRANSITION}
                        fill="none"
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.5"
                    />
                </svg>
            ) : (
                <div className="absolute inset-0 bg-black/74 pointer-events-none" />
            )}

            {/* Fluid floating compact popover that tracks the highlighted target */}
            {!isFirstStep && (
                <motion.div
                    ref={cardRef}
                    initial={{ opacity: 0, scale: 0.94, left: cardLeft, top: cardTop }}
                    animate={{ opacity: 1, scale: 1, left: cardLeft, top: cardTop }}
                    transition={SPRING_TRANSITION}
                    className="fixed z-[125] w-max max-w-[calc(100vw-24px)] rounded-[16px] bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 shadow-2xl px-3.5 py-2.5 pointer-events-auto"
                >
                    {targetRect && (
                        <motion.div
                            initial={false}
                            animate={{ left: arrowLeft }}
                            transition={SPRING_TRANSITION}
                            className={`absolute w-2 h-2 rotate-45 bg-white dark:bg-[#161619] pointer-events-none ${
                                placeBelow
                                    ? '-top-[4px] border-l border-t border-neutral-200/80 dark:border-white/10'
                                    : '-bottom-[4px] border-r border-b border-neutral-200/80 dark:border-white/10'
                            }`}
                        />
                    )}

                    <TourCardBody
                        step={step}
                        currentStep={currentStep}
                        userName={userName}
                        isFirstStep={isFirstStep}
                        isLastStep={isLastStep}
                        compact={true}
                        onNext={handleNext}
                        onSkip={onComplete}
                    />
                </motion.div>
            )}
        </div>
    );
};

interface TourCardBodyProps {
    step: TourStep;
    currentStep: number;
    userName: string;
    isFirstStep: boolean;
    isLastStep: boolean;
    compact?: boolean;
    onNext: () => void;
    onSkip: () => void;
}

const TourCardBody: React.FC<TourCardBodyProps> = ({
    step,
    currentStep,
    userName,
    isFirstStep,
    isLastStep,
    compact = false,
    onNext,
    onSkip,
}) => (
    <div className={compact ? 'space-y-2' : 'space-y-3.5'}>
        {/* Top Row: Plain Icon (no background) + Title */}
        <div className="flex items-center gap-2 min-w-0">
            <div className="text-neutral-950 dark:text-white flex items-center justify-center shrink-0">
                {step.icon}
            </div>
            <h3
                className={`${
                    compact ? 'text-sm' : 'text-[17px]'
                } font-bold text-neutral-950 dark:text-white tracking-tight leading-tight truncate`}
            >
                {step.title}
            </h3>
        </div>

        {/* Description */}
        <motion.div
            key={currentStep}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14 }}
            className={`${
                compact ? 'text-[13px] leading-snug' : 'text-sm leading-relaxed'
            } text-neutral-600 dark:text-neutral-300`}
        >
            {step.content(userName)}
        </motion.div>

        {/* Actions */}
        <div className={`flex items-center ${isFirstStep ? 'justify-between' : 'justify-center'} gap-1.5 pt-0.5`}>
            {isFirstStep && (
                <button
                    type="button"
                    onClick={onSkip}
                    className="px-2 py-1 text-[13px] font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                >
                    Saltar guía
                </button>
            )}

            <button
                type="button"
                onClick={onNext}
                className={`inline-flex items-center justify-center gap-1 ${
                    compact ? 'w-full px-4 py-2 rounded-xl text-[13px]' : 'px-4 py-2 rounded-xl text-[13px]'
                } bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold transition-colors`}
            >
                <span>{isLastStep ? 'Listo' : 'Siguiente'}</span>
                <ChevronRight size={14} />
            </button>
        </div>
    </div>
);
