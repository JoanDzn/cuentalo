import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authService, User } from '../services/authService';

interface PublicRouteProps {
    children: React.ReactNode;
}

/**
 * A wrapper for routes that should only be accessible to unauthenticated users.
 * If a user is authenticated, they are redirected to the dashboard (unless handling
 * an Android Custom Tabs OAuth callback handoff back to the APK).
 */
const PublicRoute: React.FC<PublicRouteProps> = ({ children }) => {
    const location = useLocation();
    const isAndroidOAuthHandoff = Boolean(
        new URLSearchParams(location.search).get('state')?.startsWith('android.')
    );
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsubscribe = authService.onAuthStateChange((currentUser) => {
            setUser(currentUser);
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center cuentalo-page-bg">
                <div className="w-7 h-7 border-2 border-neutral-900 dark:border-white border-t-transparent dark:border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (user && !isAndroidOAuthHandoff) {
        return <Navigate to="/dashboard" replace />;
    }

    return <>{children}</>;
};

export default PublicRoute;
